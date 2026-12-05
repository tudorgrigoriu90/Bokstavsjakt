import type { SupabaseClient } from '@supabase/supabase-js';

import * as env from '../config/env';
import { createSupabase, getSupabase, setSupabaseForTests } from './supabase';

describe('supabase client', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    setSupabaseForTests(undefined);
  });

  it('creates a client for the public config', () => {
    const c = createSupabase({
      supabaseUrl: 'https://a.supabase.co',
      supabaseKey: 'sb_publishable_x',
    });
    expect(typeof c.rpc).toBe('function');
  });

  it('sends x-app-version on every request (OQ-56)', async () => {
    const fetchMock = jest.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    );
    const c = createSupabase(
      { supabaseUrl: 'https://a.supabase.co', supabaseKey: 'sb_publishable_x' },
      { appVersion: '1.2.3', fetch: fetchMock as unknown as typeof fetch },
    );
    await c.rpc('get_daily', { p: {} });
    const init = fetchMock.mock.calls[0]?.[1];
    expect(new Headers(init?.headers).get('x-app-version')).toBe('1.2.3');
  });

  it('defaults the header to the version in app.json', async () => {
    const fetchMock = jest.fn(async () => new Response('{}', { status: 200 }));
    const c = createSupabase(
      { supabaseUrl: 'https://a.supabase.co', supabaseKey: 'sb_publishable_x' },
      { fetch: fetchMock as unknown as typeof fetch },
    );
    await c.rpc('get_daily', { p: {} });
    const init = (fetchMock.mock.calls[0] as unknown as [unknown, RequestInit])[1];
    expect(new Headers(init.headers).get('x-app-version')).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('builds the singleton lazily from the bundled env', () => {
    jest.spyOn(env, 'bundledEnv').mockReturnValue({
      EXPO_PUBLIC_SUPABASE_URL: 'https://a.supabase.co',
      EXPO_PUBLIC_SUPABASE_KEY: 'sb_publishable_x',
    });
    const a = getSupabase();
    expect(getSupabase()).toBe(a);
  });

  it('fails fast without config', () => {
    jest.spyOn(env, 'bundledEnv').mockReturnValue({});
    expect(() => getSupabase()).toThrow(/EXPO_PUBLIC_SUPABASE_URL/);
  });

  it('can be replaced in tests', () => {
    const fake = { rpc: jest.fn() } as unknown as SupabaseClient;
    setSupabaseForTests(fake);
    expect(getSupabase()).toBe(fake);
  });
});
