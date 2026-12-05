-- BJ-320 (server) · Weekly health summary (NFR-OBS-3). View public.health_summary (service role
-- only) returns (metric, value) counts and nothing else: no ids, nicknames or user content.
-- * open_rooms: rooms not CLOSED right now;
-- * rooms_created_7d / games_started_7d / rounds_completed_7d: usage_daily over the last 7
--   Stockholm days (today's live counters included);
-- * open_reports: moderation reports still open or pending review;
-- * cron_runs_7d / cron_failed_runs_7d: pg_cron runs of the last 7 days and how many failed.
--   These are the server's "function errors" we can see from SQL (sweep, daily, retention,
--   usage). Edge Function logs stay in the Supabase dashboard.
-- scripts/health-summary.mjs posts it with usage_vs_limits as a GitHub Actions job summary.
-- The view runs with its owner's rights (it reads cron.job_run_details, which the API roles
-- cannot), so it is granted to service_role alone.

-- Built with dynamic SQL so a database without pg_cron (no cron schema) still migrates; the
-- cron counts are then 0.
do $do$
declare
  v_runs text := '0::bigint';
  v_failed text := '0::bigint';
begin
  if exists (select 1 from pg_catalog.pg_tables
              where schemaname = 'cron' and tablename = 'job_run_details') then
    v_runs := $q$(select pg_catalog.count(*) from cron.job_run_details
                   where start_time > bj.now() - interval '7 days')::bigint$q$;
    v_failed := $q$(select pg_catalog.count(*) from cron.job_run_details
                     where status = 'failed' and start_time > bj.now() - interval '7 days')::bigint$q$;
  end if;
  execute pg_catalog.format($v$
create or replace view public.health_summary as
  select 'open_rooms'::text as metric,
         (select pg_catalog.count(*) from public.rooms where state <> 'CLOSED')::bigint as value
  union all
  select 'rooms_created_7d', (select coalesce(pg_catalog.sum(rooms_created), 0) from public.usage_daily
                               where date > bj.stockholm_date(bj.now()) - 7)::bigint
  union all
  select 'games_started_7d', (select coalesce(pg_catalog.sum(games_started), 0) from public.usage_daily
                               where date > bj.stockholm_date(bj.now()) - 7)::bigint
  union all
  select 'rounds_completed_7d', (select coalesce(pg_catalog.sum(rounds_completed), 0)
                                   from public.usage_daily
                                  where date > bj.stockholm_date(bj.now()) - 7)::bigint
  union all
  select 'open_reports', (select pg_catalog.count(*) from public.moderation_reports
                           where status in ('open', 'pending_review'))::bigint
  union all
  select 'cron_runs_7d', %s
  union all
  select 'cron_failed_runs_7d', %s
$v$, v_runs, v_failed);
end
$do$;

call bj.lockdown();
revoke all on public.health_summary from anon, authenticated;
grant select on public.health_summary to service_role;
grant execute on function bj.stockholm_date(timestamptz) to service_role;
