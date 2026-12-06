-- BJ-272 (server) · Pro extended stats (FR-131): per-category success rate, rarest valid answers
-- (own only) and head-to-head against co-players. Captured at game end together with the basic
-- stats (bj.record_game_stats, idempotent through stats_games), so the 24 h deletion of game
-- content does not touch them. Captured for every player (a later Pro purchase shows the
-- history; the data is in the export either way); only reading needs Pro.
-- * player_category_stats: per library category (custom categories are one-off names and are not
--   tracked), the rounds the player took part in and how many of their answers were valid.
-- * answer_frequency: how often each valid answer was given in a library category, over all
--   games (no user ids; the "seen" count of the rarest answers).
-- * player_rare_answers: the player's own valid answers with the lowest frequency, at most 20
--   kept per player (10 returned), so rarity can be re-ranked as frequencies grow.
-- * head_to_head: per (player, co-player) games, wins, losses and draws by final score.
-- No broadcast is sent (the realtime message budget is unchanged). Everything with a user id is
-- deleted with the account (FK cascade) and exported (export_my_data.extendedStats).
-- Protocol 4: RPC get_extended_stats; Stats loses the never-sent `extended` field.

create table public.player_category_stats (
  user_id uuid not null references public.profiles (id) on delete cascade,
  category_id text not null,
  name text not null,
  rounds integer not null default 0 check (rounds >= 0),
  valid integer not null default 0 check (valid >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, category_id)
);

create table public.answer_frequency (
  category_id text not null,
  normalized text not null,
  count integer not null default 0 check (count >= 0),
  primary key (category_id, normalized)
);

create table public.player_rare_answers (
  user_id uuid not null references public.profiles (id) on delete cascade,
  category_id text not null,
  normalized text not null,
  display_text text not null,
  category_name text not null,
  letter text not null,
  played_at timestamptz not null,
  primary key (user_id, category_id, normalized)
);

create table public.head_to_head (
  user_id uuid not null references public.profiles (id) on delete cascade,
  opponent_id uuid not null references public.profiles (id) on delete cascade,
  games integer not null default 0 check (games >= 0),
  wins integer not null default 0 check (wins >= 0),
  losses integer not null default 0 check (losses >= 0),
  draws integer not null default 0 check (draws >= 0),
  last_played_at timestamptz not null,
  primary key (user_id, opponent_id),
  check (user_id <> opponent_id)
);
create index head_to_head_opponent_idx on public.head_to_head (opponent_id);

-- Library category of a round slot, or null for a custom (or malformed) one.
create or replace function bj.library_category_id(p_category jsonb) returns text
language sql immutable
set search_path = ''
as $$
  select case when pg_catalog.jsonb_typeof(p_category -> 'id') = 'string'
                   and (p_category -> 'custom') is distinct from 'true'::jsonb
              then p_category ->> 'id' end
$$;

-- The valid answers of a game's decided rounds in library categories.
create or replace function bj.game_valid_answers(p_room_id uuid)
returns table (user_id uuid, category_id text, category_name text, normalized text,
               display_text text, letter text, number integer)
language sql stable
set search_path = ''
as $$
  select a.user_id, bj.library_category_id(r.categories -> a.category_index),
         coalesce(r.categories -> a.category_index ->> 'name', ''), a.normalized, a.display_text,
         r.letter, r.number
    from public.rounds r
    join public.answers a on a.round_id = r.id
   where r.room_id = p_room_id and r.state = 'DONE' and a.is_valid is true and a.normalized <> ''
     and bj.library_category_id(r.categories -> a.category_index) is not null
$$;

