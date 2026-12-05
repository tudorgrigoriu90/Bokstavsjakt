-- BJ-311 (server) · Free-tier usage (NFR-SCALE-3). bj.usage_job() runs daily at 00:23 UTC
-- (pg_cron 'bj-usage') and writes the usage_daily row of the previous Stockholm day. It is
-- idempotent (values are set, not added):
-- * db_size_bytes: pg_database_size of this database;
-- * realtime_messages: broadcasts that day, counted once per receiving player (the conservative
--   rule of docs/CAPACITY.md): a room broadcast counts the room's seats, any other topic 1. It is
--   read from realtime.messages, which Supabase keeps for about 3 days;
-- * active_users: players whose room seat overlapped the day or who played the daily challenge.
--   They are also added to usage_active_users (month, user) for the monthly active users;
--   months before the previous one are dropped.
-- rooms_created / games_started / rounds_completed are counted live by bj.bump_usage.
-- View usage_vs_limits (service role only) compares the latest row with the limits in
-- app_config.free_tier: DB size (latest), realtime messages (sum of the 30 days up to the latest
-- row) and monthly active users (the latest row's month). `alert` is percent ≥ alertPercent.
-- The GitHub Actions check (scripts/check-usage.mjs) reads it.

insert into public.app_config (key, value) values
  ('free_tier', '{"dbSizeBytes": 524288000, "realtimeMessagesPerMonth": 2000000,
                  "monthlyActiveUsers": 50000, "alertPercent": 70}')
on conflict (key) do nothing;

create table public.usage_active_users (
  month date not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (month, user_id)
);

create or replace function bj.usage_job() returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_day date := bj.stockholm_date(bj.now()) - 1;
  v_from timestamptz := (v_day::timestamp) at time zone 'Europe/Stockholm';
  v_to timestamptz := ((v_day + 1)::timestamp) at time zone 'Europe/Stockholm';
  v_month date := pg_catalog.date_trunc('month', v_day)::date;
  v_messages bigint;
  v_users uuid[];
begin
  select coalesce(pg_catalog.sum(case when r.id is null then 1 else
                    (select pg_catalog.count(*) from public.room_players rp where rp.room_id = r.id)
                  end), 0)
    into v_messages
    from realtime.messages m
    left join public.rooms r on m.topic = 'room:' || r.id::text
   where m.inserted_at >= v_from and m.inserted_at < v_to;

  v_users := array(
    select user_id from public.room_players where joined_at < v_to and last_seen_at >= v_from
    union
    select user_id from public.daily_answers where submitted_at >= v_from and submitted_at < v_to);

  insert into public.usage_active_users (month, user_id)
  select v_month, u from pg_catalog.unnest(v_users) u
   where exists (select 1 from public.profiles p where p.id = u)
  on conflict do nothing;
  delete from public.usage_active_users
   where month < (v_month - interval '1 month')::date;

  insert into public.usage_daily (date, realtime_messages, active_users, db_size_bytes)
  values (v_day, v_messages, pg_catalog.cardinality(v_users), pg_catalog.pg_database_size(pg_catalog.current_database()))
  on conflict (date) do update
    set realtime_messages = excluded.realtime_messages, active_users = excluded.active_users,
        db_size_bytes = excluded.db_size_bytes;

  return pg_catalog.jsonb_build_object('date', pg_catalog.to_char(v_day, 'YYYY-MM-DD'),
                                       'realtimeMessages', v_messages, 'activeUsers', pg_catalog.cardinality(v_users));
end
$$;

create or replace view public.usage_vs_limits with (security_invoker = true) as
  with latest as (
    select date, db_size_bytes from public.usage_daily order by date desc limit 1
  ), lim as (
    select value as v from public.app_config where key = 'free_tier'
  ), used as (
    select 'db_size'::text as metric, coalesce(l.db_size_bytes, 0)::numeric as used,
           (lim.v ->> 'dbSizeBytes')::numeric as limit_value
      from latest l, lim
    union all
    select 'realtime_messages',
           (select coalesce(pg_catalog.sum(d.realtime_messages), 0) from public.usage_daily d
             where d.date > l.date - 30 and d.date <= l.date),
           (lim.v ->> 'realtimeMessagesPerMonth')::numeric
      from latest l, lim
    union all
    select 'monthly_active_users',
           (select pg_catalog.count(*) from public.usage_active_users a
             where a.month = pg_catalog.date_trunc('month', l.date)::date),
           (lim.v ->> 'monthlyActiveUsers')::numeric
      from latest l, lim
  )
  select u.metric, u.used, u.limit_value,
         pg_catalog.round(100 * u.used / nullif(u.limit_value, 0), 1) as percent,
         coalesce(100 * u.used / nullif(u.limit_value, 0)
                  >= coalesce((select (v ->> 'alertPercent')::numeric from lim), 70), false) as alert
    from used u, lim;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('bj-usage', '23 0 * * *', 'select bj.usage_job()');
  end if;
end
$$;

call bj.lockdown();
revoke all on table public.usage_active_users from anon, authenticated;
revoke all on public.usage_vs_limits from anon, authenticated;
grant select on public.usage_vs_limits to service_role;
grant select on public.usage_daily, public.usage_active_users, public.app_config to service_role;
