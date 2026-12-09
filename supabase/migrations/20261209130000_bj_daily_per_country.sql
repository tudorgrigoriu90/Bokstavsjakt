-- BJ-361 · One daily challenge, leaderboard and streak per country (OQ-70, protocol 7).
-- * public.languages gains time_zone: a country's day starts at its local midnight (sv
--   Europe/Stockholm, ro Europe/Bucharest).
-- * daily_challenges, daily_answers, daily_stats and daily_streaks are keyed by lang; existing
--   rows are Swedish (default 'sv').
-- * Every daily function takes p_lang (default 'sv'): the letter comes from that language's
--   default pool, categories from its library, answers are normalised and looked up in its
--   dictionaries. get_daily, submit_daily and get_daily_leaderboard take an optional `lang`.
-- * bj.daily_streak(uid) (Stats.dailyStreak) is the best current streak over all countries;
--   DailyResult.streak is the country's own.

alter table public.languages add column time_zone text not null default 'Europe/Stockholm';
update public.languages set time_zone = 'Europe/Bucharest' where code = 'ro';

-- The calendar date of p_at in the country of p_lang.
create or replace function bj.local_date(p_at timestamptz, p_lang text) returns date
language sql stable
set search_path = ''
as $$
  select (p_at at time zone coalesce((select time_zone from public.languages where code = p_lang),
                                     'Europe/Stockholm'))::date
$$;

-- An optional payload `lang` (a code in public.languages), default 'sv'.
create or replace function bj.p_lang(p jsonb) returns text
language plpgsql stable
set search_path = ''
as $$
begin
  if not (p ? 'lang') then
    return 'sv';
  end if;
  if not bj.json_str_in(p -> 'lang', array(select code from public.languages)) then
    perform bj.raise('invalid_payload', '{"field": "lang"}');
  end if;
  return p ->> 'lang';
end
$$;

-- Re-key the tables.
alter table public.daily_answers drop constraint daily_answers_date_fkey;
alter table public.daily_stats drop constraint daily_stats_date_fkey;

alter table public.daily_challenges
  add column lang text not null default 'sv' references public.languages (code);
alter table public.daily_challenges drop constraint daily_challenges_pkey;
alter table public.daily_challenges add primary key (lang, date);

alter table public.daily_answers add column lang text not null default 'sv';
alter table public.daily_answers drop constraint daily_answers_pkey;
alter table public.daily_answers add primary key (lang, date, user_id);
alter table public.daily_answers add constraint daily_answers_challenge_fkey
  foreign key (lang, date) references public.daily_challenges (lang, date) on delete cascade;
create index daily_answers_user_idx on public.daily_answers (user_id);

alter table public.daily_stats add column lang text not null default 'sv';
alter table public.daily_stats drop constraint daily_stats_pkey;
alter table public.daily_stats add primary key (lang, date, category_index, normalized);
alter table public.daily_stats add constraint daily_stats_challenge_fkey
  foreign key (lang, date) references public.daily_challenges (lang, date) on delete cascade;

alter table public.daily_streaks
  add column lang text not null default 'sv' references public.languages (code);
alter table public.daily_streaks drop constraint daily_streaks_pkey;
alter table public.daily_streaks add primary key (user_id, lang);

-- The one-country signatures are replaced by ones with p_lang.
drop function bj.ensure_daily(date);
drop function bj.daily_totals(date);
drop function bj.daily_result(date, uuid);
drop function bj.finalize_daily(date);
drop function bj.daily_board(date);

-- The challenge of p_lang on p_date, created on first use (race-safe; a re-run is a no-op).
create or replace function bj.ensure_daily(p_date date, p_lang text default 'sv')
returns public.daily_challenges
language plpgsql
set search_path = ''
as $$
declare
  v public.daily_challenges;
  v_letter text;
  v_categories jsonb;
  v_n integer := bj.config_int('daily', 'categories', 8);
  v_min integer := bj.config_int('daily', 'minEntries', 3);
  v_best_letter text;
  v_best jsonb;
