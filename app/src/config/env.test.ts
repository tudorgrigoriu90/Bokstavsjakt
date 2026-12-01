import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { bundledEnv, ConfigError, isForbiddenKey, readPublicConfig } from './env';

describe('bundledEnv', () => {
  it('exposes exactly the two public variables', () => {
    expect(Object.keys(bundledEnv()).sort()).toEqual([
      'EXPO_PUBLIC_SUPABASE_KEY',
      'EXPO_PUBLIC_SUPABASE_URL',
    ]);
  });
});

// Built at runtime so the repo secret scan does not flag the fixture.
const FAKE_SECRET = ['sb', 'secret', 'abcdefghijkl'].join('_');

const jwt = (role: string) =>
  [
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',
    Buffer.from(JSON.stringify({ role, iss: 'supabase' })).toString('base64url'),
    'c2lnbmF0dXJlc2lnbmF0dXJl',
  ].join('.');

describe('readPublicConfig', () => {
  it('reads the public Supabase URL and publishable key', () => {
    expect(
      readPublicConfig({
        EXPO_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co',
        EXPO_PUBLIC_SUPABASE_KEY: 'sb_publishable_abc123',
      }),
    ).toEqual({ supabaseUrl: 'https://abc.supabase.co', supabaseKey: 'sb_publishable_abc123' });
  });

  it('accepts a legacy anon JWT', () => {
    const cfg = readPublicConfig({
      EXPO_PUBLIC_SUPABASE_URL: 'http://localhost:54321',
      EXPO_PUBLIC_SUPABASE_KEY: jwt('anon'),
    });
    expect(cfg.supabaseKey).toBe(jwt('anon'));
  });

  it('reports missing values', () => {
    expect(() => readPublicConfig({})).toThrow(ConfigError);
    expect(() => readPublicConfig({ EXPO_PUBLIC_SUPABASE_URL: 'https://a.supabase.co' })).toThrow(
      /EXPO_PUBLIC_SUPABASE_KEY/,
    );
    expect(() => readPublicConfig({ EXPO_PUBLIC_SUPABASE_KEY: 'sb_publishable_x' })).toThrow(
      /EXPO_PUBLIC_SUPABASE_URL/,
    );
  });

  it('rejects a non-http URL', () => {
    expect(() =>
      readPublicConfig({
        EXPO_PUBLIC_SUPABASE_URL: 'ftp://a',
        EXPO_PUBLIC_SUPABASE_KEY: 'sb_publishable_x',
      }),
    ).toThrow(/URL/);
  });

  it('refuses a secret or service-role key', () => {
    for (const key of [FAKE_SECRET, jwt('service_role')]) {
      expect(() =>
        readPublicConfig({
          EXPO_PUBLIC_SUPABASE_URL: 'https://a.supabase.co',
          EXPO_PUBLIC_SUPABASE_KEY: key,
        }),
      ).toThrow(/secret/);
    }
  });
});

describe('isForbiddenKey', () => {
  it('flags secret keys and service-role JWTs only', () => {
    expect(isForbiddenKey(FAKE_SECRET)).toBe(true);
    expect(isForbiddenKey(jwt('service_role'))).toBe(true);
    expect(isForbiddenKey(jwt('anon'))).toBe(false);
    expect(isForbiddenKey('sb_publishable_x')).toBe(false);
    expect(isForbiddenKey('eyJ.not-json.x')).toBe(false);
    expect(isForbiddenKey('eyJnodots')).toBe(false);
    const noRole = `eyJx.${Buffer.from('{"iss":"x"}').toString('base64url')}.sig`;
    expect(isForbiddenKey(noRole)).toBe(false);
  });
});

describe('app config files', () => {
  // BJ-117 AC3: no service-role key pattern may ever appear in shipped app config.
  it.each(['app.json', '.env.example', 'eas.json'])('%s holds no secret key', (file) => {
    let text: string;
    try {
      text = readFileSync(join(__dirname, '..', '..', file), 'utf8');
    } catch {
      return; // optional file
    }
    expect(text).not.toMatch(/sb_secret_|service_role/);
    for (const m of text.matchAll(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g)) {
      expect(isForbiddenKey(m[0])).toBe(false);
    }
  });
});
