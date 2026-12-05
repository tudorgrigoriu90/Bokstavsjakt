-- BJ-214 (server) · Daily leaderboard (FR-072): top 100, own rank, friends (opt-in, OQ-27).
-- * Opt-in is profiles.settings.friendsLeaderboard = true (default off). The key is not in the
--   v1 ProfileSettings contract yet, so update_profile does not accept it (OQ-54: CORE adds it
--   with the next PROTOCOL_VERSION bump, then bj.check_profile_settings allows it). Opting out
--   (false / removed) deletes the user's co-player pairs at once.
-- * co_players keeps (user, co-player, last played at) pairs only while both have opted in;
--   recorded whenever both are present in the same room (join / rejoin). Pairs older than 30
--   days do not count and are deleted by retention (BJ-310); deleted with either account.
-- * Rows carry nickname and avatar only; `rank` is the global competition rank (ties share it),
--   also in `friends` (me included when I played).

create table public.co_players (
  user_id uuid not null references public.profiles (id) on delete cascade,
  co_player_id uuid not null references public.profiles (id) on delete cascade,
  last_played_at timestamptz not null,
  primary key (user_id, co_player_id),
  check (user_id <> co_player_id)
);
create index co_players_last_played_idx on public.co_players (last_played_at);

create or replace function bj.friends_opted_in(p_uid uuid) returns boolean
language sql stable
set search_path = ''
as $$
  select coalesce((select (settings ->> 'friendsLeaderboard')::boolean from public.profiles
                    where id = p_uid), false)
$$;

-- room_players: a player present in a room pairs up with every other present player, when both
-- have opted in.
create or replace function bj.tg_room_players_co_players() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.left_at is null and (tg_op = 'INSERT' or old.left_at is not null)
     and bj.friends_opted_in(new.user_id) then
    insert into public.co_players (user_id, co_player_id, last_played_at)
    select x.a, x.b, bj.now()
      from public.room_players rp,
           lateral (values (new.user_id, rp.user_id), (rp.user_id, new.user_id)) x (a, b)
     where rp.room_id = new.room_id and rp.left_at is null and rp.user_id <> new.user_id
       and bj.friends_opted_in(rp.user_id)
    on conflict (user_id, co_player_id) do update set last_played_at = excluded.last_played_at;
  end if;
  return null;
end
$$;

create trigger room_players_co_players after insert or update of left_at on public.room_players
  for each row execute function bj.tg_room_players_co_players();

-- profiles: opting out deletes the user's pairs in both directions.
create or replace function bj.tg_profiles_friends_opt_out() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce((new.settings ->> 'friendsLeaderboard')::boolean, false) = false
     and coalesce((old.settings ->> 'friendsLeaderboard')::boolean, false) then
    delete from public.co_players where user_id = new.id or co_player_id = new.id;
  end if;
  return null;
end
$$;

create trigger profiles_friends_opt_out after update of settings on public.profiles
  for each row execute function bj.tg_profiles_friends_opt_out();

-- A 'YYYY-MM-DD' payload date, or invalid_payload { field }.
create or replace function bj.p_date(p jsonb, p_key text) returns date
language plpgsql immutable
set search_path = ''
as $$
begin
  if bj.p_text(p, p_key) !~ '^\d{4}-\d{2}-\d{2}$' then
    perform bj.raise('invalid_payload', pg_catalog.jsonb_build_object('field', p_key));
  end if;
  return (p ->> p_key)::date;
exception
  when datetime_field_overflow or invalid_datetime_format then
    perform bj.raise('invalid_payload', pg_catalog.jsonb_build_object('field', p_key));
end
$$;

-- Ranked players of a day: frozen scores once finalised, live totals before.
create or replace function bj.daily_board(p_date date)
returns table (user_id uuid, points integer, rank integer, submitted_at timestamptz)
language sql stable
set search_path = ''
as $$
  with t as (
    select da.user_id, da.submitted_at,
           case when c.finalized_at is not null and da.score is not null then da.score
                else coalesce(lt.total, 0) end as points
      from public.daily_answers da
      join public.daily_challenges c on c.date = da.date
      left join bj.daily_totals(p_date) lt on lt.user_id = da.user_id
     where da.date = p_date)
  select t.user_id, t.points, (pg_catalog.rank() over (order by t.points desc))::integer,
         t.submitted_at
    from t
$$;

create or replace function bj.leaderboard_row(p_user uuid, p_points integer, p_rank integer)
returns jsonb
language sql stable
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object('rank', p_rank, 'userId', p_user, 'nickname', pr.nickname,
                                       'avatar', pr.avatar, 'points', p_points)
    from public.profiles pr where pr.id = p_user
$$;

-------------------------------------------------------------------------------------------------
-- RPC: get_daily_leaderboard({ date }) → { top: Row[] (≤ 100), me: Row | null, friends: Row[] }
-------------------------------------------------------------------------------------------------
create or replace function public.get_daily_leaderboard(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_date date;
  v_board jsonb;
begin
  perform bj.check_payload(p, array['date'], array['date']);
  v_date := bj.p_date(p, 'date');

  with b as materialized (select * from bj.daily_board(v_date))
  select pg_catalog.jsonb_build_object(
    'top', coalesce((
      select pg_catalog.jsonb_agg(bj.leaderboard_row(t.user_id, t.points, t.rank)
                                  order by t.rank, t.submitted_at, t.user_id)
        from (select * from b order by rank, submitted_at, user_id limit 100) t), '[]'),
    'me', (select bj.leaderboard_row(b.user_id, b.points, b.rank) from b where b.user_id = v_uid),
    'friends', coalesce((
      select pg_catalog.jsonb_agg(bj.leaderboard_row(b.user_id, b.points, b.rank)
                                  order by b.rank, b.submitted_at, b.user_id)
        from b
       where bj.friends_opted_in(v_uid)
         and (b.user_id = v_uid
              or (bj.friends_opted_in(b.user_id)
                  and exists (select 1 from public.co_players cp
                               where cp.user_id = v_uid and cp.co_player_id = b.user_id
                                 and cp.last_played_at > bj.now() - interval '30 days')))), '[]'))
    into v_board;
  return v_board;
end
$$;

call bj.lockdown();