begin
  select * into v from public.daily_challenges where lang = p_lang and date = p_date;
  if found then
    return v;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('daily:' || p_lang || ':' || p_date::text, 0));
  select * into v from public.daily_challenges where lang = p_lang and date = p_date;
  if found then
    return v;
  end if;

  -- Letters in random order; the first with enough categories wins. If none has v_n, the letter
  -- with the most eligible categories is used (at least 3, the game minimum).
  for v_letter in
    select l from public.languages, pg_catalog.unnest(default_pool) l
     where code = p_lang order by pg_catalog.random()
  loop
    select pg_catalog.jsonb_agg(c order by o) into v_categories
      from (
        select pg_catalog.jsonb_build_object('id', cl.id, 'name', cl.name, 'custom', false,
                                             'dict', cl.dict) as c,
               pg_catalog.random() as o
          from public.category_library cl
         where cl.lang = p_lang and cl.dict is not null and cl.pack_id is null
           and cl.season_id is null
           and (select count(*) from public.dictionary_entries e
                 where e.lang = p_lang and e.dict = cl.dict
                   and pg_catalog.left(e.normalized, 1)
                       = pg_catalog.lower(v_letter collate "und-x-icu")) >= v_min
         order by o
         limit v_n) x;
    if pg_catalog.jsonb_array_length(coalesce(v_categories, '[]')) >= v_n then
      v_best_letter := v_letter;
      v_best := v_categories;
      exit;
    end if;
    if pg_catalog.jsonb_array_length(coalesce(v_categories, '[]'))
       > pg_catalog.jsonb_array_length(coalesce(v_best, '[]')) then
      v_best_letter := v_letter;
      v_best := v_categories;
    end if;
  end loop;
  if pg_catalog.jsonb_array_length(coalesce(v_best, '[]')) < 3 then
    perform bj.raise('wrong_state', '{"reason": "no dictionaries for the daily challenge"}');
  end if;

  insert into public.daily_challenges (lang, date, letter, categories, created_at)
  values (p_lang, p_date, v_best_letter, v_best, bj.now())
  returning * into v;
  return v;
end
$$;

-- Live totals of every player of a country's day.
create or replace function bj.daily_totals(p_date date, p_lang text default 'sv')
returns table (user_id uuid, total integer)
language sql stable
set search_path = ''
as $$
  with players as (select count(*)::integer as n from public.daily_answers
                    where lang = p_lang and date = p_date)
  select da.user_id,
         coalesce(sum(case when s.count is not null then bj.daily_points(s.count, p.n) end),
                  0)::integer
    from public.daily_answers da
    cross join players p
    left join lateral (
      select (x.ord - 1)::integer as idx, x.v ->> 'norm' as norm
        from pg_catalog.jsonb_array_elements(da.answers) with ordinality x (v, ord)
       where x.v ->> 'norm' is not null) e on true
    left join public.daily_stats s
      on s.lang = p_lang and s.date = p_date and s.category_index = e.idx and s.normalized = e.norm
   where da.lang = p_lang and da.date = p_date
   group by da.user_id
$$;

-- The country's current streak: the stored one while its last day is today or yesterday.
create or replace function bj.daily_streak(p_uid uuid, p_lang text) returns integer
language sql stable
set search_path = ''
as $$
  select coalesce((select streak from public.daily_streaks
                    where user_id = p_uid and lang = p_lang
                      and last_date >= bj.local_date(bj.now(), p_lang) - 1), 0)
$$;

-- Stats.dailyStreak: the best current streak over all countries.
create or replace function bj.daily_streak(p_uid uuid) returns integer
language sql stable
set search_path = ''
as $$
  select coalesce(max(bj.daily_streak(p_uid, code)), 0)::integer from public.languages
$$;

create or replace function bj.tg_daily_answers_streak() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.daily_streaks (user_id, lang, streak, last_date)
  values (new.user_id, new.lang, 1, new.date)
  on conflict (user_id, lang) do update
    set streak = case when public.daily_streaks.last_date = excluded.last_date - 1
                      then public.daily_streaks.streak + 1
                      when public.daily_streaks.last_date = excluded.last_date
                      then public.daily_streaks.streak
                      else 1 end,
        last_date = greatest(public.daily_streaks.last_date, excluded.last_date);
  return null;
end
$$;

-- DailyResult (docs/API.md §2) of user p_uid for a country's day, or null if they did not play.
-- Frozen days return the stored result; the streak is always current.
create or replace function bj.daily_result(p_date date, p_uid uuid, p_lang text default 'sv')
returns jsonb
language plpgsql stable
set search_path = ''
as $$
declare
  v_c public.daily_challenges;
  v_a public.daily_answers;
  v_players integer;
  v_answers jsonb;
  v_total integer;
  v_rank integer;