create or replace function bj.record_extended_stats(p_room_id uuid, p_ended_at timestamptz)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_users uuid[];
begin
  -- Per-category success over the decided rounds of the game.
  insert into public.player_category_stats as s (user_id, category_id, name, rounds, valid,
                                                  updated_at)
  select x.user_id, x.category_id, (pg_catalog.array_agg(x.name order by x.number desc))[1],
         count(*)::integer, (count(*) filter (where x.is_valid))::integer, bj.now()
    from (select u.user_id, bj.library_category_id(c.cat) as category_id,
                 coalesce(c.cat ->> 'name', '') as name, r.number, a.is_valid is true as is_valid
            from public.rounds r
           cross join lateral pg_catalog.unnest(r.participants) u (user_id)
           cross join lateral pg_catalog.jsonb_array_elements(r.categories)
                 with ordinality c (cat, idx)
            left join public.answers a
              on a.round_id = r.id and a.user_id = u.user_id and a.category_index = c.idx - 1
           where r.room_id = p_room_id and r.state = 'DONE'
             and exists (select 1 from public.profiles p where p.id = u.user_id)) x
   where x.category_id is not null
   group by x.user_id, x.category_id
  on conflict (user_id, category_id) do update
    set rounds = s.rounds + excluded.rounds,
        valid = s.valid + excluded.valid,
        name = excluded.name,
        updated_at = excluded.updated_at;

  -- Valid answers of the game, per library category (all players; the counts carry no user id).
  insert into public.answer_frequency as f (category_id, normalized, count)
  select category_id, normalized, count(*)::integer from bj.game_valid_answers(p_room_id)
   group by category_id, normalized
  on conflict (category_id, normalized) do update set count = f.count + excluded.count;

  -- Own rare answers: upsert this game's, then keep the 20 rarest per player.
  insert into public.player_rare_answers as pr (user_id, category_id, normalized, display_text,
                                                category_name, letter, played_at)
  select distinct on (g.user_id, g.category_id, g.normalized)
         g.user_id, g.category_id, g.normalized, g.display_text, g.category_name, g.letter,
         p_ended_at
    from bj.game_valid_answers(p_room_id) g
   where exists (select 1 from public.profiles p where p.id = g.user_id)
   order by g.user_id, g.category_id, g.normalized, g.number desc
  on conflict (user_id, category_id, normalized) do update
    set display_text = excluded.display_text, category_name = excluded.category_name,
        letter = excluded.letter, played_at = greatest(pr.played_at, excluded.played_at);

  v_users := array(select distinct g.user_id from bj.game_valid_answers(p_room_id) g);
  delete from public.player_rare_answers x
   using (select pr.user_id, pr.category_id, pr.normalized,
                 pg_catalog.row_number() over (
                   partition by pr.user_id
                   order by coalesce(f.count, 0), pr.played_at desc,
                            pr.display_text collate "C") as rn
            from public.player_rare_answers pr
            left join public.answer_frequency f
              on f.category_id = pr.category_id and f.normalized = pr.normalized
           where pr.user_id = any (v_users)) k
   where x.user_id = k.user_id and x.category_id = k.category_id
     and x.normalized = k.normalized and k.rn > 20;

  -- Head-to-head by final score among the game's participants.
  with players as (
    select rp.user_id, rp.score_total
      from public.room_players rp
     where rp.room_id = p_room_id
       and rp.user_id in (select pg_catalog.unnest(participants) from public.rounds
                           where room_id = p_room_id)
       and exists (select 1 from public.profiles p where p.id = rp.user_id)
  )
  insert into public.head_to_head as h (user_id, opponent_id, games, wins, losses, draws,
                                        last_played_at)
  select me.user_id, op.user_id, 1,
         (me.score_total > op.score_total)::integer,
         (me.score_total < op.score_total)::integer,
         (me.score_total = op.score_total)::integer,
         p_ended_at
    from players me join players op on op.user_id <> me.user_id
  on conflict (user_id, opponent_id) do update
    set games = h.games + 1,
        wins = h.wins + excluded.wins,
        losses = h.losses + excluded.losses,
        draws = h.draws + excluded.draws,
        last_played_at = greatest(h.last_played_at, excluded.last_played_at);
end
$$;

-- Unchanged from 20261205200000_bj_player_stats.sql except the call of
-- bj.record_extended_stats after the once-per-game guard.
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

  perform bj.record_extended_stats(p_room_id, p_ended_at);
end
$$;

-- docs/API.md ExtendedStats of `p_uid` (no Pro check: also used by export_my_data).
create or replace function bj.extended_stats_json(p_uid uuid) returns jsonb
language sql stable
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'categories', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'categoryId', c.category_id, 'name', c.name, 'rounds', c.rounds,
               'valid', c.valid, 'rate', c.rate) order by c.rounds desc, c.rate desc, c.name)
        from (select s.*, round(s.valid::numeric / s.rounds, 2) as rate
                from public.player_category_stats s
               where s.user_id = p_uid and s.rounds > 0
               order by s.rounds desc, s.valid desc, s.name limit 50) c), '[]'),
    'rarestAnswers', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'text', r.display_text, 'categoryId', r.category_id, 'category', r.category_name,
               'letter', r.letter, 'seenCount', r.seen)
               order by r.seen, r.played_at desc, r.display_text collate "C")
        from (select pr.*, greatest(coalesce(f.count, 1), 1) as seen
                from public.player_rare_answers pr
                left join public.answer_frequency f
                  on f.category_id = pr.category_id and f.normalized = pr.normalized
               where pr.user_id = p_uid
               order by seen, pr.played_at desc, pr.display_text collate "C" limit 10) r), '[]'),
    'headToHead', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'userId', h.opponent_id, 'nickname', h.nickname, 'avatar', h.avatar,
               'games', h.games, 'wins', h.wins, 'losses', h.losses, 'draws', h.draws)
               order by h.games desc, h.last_played_at desc, h.opponent_id)
        from (select hh.*, p.nickname, p.avatar
                from public.head_to_head hh
                join public.profiles p on p.id = hh.opponent_id
               where hh.user_id = p_uid
                 and not exists (select 1 from public.blocks b
                                  where b.user_id = p_uid and b.blocked_user_id = hh.opponent_id
                                    and b.kind = 'block')
               order by hh.games desc, hh.last_played_at desc, hh.opponent_id limit 10) h), '[]'))
