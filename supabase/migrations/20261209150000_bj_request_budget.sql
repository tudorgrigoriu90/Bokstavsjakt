-- BJ-345 · Per-user request budget (NFR-SEC-5, SECURITY-REVIEW S3).
-- bj.pre_request() (PostgREST's db-pre-request hook) now also counts every API request of a
-- signed-in user and refuses it with rate_limited above a budget from app_config.limits:
-- * requestsPerMinute (60) per RPC and requestsPerMinuteTotal (240) over all requests, answering
--   rate_limited { action: "requests" };
-- * rpcLimits { name: [max, windowSeconds] } for RPCs that write or are costly (update_profile,
--   set_block, save_category_set, delete_category_set, export_my_data), answering
--   rate_limited { action: <rpc name> }.
-- Normal play is far below this: a heartbeat every 10 s is 6 a minute; a whole round is a few
-- dozen requests. Read-only requests (table GETs), service-role calls and get_app_config are not
-- counted. Counts are kept per fixed window; the sliding estimate is
-- current + previous × (share of the previous window still inside the last window length).

create table public.request_counts (
  user_id uuid not null references auth.users (id) on delete cascade,
  bucket text not null,
  window_start timestamptz not null,
  n integer not null default 0,
  primary key (user_id, bucket, window_start)
);
create index request_counts_window_idx on public.request_counts (window_start);

insert into public.app_config (key, value) values ('limits', '{}') on conflict (key) do nothing;
update public.app_config
   set value = pg_catalog.jsonb_build_object(
         'requestsPerMinute', 60,
         'requestsPerMinuteTotal', 240,
         'rpcLimits', pg_catalog.jsonb_build_object(
           'update_profile', pg_catalog.jsonb_build_array(120, 3600),
           'set_block', pg_catalog.jsonb_build_array(60, 3600),
           'save_category_set', pg_catalog.jsonb_build_array(60, 3600),
           'delete_category_set', pg_catalog.jsonb_build_array(60, 3600),
           'export_my_data', pg_catalog.jsonb_build_array(10, 86400))) || value
 where key = 'limits';

-- Takes one request from a user's budget `p_bucket` (at most p_max per p_seconds, sliding);
-- false, and nothing counted, when the budget is spent.
create or replace function bj.budget_take(p_uid uuid, p_bucket text, p_max integer, p_seconds integer)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_now timestamptz := bj.now();
  v_start timestamptz := pg_catalog.to_timestamp(
    pg_catalog.floor(extract(epoch from v_now) / p_seconds) * p_seconds);
  v_cur integer;
  v_prev integer;
  v_share double precision;
begin
  if p_max is null or p_seconds is null or p_seconds <= 0 then
    return true;
  end if;
  select c.n into v_cur from public.request_counts c
   where c.user_id = p_uid and c.bucket = p_bucket and c.window_start = v_start;
  select c.n into v_prev from public.request_counts c
   where c.user_id = p_uid and c.bucket = p_bucket
     and c.window_start = v_start - pg_catalog.make_interval(secs => p_seconds);
  v_share := 1 - extract(epoch from v_now - v_start) / p_seconds;
  if coalesce(v_cur, 0) + coalesce(v_prev, 0) * v_share + 1 > p_max then
    return false;
  end if;
  insert into public.request_counts (user_id, bucket, window_start, n)
  values (p_uid, p_bucket, v_start, 1)
  on conflict (user_id, bucket, window_start)
  do update set n = public.request_counts.n + 1;
  return true;
end
$$;

create or replace function bj.pre_request() returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_app integer[];
  v jsonb;
  v_path text := coalesce(pg_catalog.current_setting('request.path', true), '');
  v_uid uuid;
  v_rpc text;
  v_limits jsonb;
  v_own jsonb;
begin
  if v_path = '/rpc/get_app_config' then
    return;
  end if;
  -- Minimum supported version (BJ-304).
  v_app := bj.semver(nullif(pg_catalog.current_setting('request.headers', true), '')::jsonb
                     ->> 'x-app-version');
  if v_app is not null then
    v := bj.app_versions();
    if v_app < bj.semver(v ->> 'minVersion') then
      perform bj.raise('update_required',
                       pg_catalog.jsonb_build_object('minVersion', v ->> 'minVersion'));
    end if;
  end if;

  -- Request budget (BJ-345): signed-in users only, and only requests that may write.
  v_uid := auth.uid();
  if v_uid is null or pg_catalog.current_setting('transaction_read_only') = 'on'
     or coalesce(nullif(pg_catalog.current_setting('request.jwt.claims', true), '')::jsonb
                 ->> 'role', '') <> 'authenticated' then
    return;
  end if;
  v_rpc := case when v_path like '/rpc/%' then pg_catalog.substr(v_path, 6) else 'rest' end;
  v_limits := coalesce((select value from public.app_config where key = 'limits'), '{}');

  v_own := v_limits -> 'rpcLimits' -> v_rpc;
  if pg_catalog.jsonb_typeof(v_own) = 'array'
     and not bj.budget_take(v_uid, 'own:' || v_rpc, (v_own ->> 0)::integer, (v_own ->> 1)::integer) then
    perform bj.raise('rate_limited', pg_catalog.jsonb_build_object('action', v_rpc));
  end if;
  if not bj.budget_take(v_uid, 'rpc:' || v_rpc,
                        coalesce((v_limits ->> 'requestsPerMinute')::integer, 60), 60)
     or not bj.budget_take(v_uid, 'all',
                           coalesce((v_limits ->> 'requestsPerMinuteTotal')::integer, 240), 60) then
    perform bj.raise('rate_limited', '{"action": "requests"}');
  end if;
end
$$;

-- Old windows are useless after a day (the longest window); pruned every hour.
create or replace function bj.prune_request_counts() returns integer
language plpgsql
set search_path = ''
as $$
declare
  n integer;
begin
  delete from public.request_counts where window_start < bj.now() - interval '2 days';
  get diagnostics n = row_count;
  return n;
end
$$;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('bj-request-budget-prune', '41 * * * *', 'select bj.prune_request_counts()');
  end if;
end
$$;

call bj.lockdown();
revoke all on table public.request_counts from anon, authenticated;
grant execute on function bj.pre_request() to authenticated, service_role;
