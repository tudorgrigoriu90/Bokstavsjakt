-- BJ-344 · Club perks (ADR 0009): streak shields, extended stats and the yearly "Wrapped".
-- * Streak shields: a Club member has two a calendar month (game-country calendar, counted over
--   all countries). When they come back after missing days, each missed day uses one shield, as
--   long as the month still has shields for every missed day, and the streak goes on. Shielded
--   days are not counted as played. Free players keep the plain rule.
-- * Extended stats (BJ-272) are open to Club members as well as Pro.
-- * get_wrapped({}): from 1 December to 31 January, a member's own numbers for the year (the
--   daily challenge, shields, best league, own rare answers). It contains no other player's
--   answers or nicknames.
-- * get_my_stats gains shieldsLeft (this month, null without Club), protocol 12.

create table public.daily_streak_shields (
  user_id uuid not null references public.profiles (id) on delete cascade,
  lang text not null references public.languages (code),
  date date not null,
  primary key (user_id, lang, date)
);

-- Shields the user has already used in the calendar month of p_date (over all countries).
create or replace function bj.shields_used(p_uid uuid, p_date date) returns integer
language sql stable
set search_path = ''
as $$
  select count(*)::integer from public.daily_streak_shields
   where user_id = p_uid
     and date >= pg_catalog.date_trunc('month', p_date)::date
     and date < (pg_catalog.date_trunc('month', p_date) + interval '1 month')::date
$$;

-- True when shields can cover every missed day after p_last up to p_until (none missed: true).
create or replace function bj.shields_cover(p_uid uuid, p_last date, p_until date) returns boolean
language sql stable
set search_path = ''
as $$
  select p_until <= p_last
      or (bj.has_club(p_uid)
          and not exists (
            select 1
              from pg_catalog.generate_series(p_last + 1, p_until, interval '1 day') d
             group by pg_catalog.date_trunc('month', d)
            having count(*) + bj.shields_used(p_uid, min(d)::date) > 2))
$$;

create or replace function bj.daily_streak(p_uid uuid, p_lang text) returns integer
language sql stable
set search_path = ''
as $$
  select coalesce((select streak from public.daily_streaks
                    where user_id = p_uid and lang = p_lang
                      and bj.shields_cover(p_uid, last_date, bj.local_date(bj.now(), p_lang) - 1)),
                  0)
$$;

