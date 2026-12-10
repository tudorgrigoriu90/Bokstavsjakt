-- BJ-342 · Daily-challenge leagues for Kubi Club members (ADR 0009), one per game country.
-- * A season is a calendar month in the country's time zone. Points are the member's frozen daily
--   challenge scores of that month (a day counts once it is finalized, within the hour after it ends).
-- * Tiers 1–5: Bronze, Silver, Gold, Platinum, Diamond. A Club member joins Bronze on first
--   playing the daily challenge or opening the league.
-- * When a season ends (bj.league_job, hourly, idempotent per country and season), each tier ranks
--   its current Club members by points (ties: earlier member first). The top fifth (rounded up,
--   only players with points) moves up. The bottom fifth (rounded down) and everyone without
--   points moves down. Bronze never goes lower and Diamond never higher. Members whose Club has
--   lapsed keep their tier, frozen, and are not shown.
-- * Free players are not affected: the normal daily leaderboard stays as it is.

create table public.league_members (
  user_id uuid not null references public.profiles (id) on delete cascade,
  lang text not null references public.languages (code),
  tier smallint not null default 1 check (tier between 1 and 5),
  joined_at timestamptz not null default now(),
  primary key (user_id, lang)
);
create index league_members_tier_idx on public.league_members (lang, tier);

create table public.league_history (
  user_id uuid not null references public.profiles (id) on delete cascade,
  lang text not null references public.languages (code),
  season date not null check (pg_catalog.date_part('day', season) = 1),
  tier smallint not null check (tier between 1 and 5),
  points integer not null,
  rank integer not null,
  outcome text not null check (outcome in ('promoted', 'stayed', 'relegated')),
  primary key (user_id, lang, season)
);

-- Seasons already closed per country (idempotency of the job).
create table public.league_seasons (
  lang text not null references public.languages (code),
  season date not null,
  closed_at timestamptz not null default now(),
  primary key (lang, season)
);

create or replace function bj.league_tier_name(p_tier integer) returns text
language sql immutable
set search_path = ''
as $$
  select (array['bronze', 'silver', 'gold', 'platinum', 'diamond'])[p_tier]
$$;

-- First day of the current season in country p_lang.
create or replace function bj.league_season(p_at timestamptz, p_lang text) returns date
language sql stable
set search_path = ''
as $$
  select pg_catalog.date_trunc('month', bj.local_date(p_at, p_lang))::date
$$;

-- Points of user p_uid in country p_lang for the season starting p_season.
create or replace function bj.league_points(p_uid uuid, p_lang text, p_season date) returns integer
language sql stable
set search_path = ''
as $$
  select coalesce(sum(score), 0)::integer from public.daily_answers
   where user_id = p_uid and lang = p_lang
     and date >= p_season and date < (p_season + interval '1 month')::date
$$;

-- The ranked table of a tier: current Club members only.
create or replace function bj.league_table(p_lang text, p_tier integer, p_season date)
returns table (user_id uuid, points integer, rank integer, n integer)
language sql stable
set search_path = ''
as $$
  with m as (
    select lm.user_id, lm.joined_at, bj.league_points(lm.user_id, p_lang, p_season) as points
      from public.league_members lm
     where lm.lang = p_lang and lm.tier = p_tier and bj.has_club(lm.user_id)
  )
  select m.user_id, m.points,
         (pg_catalog.row_number() over (order by m.points desc, m.joined_at, m.user_id))::integer,
         (count(*) over ())::integer
    from m
$$;

-- How many move up and down in a tier of p_n players, of whom p_with_points scored.
create or replace function bj.league_moves(p_tier integer, p_n integer, p_with_points integer,
                                           out up integer, out down integer)
language sql immutable
set search_path = ''
as $$
  select case when p_tier < 5 then least(ceil(p_n / 5.0)::integer, p_with_points) else 0 end,
         case when p_tier > 1 then floor(p_n / 5.0)::integer else 0 end
$$;

create or replace function bj.league_join(p_uid uuid, p_lang text) returns void
language sql
set search_path = ''
as $$
  insert into public.league_members (user_id, lang, joined_at)
  select p_uid, p_lang, bj.now() where bj.has_club(p_uid)
  on conflict (user_id, lang) do nothing
$$;

create or replace function bj.tg_daily_answers_league() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform bj.league_join(new.user_id, new.lang);
  return null;
end
$$;

create trigger daily_answers_league after insert on public.daily_answers
  for each row execute function bj.tg_daily_answers_league();

-- Closes season p_season of country p_lang: history rows and new tiers (idempotent).
create or replace function bj.close_league_season(p_lang text, p_season date) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_tier integer;
  v_n integer;
  v_scored integer;
  v_up integer;
  v_down integer;
begin
  insert into public.league_seasons (lang, season, closed_at) values (p_lang, p_season, bj.now())
  on conflict do nothing;
  if not found then
    return;
  end if;
  for v_tier in 1 .. 5 loop
    select count(*)::integer, count(*) filter (where t.points > 0)::integer into v_n, v_scored
      from bj.league_table(p_lang, v_tier, p_season) t;
    select m.up, m.down into v_up, v_down from bj.league_moves(v_tier, v_n, v_scored) m;
    insert into public.league_history (user_id, lang, season, tier, points, rank, outcome)
    select t.user_id, p_lang, p_season, v_tier, t.points, t.rank,
           case when t.rank <= v_up then 'promoted'
                when v_tier > 1 and (t.rank > t.n - v_down or t.points = 0) then 'relegated'
                else 'stayed' end
      from bj.league_table(p_lang, v_tier, p_season) t
    on conflict do nothing;
  end loop;
  update public.league_members lm
     set tier = lm.tier + case h.outcome when 'promoted' then 1 when 'relegated' then -1 else 0 end
    from public.league_history h
   where h.user_id = lm.user_id and h.lang = lm.lang and h.lang = p_lang and h.season = p_season;
