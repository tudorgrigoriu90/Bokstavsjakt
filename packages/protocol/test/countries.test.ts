import { LANGUAGE_CODES } from '@bokstavsjakt/game-core';
import {
  LangSchema,
  ProfileSettingsSchema,
  protocolJsonSchema,
  RoomSettingsSchema,
  RPC,
  safeParseTolerant,
  UiLanguageSchema,
} from '../src';

// BJ-425: a country is data. The wire format of a country or app-language code is open (two
// lower-case letters), so adding a country changes neither the schemas nor the snapshot hash.
const roomFixture = (): { room: { settings: Record<string, unknown> } } =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  structuredClone(require('../fixtures/rpc/get_room_snapshot.json').response.valid[0]);

describe('country codes on the wire (protocol 22, BJ-425)', () => {
  it.each([...LANGUAGE_CODES, 'pl', 'el', 'qq'])('accepts %s as a country', (code) => {
    expect(LangSchema.safeParse(code).success).toBe(true);
    expect(UiLanguageSchema.safeParse(code).success).toBe(true);
  });

  it.each(['SV', 'swe', 's', '', 'sv-SE', 'σβ', ' sv', 5, null])('rejects %p', (value) => {
    expect(LangSchema.safeParse(value).success).toBe(false);
    expect(UiLanguageSchema.safeParse(value).success).toBe(false);
  });

  it('a room of a country this build does not know still parses (the app hides it)', () => {
    const data = roomFixture();
    data.room.settings.language = 'qq';
    expect(RPC.get_room_snapshot.response.safeParse(data).success).toBe(true);
    expect(safeParseTolerant(RPC.get_room_snapshot.response, data).success).toBe(true);
    expect(RoomSettingsSchema.safeParse(data.room.settings).success).toBe(true);
  });

  it('profile settings of an unknown country or app language parse (the app ignores them)', () => {
    const settings = { uiLanguage: 'qq', gameLanguage: 'qq' };
    expect(ProfileSettingsSchema.safeParse(settings).success).toBe(true);
    expect(RPC.set_push_token.request.safeParse({ token: null, lang: 'qq' }).success).toBe(true);
    expect(RPC.get_daily.request.safeParse({ lang: 'qq' }).success).toBe(true);
  });

  it('the contract names no country: its JSON Schema has a pattern where the list used to be', () => {
    const schema = protocolJsonSchema();
    const settings = schema.rpc['create_room']?.request as {
      properties: { settings: { properties: { language: unknown } } };
    };
    expect(settings.properties.settings.properties.language).toEqual({
      type: 'string',
      pattern: '^[a-z]{2}$',
    });
    const text = JSON.stringify(schema);
    for (const code of LANGUAGE_CODES) {
      expect(text).not.toContain(`"enum":["${code}"`);
      expect(text).not.toContain(`,"${code}"]`);
    }
  });
});