begin
  select * into v_c from public.daily_challenges where lang = p_lang and date = p_date;
  select * into v_a from public.daily_answers
   where lang = p_lang and date = p_date and user_id = p_uid;
  if v_a.user_id is null then
    return null;
  end if;
  if v_c.finalized_at is not null and v_a.result is not null then
    return v_a.result || pg_catalog.jsonb_build_object('streak', bj.daily_streak(p_uid, p_lang));
  end if;

  select count(*)::integer into v_players from public.daily_answers
   where lang = p_lang and date = p_date;
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
           'text', x.v ->> 'text',
           'valid', x.v ->> 'norm' is not null,
           'points', case when x.v ->> 'norm' is null then 0
                          else bj.daily_points(coalesce(s.count, 1), v_players) end)
           order by x.ord), '[]')
    into v_answers
    from pg_catalog.jsonb_array_elements(v_a.answers) with ordinality x (v, ord)
    left join public.daily_stats s
      on s.lang = p_lang and s.date = p_date and s.category_index = x.ord - 1
     and s.normalized = x.v ->> 'norm';
  select coalesce(sum((e ->> 'points')::integer), 0)::integer into v_total
    from pg_catalog.jsonb_array_elements(v_answers) e;
  select 1 + count(*)::integer into v_rank from bj.daily_totals(p_date, p_lang) t
   where t.total > v_total;

  return pg_catalog.jsonb_build_object(
    'date', pg_catalog.to_char(p_date, 'YYYY-MM-DD'), 'letter', v_c.letter, 'answers', v_answers,
    'total', v_total, 'rank', v_rank, 'players', v_players,
    'streak', bj.daily_streak(p_uid, p_lang));
end
$$;

-- Freezes a finished day's results (idempotent).
create or replace function bj.finalize_daily(p_date date, p_lang text default 'sv') returns void
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid;
  v_r jsonb;
begin
  perform 1 from public.daily_challenges
   where lang = p_lang and date = p_date and finalized_at is null for update;
  if not found then
    return;
  end if;
  for v_uid in select user_id from public.daily_answers where lang = p_lang and date = p_date loop
    v_r := bj.daily_result(p_date, v_uid, p_lang) - 'streak';
    update public.daily_answers set result = v_r, score = (v_r ->> 'total')::integer
     where lang = p_lang and date = p_date and user_id = v_uid;
  end loop;
  update public.daily_challenges set finalized_at = bj.now()
   where lang = p_lang and date = p_date;
end
$$;

-- pg_cron job (hourly): for every country, prepare today and tomorrow and freeze finished days.
-- A country whose challenge cannot be built yet is skipped; get_daily still answers wrong_state.
create or replace function bj.daily_job() returns void
language plpgsql
set search_path = ''
as $$
declare
  v_lang text;
  v_today date;
  v_date date;
begin
  for v_lang in select code from public.languages order by code loop
    v_today := bj.local_date(bj.now(), v_lang);
    -- A country without dictionaries yet (wrong_state) must not stop the other countries.
    begin
      perform bj.ensure_daily(v_today, v_lang);
      perform bj.ensure_daily(v_today + 1, v_lang);
    exception when others then
      if sqlerrm <> 'wrong_state' then
        raise;
      end if;
    end;
    for v_date in
      select date from public.daily_challenges
       where lang = v_lang and date < v_today and finalized_at is null
       order by date
    loop
      perform bj.finalize_daily(v_date, v_lang);
    end loop;
  end loop;
end
$$;

-- Ranked players of a country's day: frozen scores once finalised, live totals before.
create or replace function bj.daily_board(p_date date, p_lang text default 'sv')
returns table (user_id uuid, points integer, rank integer, submitted_at timestamptz)
language sql stable
set search_path = ''
as $$
  with t as (
    select da.user_id, da.submitted_at,
           case when c.finalized_at is not null and da.score is not null then da.score
                else coalesce(lt.total, 0) end as points
      from public.daily_answers da
      join public.daily_challenges c on c.lang = da.lang and c.date = da.date
      left join bj.daily_totals(p_date, p_lang) lt on lt.user_id = da.user_id
     where da.lang = p_lang and da.date = p_date)
  select t.user_id, t.points, (pg_catalog.rank() over (order by t.points desc))::integer,
         t.submitted_at
    from t
$$;