end
$$;

-- Hourly: closes the previous season of every country once its new month has begun.
create or replace function bj.league_job() returns void
language plpgsql
set search_path = ''
as $$
declare
  v_lang text;
begin
  for v_lang in select code from public.languages order by code loop
    perform bj.close_league_season(
      v_lang, (bj.league_season(bj.now(), v_lang) - interval '1 month')::date);
  end loop;
end
$$;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('bj-leagues', '19 * * * *', 'select bj.league_job()');
  end if;
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: get_league({ lang? }) → { season, endsAt, tier, table: Row[] (≤ 50), me: Row, promote,
--   relegate, last: { season, tier, outcome } | null }. Club members only (club_required).
-------------------------------------------------------------------------------------------------
create or replace function public.get_league(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_lang text;
  v_season date;
  v_tier integer;
  v_up integer;
  v_down integer;
  v_table jsonb;
begin
  perform bj.check_payload(p, array['lang']);
  v_lang := bj.p_lang(p);
  if not bj.has_club(v_uid) then
    perform bj.raise('club_required');
  end if;
  perform bj.league_join(v_uid, v_lang);
  v_season := bj.league_season(bj.now(), v_lang);
  select tier into v_tier from public.league_members where user_id = v_uid and lang = v_lang;

  select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.rank) into v_table
    from bj.league_table(v_lang, v_tier, v_season) t;
  select m.up, m.down into v_up, v_down
    from bj.league_moves(v_tier, pg_catalog.jsonb_array_length(v_table),
                         (select count(*)::integer from pg_catalog.jsonb_array_elements(v_table) e
                           where (e ->> 'points')::integer > 0)) m;

  return pg_catalog.jsonb_build_object(
    'season', pg_catalog.to_char(v_season, 'YYYY-MM'),
    'endsAt', bj.iso(((v_season + interval '1 month')::timestamp)
                     at time zone (select time_zone from public.languages where code = v_lang)),
    'tier', bj.league_tier_name(v_tier),
    'table', coalesce((
      select pg_catalog.jsonb_agg(bj.leaderboard_row((e ->> 'user_id')::uuid,
                                                     (e ->> 'points')::integer,
                                                     (e ->> 'rank')::integer)
                                  order by (e ->> 'rank')::integer)
        from pg_catalog.jsonb_array_elements(v_table) e
       where (e ->> 'rank')::integer <= 50), '[]'),
    'me', (select bj.leaderboard_row(v_uid, (e ->> 'points')::integer, (e ->> 'rank')::integer)
             from pg_catalog.jsonb_array_elements(v_table) e
            where (e ->> 'user_id')::uuid = v_uid),
    'promote', v_up,
    'relegate', v_down,
    'last', (select pg_catalog.jsonb_build_object(
                      'season', pg_catalog.to_char(h.season, 'YYYY-MM'),
                      'tier', bj.league_tier_name(h.tier), 'outcome', h.outcome)
               from public.league_history h
              where h.user_id = v_uid and h.lang = v_lang
              order by h.season desc limit 1));
end
$$;

-- Export (BJ-252, BJ-317, BJ-272, BJ-361) plus the leagues (BJ-342).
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
               'lang', da.lang,
               'date', pg_catalog.to_char(da.date, 'YYYY-MM-DD'),
               'answers', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                                     'text', a ->> 'text', 'valid', a ->> 'norm' is not null)
                                     order by o), '[]')
                             from pg_catalog.jsonb_array_elements(da.answers)
                                  with ordinality x (a, o)),
               'result', bj.daily_result(da.date, v_uid, da.lang),
               'submittedAt', bj.iso(da.submitted_at)) order by da.date, da.lang)
        from public.daily_answers da
       where da.user_id = v_uid and da.date >= v_today - 7), '[]'),
    'coPlayers', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'userId', co_player_id, 'lastPlayedAt', bj.iso(last_played_at))
               order by last_played_at desc, co_player_id)
        from public.co_players where user_id = v_uid), '[]'),
    'activeMonths', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.to_char(month, 'YYYY-MM') order by month)
        from public.usage_active_users where user_id = v_uid), '[]'),
    'leagues', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'lang', lang, 'tier', bj.league_tier_name(tier)) order by lang)
        from public.league_members where user_id = v_uid), '[]'),
    'leagueHistory', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'lang', lang, 'season', pg_catalog.to_char(season, 'YYYY-MM'),
               'tier', bj.league_tier_name(tier), 'points', points, 'rank', rank,
               'outcome', outcome) order by season, lang)
        from public.league_history where user_id = v_uid), '[]'));
end
$$;

-- PROTOCOL_VERSION of packages/protocol (10: Club leagues). Bump together.
create or replace function bj.protocol_version() returns integer
language sql immutable
set search_path = ''
as $$
  select 10
$$;

call bj.lockdown();
