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
