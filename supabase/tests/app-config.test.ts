import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { failure } from './helpers/errors';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});

async function setVersions(minVersion: string, recommendedVersion: string) {
  await db.sql(
    `update app_config set value = jsonb_build_object('minVersion', $1::text, 'recommendedVersion', $2::text)
      where key = 'versions'`,
    [minVersion, recommendedVersion],
  );
}

interface AppConfig {
  minVersion: string;
  recommendedVersion: string;
  flags: Record<string, boolean>;
  updateRequired: boolean;
  updateRecommended: boolean;
}

/** Runs bj.pre_request() as PostgREST would: role, path and request headers set. */
async function preRequest(uid: string, path: string, headers: Record<string, string>) {
  return db.asUser(uid, async (q) => {
    await q(
      `select set_config('request.headers', $1, true), set_config('request.path', $2, true)`,
      [JSON.stringify(headers), path],
    );
    return q('select bj.pre_request()');
  });
}

describe('seeded versions (BJ-304)', () => {
  it('never blocks the app version that ships from this repository', async () => {
    const appJson = JSON.parse(readFileSync(join(__dirname, '../../app/app.json'), 'utf8')) as {
      expo: { version: string };
    };
    const me = await db.createUser();
    const c = await db.rpc<AppConfig>(me, 'get_app_config', { appVersion: appJson.expo.version });
    expect(c.updateRequired).toBe(false);
  });
});

describe('get_app_config (BJ-304, NFR-REL-6)', () => {
  afterEach(async () => {
    await setVersions('1.0.0', '1.0.0');
  });

  it('returns the versions and flags with update hints compared as semver', async () => {
    const me = await db.createUser();
    await setVersions('1.2.0', '1.10.0');
    const at = (appVersion: string) => db.rpc<AppConfig>(me, 'get_app_config', { appVersion });

    expect(await at('1.10.0')).toEqual({
      minVersion: '1.2.0',
      recommendedVersion: '1.10.0',
      flags: {
        freeTextChat: false,
        publicRooms: false,
        schoolPacks: false,
        seasonalOverride: false,
      },
      updateRequired: false,
      updateRecommended: false,
    });
    // 1.9.0 < 1.10.0 numerically (a text comparison would say otherwise).
    expect(await at('1.9.0')).toMatchObject({ updateRequired: false, updateRecommended: true });
    expect(await at('1.2.0')).toMatchObject({ updateRequired: false, updateRecommended: true });
    expect(await at('1.1.99')).toMatchObject({ updateRequired: true, updateRecommended: true });
    expect(await at('2.0.0')).toMatchObject({ updateRequired: false, updateRecommended: false });
  });

  it('only boolean flags are returned', async () => {
    const me = await db.createUser();
    await db.sql(`update app_config set value = value || '{"note": "x"}' where key = 'flags'`);
    try {
      const c = await db.rpc<AppConfig>(me, 'get_app_config', { appVersion: '1.0.0' });
      expect(c.flags).not.toHaveProperty('note');
    } finally {
      await db.sql(`update app_config set value = value - 'note' where key = 'flags'`);
    }
  });

  it('rejects a malformed version and unknown keys', async () => {
    const me = await db.createUser();
    expect(await failure(db, me, 'get_app_config', { appVersion: '1.2' })).toEqual({
      code: 'invalid_payload',
      detail: { field: 'appVersion' },
    });
    expect(await failure(db, me, 'get_app_config', {})).toEqual({
      code: 'invalid_payload',
      detail: { missingKey: 'appVersion' },
    });
    expect(
      await failure(db, me, 'get_app_config', { appVersion: '1.0.0', platform: 'android' }),
    ).toEqual({ code: 'invalid_payload', detail: { unknownKey: 'platform' } });
  });
});

describe('bj.pre_request: update_required for clients below minVersion (BJ-304 AC3)', () => {
  afterEach(async () => {
    await setVersions('1.0.0', '1.0.0');
  });

  it('blocks every RPC from an app below minVersion except get_app_config', async () => {
    const me = await db.createUser();
    await setVersions('1.3.0', '1.3.0');
    await expect(
      preRequest(me, '/rpc/create_room', { 'x-app-version': '1.2.9' }),
    ).rejects.toMatchObject({ message: 'update_required', detail: '{"minVersion": "1.3.0"}' });
    await expect(
      preRequest(me, '/rpc/get_app_config', { 'x-app-version': '1.2.9' }),
    ).resolves.toBeDefined();
    await expect(
      preRequest(me, '/rpc/create_room', { 'x-app-version': '1.3.0' }),
    ).resolves.toBeDefined();
  });

  it('lets requests without (or with a malformed) version header through', async () => {
    const me = await db.createUser();
    await setVersions('9.0.0', '9.0.0');
    await expect(preRequest(me, '/rpc/create_room', {})).resolves.toBeDefined();
    await expect(
      preRequest(me, '/rpc/create_room', { 'x-app-version': 'dev' }),
    ).resolves.toBeDefined();
  });

  it('is wired as the PostgREST pre-request hook of the authenticator role', async () => {
    const rows = await db.sql<{ cfg: string[] | null }>(
      `select setconfig as cfg from pg_db_role_setting s join pg_roles r on r.oid = s.setrole
        where r.rolname = 'authenticator'`,
    );
    expect(rows.flatMap((r) => r.cfg ?? [])).toContain('pgrst.db_pre_request=bj.pre_request');
  });

  it('service_role may call it, or every request with the secret key fails (BJ-350)', async () => {
    await expect(db.asService((q) => q('select bj.pre_request()'))).resolves.toBeDefined();
  });

  it('anon may not call it (PostgREST only calls RPCs as authenticated here)', async () => {
    await expect(db.asAnon((q) => q('select bj.pre_request()'))).rejects.toThrow(
      /permission denied/,
    );
  });
});
