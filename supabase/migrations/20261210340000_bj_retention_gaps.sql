-- BJ-392 · Retention closes the storage gaps (audit SEC-4, DB-8). Three more rules keep the
-- free-tier database small:
-- * anonymousUsers: anonymous accounts with no activity for 180 days and no purchase ever
--   (no entitlements row, no entitlement_log row) are deleted from auth.users; the cascade takes
--   everything they own. Activity is profiles.last_active_at, which the pre-request hook refreshes
--   at most once a day for a signed-in user's writing request.
-- * cronRuns: pg_cron's run history (cron.job_run_details) older than 7 days; a minute job alone
--   writes 1,440 rows a day.
-- * answerFrequency: an answer given only once stays 30 days, then goes; answers seen at least
--   twice are kept (they feed the rare-answer statistics).
-- bj.prune_request_counts (hourly) now drops the per-minute buckets after 1 hour; only the
-- longer `own:` windows (at most a day) are kept for 2 days.

alter table public.profiles add column last_active_at timestamptz not null default now();
alter table public.answer_frequency add column first_seen_at timestamptz not null default now();

create or replace function bj.touch_active(p_uid uuid) returns void
language sql security definer
set search_path = ''
as $$
  update public.profiles set last_active_at = bj.now()
   where id = p_uid and last_active_at < bj.now() - interval '1 day';
$$;

create or replace function bj.prune_request_counts() returns integer
language plpgsql
set search_path = ''
as $$
declare
  n integer;
begin
  delete from public.request_counts
   where window_start < bj.now() - interval '2 days'
      or (bucket not like 'own:%' and window_start < bj.now() - interval '1 hour');
  get diagnostics n = row_count;
  return n;
end
$$;

create or replace function bj.retention_job() returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_now timestamptz := bj.now();
  v_rooms integer;
  v_daily integer;
  v_reports integer;
  v_co integer;
  v_stats integer;
  v_rate integer;
  v_idem integer;
  v_orphans integer := 0;
  v_anon integer;
  v_cron integer := 0;
  v_freq integer;
  n integer;
begin
  delete from public.rooms
   where state = 'CLOSED'
     and coalesce(game_ended_at, closed_at, last_activity_at) < v_now - interval '24 hours';
  get diagnostics v_rooms = row_count;

  delete from public.daily_answers where date < bj.stockholm_date(v_now) - 7;
  get diagnostics v_daily = row_count;

  delete from public.moderation_reports where created_at < v_now - interval '90 days';
  get diagnostics v_reports = row_count;

  delete from public.co_players where last_played_at < v_now - interval '30 days';
  get diagnostics v_co = row_count;

  delete from public.stats_games s
   where s.game_ended_at < v_now - interval '48 hours'
      or not exists (select 1 from public.rooms r where r.id = s.room_id);
  get diagnostics v_stats = row_count;

  delete from public.rate_limit_events where created_at < v_now - interval '48 hours';
  get diagnostics v_rate = row_count;

  delete from public.idempotency_keys where created_at < v_now - interval '48 hours';
  get diagnostics v_idem = row_count;

  -- BJ-392: stale anonymous accounts without purchases.
  delete from auth.users u
   where u.is_anonymous
     and u.created_at < v_now - interval '180 days'
     and not exists (select 1 from public.profiles p
                      where p.id = u.id and p.last_active_at >= v_now - interval '180 days')
     and not exists (select 1 from public.entitlements e where e.user_id = u.id)
     and not exists (select 1 from public.entitlement_log l where l.user_id = u.id);
  get diagnostics v_anon = row_count;

  delete from public.rate_limit_events e
   where not exists (select 1 from auth.users u where u.id = e.user_id);
  get diagnostics n = row_count;
  v_orphans := v_orphans + n;
  delete from public.idempotency_keys k
   where not exists (select 1 from auth.users u where u.id = k.user_id);
  get diagnostics n = row_count;
  v_orphans := v_orphans + n;
  delete from public.entitlement_log l
   where not exists (select 1 from auth.users u where u.id = l.user_id);
  get diagnostics n = row_count;
  v_orphans := v_orphans + n;

  if pg_catalog.to_regclass('cron.job_run_details') is not null then
    -- Static SQL: PL/pgSQL plans it only when the branch runs, so a database without pg_cron
    -- still accepts the function.
    delete from cron.job_run_details where end_time < v_now - interval '7 days';
    get diagnostics v_cron = row_count;
  end if;

  delete from public.answer_frequency
   where count < 2 and first_seen_at < v_now - interval '30 days';
  get diagnostics v_freq = row_count;

  return pg_catalog.jsonb_build_object(
    'rooms', v_rooms, 'dailyAnswers', v_daily, 'reports', v_reports,
    'coPlayers', v_co, 'statsGames', v_stats, 'rateLimitEvents', v_rate,
    'idempotencyKeys', v_idem, 'orphans', v_orphans, 'anonymousUsers', v_anon,
    'cronRuns', v_cron, 'answerFrequency', v_freq);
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
  -- RPCs only by POST (BJ-391): a GET runs read-only and would not be counted.
  if v_path like '/rpc/%'
     and pg_catalog.upper(coalesce(pg_catalog.current_setting('request.method', true), '')) in ('GET', 'HEAD') then
    perform bj.raise('invalid_payload', '{"field": "method"}');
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
  perform bj.touch_active(v_uid);  -- BJ-392

  -- Failing calls too (BJ-391): the sketch survives the request's rollback.
  if bj.sketch_take(v_uid) > coalesce((v_limits ->> 'requestsPerMinuteSketch')::integer, 300) then
    perform bj.raise('rate_limited', '{"action": "requests"}');
  end if;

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

call bj.lockdown();
grant execute on function bj.pre_request() to authenticated, service_role;