create or replace function bj.tg_daily_answers_streak() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_last date;
begin
  select last_date into v_last from public.daily_streaks
   where user_id = new.user_id and lang = new.lang;
  if v_last is not null and v_last < new.date - 1
     and bj.shields_cover(new.user_id, v_last, new.date - 1) then
    insert into public.daily_streak_shields (user_id, lang, date)
    select new.user_id, new.lang, d::date
      from pg_catalog.generate_series(v_last + 1, new.date - 1, interval '1 day') d
    on conflict do nothing;
  end if;
  insert into public.daily_streaks (user_id, lang, streak, last_date)
  values (new.user_id, new.lang, 1, new.date)
  on conflict (user_id, lang) do update
    set streak = case when public.daily_streaks.last_date = excluded.last_date - 1
                        or exists (select 1 from public.daily_streak_shields s
                                    where s.user_id = new.user_id and s.lang = new.lang
                                      and s.date = excluded.last_date - 1)
                      then public.daily_streaks.streak + 1
                      when public.daily_streaks.last_date = excluded.last_date
                      then public.daily_streaks.streak
                      else 1 end,
        last_date = greatest(public.daily_streaks.last_date, excluded.last_date);
  return null;
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: get_my_stats({}) → Stats, plus shieldsLeft (BJ-344).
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
    'dailyStreak', bj.daily_streak(v_uid),
    'shieldsLeft', case when bj.has_club(v_uid)
                        then greatest(0, 2 - bj.shields_used(v_uid, bj.stockholm_date(bj.now())))
                   end);
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: get_extended_stats({}) → ExtendedStats (Pro or Club). pro_required otherwise.
-------------------------------------------------------------------------------------------------
create or replace function public.get_extended_stats(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
begin
  perform bj.check_payload(p, '{}');
  if not (bj.has_pro(v_uid) or bj.has_club(v_uid)) then
    perform bj.raise('pro_required', '{"field": "extendedStats"}');
  end if;
  return bj.extended_stats_json(v_uid);
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: get_wrapped({}) → Wrapped for the year of the December just passed (Club only, 1 Dec –
--   31 Jan, wrong_state otherwise). Only the caller's own data.
-------------------------------------------------------------------------------------------------
create or replace function public.get_wrapped(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_today date := bj.stockholm_date(bj.now());
  v_year integer;
  v_from date;
  v_to date;
begin
  perform bj.check_payload(p, '{}');
  if not bj.has_club(v_uid) then
    perform bj.raise('club_required');
  end if;
  if pg_catalog.date_part('month', v_today) = 12 then
    v_year := pg_catalog.date_part('year', v_today)::integer;
  elsif pg_catalog.date_part('month', v_today) = 1 then
    v_year := pg_catalog.date_part('year', v_today)::integer - 1;
  else
    perform bj.raise('wrong_state');
  end if;
  v_from := pg_catalog.make_date(v_year, 1, 1);
  v_to := pg_catalog.make_date(v_year + 1, 1, 1);

  return pg_catalog.jsonb_build_object(
    'year', v_year,
    'daysPlayed', (select count(distinct date)::integer from public.daily_answers
                    where user_id = v_uid and date >= v_from and date < v_to),
    'dailyPoints', (select coalesce(sum(score), 0)::integer from public.daily_answers
                     where user_id = v_uid and date >= v_from and date < v_to),
    'bestDailyRank', (select min((result ->> 'rank')::integer) from public.daily_answers
                       where user_id = v_uid and date >= v_from and date < v_to),
    -- Played days in a row per country, a shielded day bridging the gap (not counted).
    'longestStreak', coalesce((
      with days as (
        select lang, date, true as played from public.daily_answers
         where user_id = v_uid and date >= v_from and date < v_to
        union all
        select lang, date, false from public.daily_streak_shields
         where user_id = v_uid and date >= v_from and date < v_to),
      runs as (
        select lang, played,
               date - (pg_catalog.row_number() over (partition by lang order by date))::integer
                 as run
          from days)
      select max(n)::integer from (
        select count(*) filter (where played) as n from runs group by lang, run) x), 0),
    'shieldsUsed', (select count(*)::integer from public.daily_streak_shields
                     where user_id = v_uid and date >= v_from and date < v_to),
    'bestLeague', (select bj.league_tier_name(max(tier)) from public.league_history
                    where user_id = v_uid and season >= v_from and season < v_to),
    'rareAnswers', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'text', x.display_text, 'category', x.category_name, 'letter', x.letter))
        from (select display_text, category_name, letter from public.player_rare_answers
               where user_id = v_uid and played_at >= v_from and played_at < v_to
               order by played_at desc, category_id limit 3) x), '[]'));
end
$$;

-- Export (BJ-252, BJ-317, BJ-272, BJ-361) plus the leagues (BJ-342) private leagues (BJ-343) and streak shields (BJ-344).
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
        from public.league_history where user_id = v_uid), '[]'),
    'privateLeagues', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'name', l.name, 'code', l.code, 'lang', l.lang,
               'createdByMe', l.created_by = v_uid, 'joinedAt', bj.iso(m.joined_at))
               order by m.joined_at, l.id)
        from public.private_league_members m
        join public.private_leagues l on l.id = m.league_id
       where m.user_id = v_uid), '[]'),
    'streakShields', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'lang', lang, 'date', pg_catalog.to_char(date, 'YYYY-MM-DD')) order by date, lang)
        from public.daily_streak_shields where user_id = v_uid), '[]'));
end
$$;

-- PROTOCOL_VERSION of packages/protocol (12: Club perks). Bump together.
create or replace function bj.protocol_version() returns integer
language sql immutable
set search_path = ''
as $$
  select 12
$$;

call bj.lockdown();