$$;

-------------------------------------------------------------------------------------------------
-- RPC: get_extended_stats({}) → ExtendedStats (Pro). pro_required { field: "extendedStats" }.
-------------------------------------------------------------------------------------------------
create or replace function public.get_extended_stats(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
begin
  perform bj.check_payload(p, '{}');
  if not bj.has_pro(v_uid) then
    perform bj.raise('pro_required', '{"field": "extendedStats"}');
  end if;
  return bj.extended_stats_json(v_uid);
end
$$;

-- Export (BJ-252, BJ-317) gains extendedStats; otherwise unchanged from
-- 20261206075100_bj_export_purchase_history.sql.
create or replace function public.export_my_data(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_today date := bj.stockholm_date(bj.now());
begin
  perform bj.check_payload(p, '{}');
  return pg_catalog.jsonb_build_object(
    'exportedAt', bj.iso(bj.now()),
    'profile', coalesce(bj.profile_json(v_uid), '{}'::jsonb)
      || coalesce((select pg_catalog.jsonb_build_object(
                     'chatMutedUntil', bj.iso(chat_muted_until),
                     'bannedUntil', bj.iso(banned_until),
                     'banReason', ban_reason)
                     from public.profiles where id = v_uid), '{}'::jsonb),
    'stats', public.get_my_stats('{}'),
    'extendedStats', bj.extended_stats_json(v_uid),
    'categorySets', coalesce((
      select pg_catalog.jsonb_agg(bj.category_set_json(s) order by s.created_at, s.id)
        from public.category_sets s where s.owner_id = v_uid), '[]'),
    'entitlements', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'productId', product_id, 'active', active, 'source', source,
               'expiresAt', bj.iso(expires_at), 'updatedAt', bj.iso(updated_at))
               order by product_id)
        from public.entitlements where user_id = v_uid), '[]'),
    'entitlementLog', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'productId', product_id, 'eventType', event_type, 'active', active,
               'expiresAt', bj.iso(expires_at), 'createdAt', bj.iso(created_at))
               order by created_at, id)
        from public.entitlement_log where user_id = v_uid), '[]'),
    'blocks', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'userId', blocked_user_id, 'kind', kind, 'createdAt', bj.iso(created_at))
               order by created_at, blocked_user_id)
        from public.blocks where user_id = v_uid), '[]'),
    'reportsAuthored', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'targetId', target_id, 'roomId', room_id, 'reason', reason,
               'snapshot', snapshot #>> '{}', 'status', status,
               'createdAt', bj.iso(created_at)) order by created_at, id)
        from public.moderation_reports where reporter_id = v_uid), '[]'),
    'dailyAnswers', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'date', pg_catalog.to_char(da.date, 'YYYY-MM-DD'),
               'answers', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                                     'text', a ->> 'text', 'valid', a ->> 'norm' is not null)
                                     order by o), '[]')
                             from pg_catalog.jsonb_array_elements(da.answers)
                                  with ordinality x (a, o)),
               'result', bj.daily_result(da.date, v_uid),
               'submittedAt', bj.iso(da.submitted_at)) order by da.date)
        from public.daily_answers da
       where da.user_id = v_uid and da.date >= v_today - 7), '[]'),
    'coPlayers', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'userId', co_player_id, 'lastPlayedAt', bj.iso(last_played_at))
               order by last_played_at desc, co_player_id)
        from public.co_players where user_id = v_uid), '[]'),
    'activeMonths', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.to_char(month, 'YYYY-MM') order by month)
        from public.usage_active_users where user_id = v_uid), '[]'));
end
$$;

-- PROTOCOL_VERSION of packages/protocol (4: get_extended_stats). Bump together with the package.
create or replace function bj.protocol_version() returns integer
language sql immutable
set search_path = ''
as $$
  select 4
$$;

call bj.lockdown();
