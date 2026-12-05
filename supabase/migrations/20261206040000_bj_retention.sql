-- BJ-310 · Retention jobs (NFR-PRIV-3, NFR-SCALE-4). bj.retention_job() runs daily at 03:17 UTC
-- (pg_cron 'bj-retention'), is idempotent and returns how many rows each rule removed:
-- * rooms: a CLOSED room is deleted 24 h after its game ended (or, without a game, after it
--   closed). The cascade takes rounds, answers, submissions, review rows, answer reports and
--   seats. Open rooms are left to the minute sweep (BJ-319), which closes idle ones.
-- * dailyAnswers: rows older than 7 Stockholm days (the same cut-off export_my_data uses). The
--   per-day aggregates (daily_challenges, daily_stats) were written when the day was finalized
--   (bj.finalize_daily) and stay; the streak lives in daily_streaks.
-- * reports: moderation reports (with their content snapshot) are deleted 90 days after they
--   were made, as PRIVACY.md (P9) and the privacy policy promise. Bans and mutes already applied
--   stay on the profile; admin.actions keeps the moderator's log.
-- * coPlayers: pairs not refreshed for 30 days ("shared a room in the last 30 days", OQ-27).
-- * statsGames, rateLimitEvents, idempotencyKeys: housekeeping rows. Their longest window is
--   24 h, so 48 h is kept. stats_games rows also go with their room.
-- * orphans: rate-limit, idempotency and entitlement-log rows of accounts that no longer exist
--   in auth.users (removed outside delete_my_data, e.g. from the dashboard). Every FK-linked row
--   already went with the account through the cascade, so deleted accounts are fully purged by
--   the next run (well within 30 days).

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

  return pg_catalog.jsonb_build_object(
    'rooms', v_rooms, 'dailyAnswers', v_daily, 'reports', v_reports,
    'coPlayers', v_co, 'statsGames', v_stats, 'rateLimitEvents', v_rate,
    'idempotencyKeys', v_idem, 'orphans', v_orphans);
end
$$;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('bj-retention', '17 3 * * *', 'select bj.retention_job()');
  end if;
end
$$;

call bj.lockdown();
