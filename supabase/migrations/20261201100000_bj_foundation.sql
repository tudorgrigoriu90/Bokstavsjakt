-- BJ-114 · Foundation: extensions, the internal `bj` schema, the test clock and the privilege
-- baseline. Runs unchanged on Supabase and on plain Postgres with tests/shims (ADR-0006).

-- Supabase keeps extensions in the `extensions` schema; plain Postgres gets the same layout so
-- every call can be schema-qualified (functions use `set search_path = ''`).
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- Internal helpers and game logic. Not exposed through the Data API (only `public` is), and
-- no function in it is executable by the API roles unless granted explicitly.
create schema if not exists bj;
revoke all on schema bj from public;
alter default privileges in schema bj revoke execute on functions from public;

-- Supabase's default privileges grant every new function and table in `public` to anon and
-- authenticated. We revoke those defaults: every table and RPC is granted explicitly.
alter default privileges in schema public revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

-- All server time goes through bj.now() so SQL tests can move time deterministically. The test
-- harness sets `bj.test_now` per transaction; it is never set in production, where this is the
-- transaction timestamp. Clients cannot set it: PostgREST only lets them call functions.
create or replace function bj.now() returns timestamptz
language sql stable
set search_path = ''
as $$
  select coalesce(nullif(pg_catalog.current_setting('bj.test_now', true), '')::timestamptz,
                  pg_catalog.now())
$$;
