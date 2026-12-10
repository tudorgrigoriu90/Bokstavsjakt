// BJ-399 (audit OPS-16, LEG-2): a profile without the 13+ confirmation can never have analytics
// (and with it crash reporting) switched on, whatever the client sends or sent before.
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});

interface Profile {
  ageConfirmed: boolean;
  settings: { analyticsConsent?: boolean };
}

describe('under 13 (BJ-399)', () => {
  it('analyticsConsent stays false without the 13+ confirmation', async () => {
    const kid = await db.createUser({ ageConfirmed: false });
    const p = await db.rpc<Profile>(kid, 'update_profile', {
      settings: { analyticsConsent: true },
    });
    expect(p.settings.analyticsConsent).toBe(false);
  });

  it('withdrawing the confirmation also withdraws the consent', async () => {
    const teen = await db.createUser({ ageConfirmed: true });
    const on = await db.rpc<Profile>(teen, 'update_profile', {
      settings: { analyticsConsent: true },
    });
    expect(on.settings.analyticsConsent).toBe(true);
    const off = await db.rpc<Profile>(teen, 'update_profile', { ageConfirmed: false });
    expect(off.settings.analyticsConsent).toBe(false);
  });

  it('cannot see public rooms (age_required)', async () => {
    await db.sql(
      `update app_config set value = jsonb_set(value, '{publicRooms}', 'true') where key = 'flags'`,
    );
    const kid = await db.createUser({ ageConfirmed: false });
    expect((await db.rpcError(kid, 'list_public_rooms', { lang: 'sv' })).code).toBe('age_required');
  });
});
