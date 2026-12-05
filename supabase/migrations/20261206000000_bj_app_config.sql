-- BJ-304 (server) · Minimum supported version (NFR-REL-6).
-- * get_app_config({ appVersion }) returns app_config.versions, the boolean flags and
--   updateRequired (appVersion < minVersion) / updateRecommended (appVersion < recommendedVersion),
--   compared numerically per semver part (1.9.0 < 1.10.0).
-- * bj.pre_request() is PostgREST's db-pre-request hook: a request whose `x-app-version` header
--   is below minVersion fails with update_required { minVersion }, except get_app_config itself
--   (so an old app can still learn that it must update). A request without the header, or with a
--   malformed one, passes: there is no released client without it, and a missing header must not
--   lock out tools (OQ-56). Breaking protocol changes raise minVersion together with
--   PROTOCOL_VERSION (docs/RELEASE.md).

-- '1.10.2' → {1,10,2}; null when not a plain x.y.z version.
create or replace function bj.semver(p text) returns integer[]
language sql immutable
set search_path = ''
as $$
  select case when p ~ '^[0-9]{1,6}\.[0-9]{1,6}\.[0-9]{1,6}$'
              then pg_catalog.string_to_array(p, '.')::integer[] end
$$;

create or replace function bj.app_versions() returns jsonb
language sql stable
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'minVersion', coalesce(v ->> 'minVersion', '1.0.0'),
    'recommendedVersion', coalesce(v ->> 'recommendedVersion', v ->> 'minVersion', '1.0.0'))
    from (select (select value from public.app_config where key = 'versions') as v) x
$$;

-------------------------------------------------------------------------------------------------
-- RPC: get_app_config({ appVersion }) → { minVersion, recommendedVersion, flags, updateRequired,
--                                         updateRecommended }
-------------------------------------------------------------------------------------------------
create or replace function public.get_app_config(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_app integer[];
  v jsonb := bj.app_versions();
begin
  perform bj.require_uid();
  perform bj.check_payload(p, array['appVersion'], array['appVersion']);
  v_app := bj.semver(bj.p_text(p, 'appVersion'));
  if v_app is null then
    perform bj.raise('invalid_payload', '{"field": "appVersion"}');
  end if;
  return v || pg_catalog.jsonb_build_object(
    'flags', coalesce((select pg_catalog.jsonb_object_agg(f.key, f.value)
                         from public.app_config c, pg_catalog.jsonb_each(c.value) f
                        where c.key = 'flags' and pg_catalog.jsonb_typeof(f.value) = 'boolean'),
                      '{}'),
    'updateRequired', v_app < bj.semver(v ->> 'minVersion'),
    'updateRecommended', v_app < bj.semver(v ->> 'recommendedVersion'));
end
$$;

-------------------------------------------------------------------------------------------------
-- PostgREST pre-request hook (runs before every API request, as the request's role).
-------------------------------------------------------------------------------------------------
create or replace function bj.pre_request() returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_app integer[];
  v jsonb;
begin
  if coalesce(pg_catalog.current_setting('request.path', true), '') = '/rpc/get_app_config' then
    return;
  end if;
  v_app := bj.semver(nullif(pg_catalog.current_setting('request.headers', true), '')::jsonb
                     ->> 'x-app-version');
  if v_app is null then
    return;
  end if;
  v := bj.app_versions();
  if v_app < bj.semver(v ->> 'minVersion') then
    perform bj.raise('update_required',
                     pg_catalog.jsonb_build_object('minVersion', v ->> 'minVersion'));
  end if;
end
$$;

call bj.lockdown();
grant execute on function bj.pre_request() to authenticated;

do $$
begin
  if exists (select 1 from pg_catalog.pg_roles where rolname = 'authenticator') then
    alter role authenticator set pgrst.db_pre_request = 'bj.pre_request';
    notify pgrst, 'reload config';
  end if;
end
$$;
