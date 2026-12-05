-- BJ-270 · Stats at game end (FR-130). When a room enters GAME_OVER, every participant of the
-- game's rounds gets: +1 game, +1 win when their score_total equals the best (shared first counts),
-- the rounds they took part in, their points per round (sum of answers.points), best round and
-- letter counts. Kept in player_stats, so the 24 h deletion of game content does not touch it;
-- deleted with the account. Idempotent per game through stats_games (room id + game end time):
-- a replayed transition counts nothing twice, a rematch is a new game.
-- get_my_stats returns Stats (docs/API.md §2) without `extended` (Pro, BJ-272).

create table public.player_stats (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  games_played integer not null default 0,
  wins integer not null default 0,
  rounds_played integer not null default 0,
  total_points integer not null default 0,
  best_round integer not null default 0,
  letter_counts jsonb not null default '{}' check (jsonb_typeof(letter_counts) = 'object'),
  updated_at timestamptz not null default now()
);

-- Games already counted (no user data; pruned by retention with the rooms, BJ-310).
create table public.stats_games (
  room_id uuid not null,
  game_ended_at timestamptz not null,
  primary key (room_id, game_ended_at)
);

create or replace function bj.record_game_stats(p_room_id uuid, p_ended_at timestamptz)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_best integer;
begin
  insert into public.stats_games (room_id, game_ended_at) values (p_room_id, p_ended_at)
  on conflict do nothing;
  if not found then
    return;
  end if;

  select max(rp.score_total) into v_best
    from public.room_players rp
   where rp.room_id = p_room_id
     and rp.user_id in (select pg_catalog.unnest(participants) from public.rounds
                         where room_id = p_room_id);

  with per_round as (
    select u.user_id, r.letter,
           coalesce((select sum(a.points) from public.answers a
                      where a.round_id = r.id and a.user_id = u.user_id), 0)::integer as points
      from public.rounds r, pg_catalog.unnest(r.participants) u (user_id)
     where r.room_id = p_room_id
  ), per_user as (
    select pr.user_id, count(*)::integer as rounds, sum(pr.points)::integer as points,
           max(pr.points)::integer as best,
           (select pg_catalog.jsonb_object_agg(l.letter, l.n)
              from (select x.letter, count(*)::integer as n from per_round x
                     where x.user_id = pr.user_id group by x.letter) l) as letters
      from per_round pr
      join public.profiles p on p.id = pr.user_id
     group by pr.user_id
  )
  insert into public.player_stats as s (user_id, games_played, wins, rounds_played, total_points,
                                        best_round, letter_counts, updated_at)
  select u.user_id, 1,
         case when rp.score_total = v_best then 1 else 0 end,
         u.rounds, u.points, u.best, u.letters, bj.now()
    from per_user u
    left join public.room_players rp on rp.room_id = p_room_id and rp.user_id = u.user_id
  on conflict (user_id) do update
    set games_played = s.games_played + 1,
        wins = s.wins + excluded.wins,
        rounds_played = s.rounds_played + excluded.rounds_played,
        total_points = s.total_points + excluded.total_points,
        best_round = greatest(s.best_round, excluded.best_round),
        letter_counts = (
          select coalesce(pg_catalog.jsonb_object_agg(k, v), '{}')
            from (select k, sum(n)::integer as v
                    from (select key as k, value::integer as n
                            from pg_catalog.jsonb_each_text(s.letter_counts)
                          union all
                          select key, value::integer
                            from pg_catalog.jsonb_each_text(excluded.letter_counts)) a
                   group by k) b),
        updated_at = excluded.updated_at;
end
$$;

create or replace function bj.tg_rooms_game_over_stats() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.state = 'GAME_OVER' and old.state is distinct from 'GAME_OVER' then
    perform bj.record_game_stats(new.id, coalesce(new.game_ended_at, bj.now()));
  end if;
  return null;
end
$$;

create trigger rooms_game_over_stats after update of state on public.rooms
  for each row execute function bj.tg_rooms_game_over_stats();

-------------------------------------------------------------------------------------------------
-- RPC: get_my_stats({}) → Stats. averageRoundPoints has one decimal; mostUsedLetter is the most
-- played letter (ties: the lowest code point), null before any game.
-------------------------------------------------------------------------------------------------
create or replace function public.get_my_stats(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  s public.player_stats;
begin
  perform bj.check_payload(p, '{}');
  select * into s from public.player_stats where user_id = v_uid;
  return pg_catalog.jsonb_build_object(
    'gamesPlayed', coalesce(s.games_played, 0),
    'wins', coalesce(s.wins, 0),
    'averageRoundPoints', case when coalesce(s.rounds_played, 0) = 0 then 0
                               else round(s.total_points::numeric / s.rounds_played, 1) end,
    'bestRound', coalesce(s.best_round, 0),
    'mostUsedLetter', (select key from pg_catalog.jsonb_each_text(coalesce(s.letter_counts, '{}'))
                        order by value::integer desc, key collate "C" limit 1),
    'dailyStreak', bj.daily_streak(v_uid));
end
$$;

call bj.lockdown();
