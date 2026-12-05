-- BJ-331 (server) · Feature flags in app_config.flags (§14.11): publicRooms (default off),
-- freeTextChat (default on), seasonalOverride (default off). Keys are camelCase like the rest of
-- the contract, and get_app_config (BJ-304) returns every boolean key to the client.
-- * bj.flag(name, default) is the one reader: a missing row or key, or a non-boolean value, gives
--   the default, so a typo in the dashboard never turns a feature on.
-- * free text chat (BJ-220) and the seasonal override (BJ-206) are re-pointed at bj.flag, with no
--   change in behaviour. publicRooms has no server feature yet: public rooms and Snabbspel are v2
--   (FR-029), and their RPCs must check bj.flag('publicRooms', false).

update public.app_config set value = '{"seasonalOverride": false}'::jsonb || value
 where key = 'flags';

create or replace function bj.flag(p_name text, p_default boolean) returns boolean
language sql stable
set search_path = ''
as $$
  select coalesce((select case when pg_catalog.jsonb_typeof(value -> p_name) = 'boolean'
                               then (value -> p_name)::boolean end
                     from public.app_config where key = 'flags'), p_default)
$$;

create or replace function bj.free_text_chat_enabled() returns boolean
language sql stable
set search_path = ''
as $$
  select bj.flag('freeTextChat', true)
$$;

create or replace function bj.seasonal_available(p_set text, p_at timestamptz, p_uid uuid)
returns boolean
language sql stable
set search_path = ''
as $$
  select bj.season_active(p_set, p_at) or bj.has_pro(p_uid) or bj.flag('seasonalOverride', false)
$$;

call bj.lockdown();