-------------------------------------------------------------------------------------------------
-- RPC: get_daily({ lang? }) → { date, letter, categories, played, result? } (today, local time)
-------------------------------------------------------------------------------------------------
create or replace function public.get_daily(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_lang text;
  v_c public.daily_challenges;
  v_result jsonb;
begin
  perform bj.check_payload(p, array['lang'], array[]::text[]);
  v_lang := bj.p_lang(p);
  v_c := bj.ensure_daily(bj.local_date(bj.now(), v_lang), v_lang);
  v_result := bj.daily_result(v_c.date, v_uid, v_lang);
  return pg_catalog.jsonb_build_object(
    'date', pg_catalog.to_char(v_c.date, 'YYYY-MM-DD'), 'letter', v_c.letter,
    'categories', v_c.categories, 'played', v_result is not null)
    || case when v_result is null then '{}'::jsonb
            else pg_catalog.jsonb_build_object('result', v_result) end;
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: submit_daily({ date, answers: string[], idempotencyKey, lang? }) → DailyResult
-- As in BJ-212, for the country `lang`: its local day, its normalisation and dictionaries.
-------------------------------------------------------------------------------------------------
create or replace function public.submit_daily(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_lang text;
  v_date date;
  v_key text;
  v_c public.daily_challenges;
  v_existing public.daily_answers;
  v_stored jsonb := '[]';
  v_text text;
  v_norm text;
  v_dict text;
  i integer := 0;
begin
  perform bj.check_payload(p, array['date', 'answers', 'idempotencyKey', 'lang'],
                           array['date', 'answers', 'idempotencyKey']);
  v_lang := bj.p_lang(p);
  v_key := bj.p_uuid(p, 'idempotencyKey')::text;
  if bj.p_text(p, 'date') !~ '^\d{4}-\d{2}-\d{2}$' then
    perform bj.raise('invalid_payload', '{"field": "date"}');
  end if;
  begin
    v_date := (p ->> 'date')::date;
  exception when others then
    perform bj.raise('invalid_payload', '{"field": "date"}');
  end;
  if pg_catalog.jsonb_typeof(p -> 'answers') <> 'array'
     or pg_catalog.jsonb_array_length(p -> 'answers') > bj.config_int('daily', 'categories', 8)
     or exists (select 1 from pg_catalog.jsonb_array_elements(p -> 'answers') a
                 where pg_catalog.jsonb_typeof(a) <> 'string'
                    or pg_catalog.char_length(a #>> '{}') > 40) then
    perform bj.raise('invalid_payload', '{"field": "answers"}');
  end if;

  perform bj.ensure_profile_row(v_uid);
  select * into v_existing from public.daily_answers
   where lang = v_lang and date = v_date and user_id = v_uid;
  if found and v_existing.idempotency_key = v_key then
    return bj.daily_result(v_date, v_uid, v_lang);
  end if;
  if v_date <> bj.local_date(bj.now(), v_lang) then
    perform bj.raise('wrong_day');
  end if;
  if v_existing.user_id is not null then
    perform bj.raise('already_played');
  end if;

  v_c := bj.ensure_daily(v_date, v_lang);
  for v_text in select a #>> '{}' from pg_catalog.jsonb_array_elements(p -> 'answers') a loop
    v_dict := v_c.categories -> i ->> 'dict';
    v_norm := bj.normalize(v_text, v_lang);
    if v_norm = '' or v_dict is null or not bj.starts_with_letter(v_text, v_c.letter, v_lang)
       or not exists (select 1 from public.dictionary_entries
                       where lang = v_lang and dict = v_dict and normalized = v_norm) then
      v_norm := null;
    end if;
    v_stored := v_stored || pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object('text', v_text, 'norm', v_norm));
    i := i + 1;
  end loop;

  insert into public.daily_answers (lang, date, user_id, answers, idempotency_key, submitted_at)
  values (v_lang, v_date, v_uid, v_stored, v_key, bj.now())
  on conflict (lang, date, user_id) do nothing;
  if not found then
    perform bj.raise('already_played'); -- a parallel attempt won
  end if;
  insert into public.daily_stats (lang, date, category_index, normalized, count)
  select v_lang, v_date, (x.ord - 1)::integer, x.v ->> 'norm', 1
    from pg_catalog.jsonb_array_elements(v_stored) with ordinality x (v, ord)
   where x.v ->> 'norm' is not null
  on conflict (lang, date, category_index, normalized)
  do update set count = public.daily_stats.count + 1;
  return bj.daily_result(v_date, v_uid, v_lang);
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: get_daily_leaderboard({ date, lang? }) → as in BJ-214, for the country `lang`.
-------------------------------------------------------------------------------------------------
create or replace function public.get_daily_leaderboard(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_date date;
  v_lang text;
  v_board jsonb;
begin
  perform bj.check_payload(p, array['date', 'lang'], array['date']);
  v_date := bj.p_date(p, 'date');
  v_lang := bj.p_lang(p);

  with b as materialized (select * from bj.daily_board(v_date, v_lang))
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

-- Export (BJ-252, BJ-317, BJ-272): daily answers carry their country.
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
        from public.usage_active_users where user_id = v_uid), '[]'));
end
$$;

-- PROTOCOL_VERSION of packages/protocol (7: the daily challenge per country).
create or replace function bj.protocol_version() returns integer
language sql immutable
set search_path = ''
as $$
  select 7
$$;

call bj.lockdown();
