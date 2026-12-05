-- BJ-212 · Daily challenge (FR-070, FR-071, NFR-REL-7, NFR-SEC-2). One shared challenge per
-- Europe/Stockholm calendar day: a letter from the sv default pool and 8 dictionary-backed library
-- categories (no packs or seasons) that each have at least app_config.daily.minEntries words on
-- that letter. One attempt per user and day; an answer is valid iff its normalised form starts
-- with the letter and is in the category's dictionary. Rarity points per valid answer, from the
-- share of the day's players who gave the same normalised answer in that category:
-- < 5 % → 10, 5–20 % (both ends inclusive) → 7, > 20 % → 4; invalid → 0. Results are live until
-- the day ends, then frozen (daily_answers.result / score, daily_challenges.finalized_at).
-- The hourly pg_cron job `bj-daily` prepares today and tomorrow and freezes past days; it also
-- keeps the free project from pausing (NFR-REL-7, docs/RUNBOOK.md).

insert into public.app_config (key, value) values ('daily', '{"categories": 8, "minEntries": 3}')
on conflict (key) do nothing;

create or replace function bj.stockholm_date(p_at timestamptz) returns date
language sql stable
set search_path = ''
as $$
  select (p_at at time zone 'Europe/Stockholm')::date
$$;

-- The challenge of p_date, created on first use (race-safe; a re-run is a no-op).
create or replace function bj.ensure_daily(p_date date) returns public.daily_challenges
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
  select * into v from public.daily_challenges where date = p_date;
  if found then
    return v;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('daily:' || p_date::text, 0));
  select * into v from public.daily_challenges where date = p_date;
  if found then
    return v;
  end if;

  -- Letters in random order; the first with enough categories wins. If none has v_n, the letter
  -- with the most eligible categories is used (at least 3, the game minimum).
  for v_letter in
    select l from public.languages, pg_catalog.unnest(default_pool) l
     where code = 'sv' order by pg_catalog.random()
  loop
    select pg_catalog.jsonb_agg(c order by o) into v_categories
      from (
        select pg_catalog.jsonb_build_object('id', cl.id, 'name', cl.name, 'custom', false,
                                             'dict', cl.dict) as c,
               pg_catalog.random() as o
          from public.category_library cl
         where cl.lang = 'sv' and cl.dict is not null and cl.pack_id is null
           and cl.season_id is null
           and (select count(*) from public.dictionary_entries e
                 where e.lang = 'sv' and e.dict = cl.dict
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

  insert into public.daily_challenges (date, letter, categories, created_at)
  values (p_date, v_best_letter, v_best, bj.now())
  returning * into v;
  return v;
end
$$;

create or replace function bj.daily_points(p_count integer, p_players integer) returns integer
language sql immutable
set search_path = ''
as $$
  select case when p_count * 100 < 5 * p_players then 10
              when p_count * 100 > 20 * p_players then 4
              else 7 end
$$;

-- Streak placeholder until BJ-215.
create or replace function bj.daily_streak(p_uid uuid) returns integer
language sql stable
set search_path = ''
as $$
  select 0
$$;

-- Live totals of every player of a day.
create or replace function bj.daily_totals(p_date date)
returns table (user_id uuid, total integer)
language sql stable
set search_path = ''
as $$
  with players as (select count(*)::integer as n from public.daily_answers where date = p_date)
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
      on s.date = p_date and s.category_index = e.idx and s.normalized = e.norm
   where da.date = p_date
   group by da.user_id
$$;

-- DailyResult (docs/API.md §2) of user p_uid for p_date, or null if they did not play. Frozen
-- days return the stored result; the streak is always current.
create or replace function bj.daily_result(p_date date, p_uid uuid) returns jsonb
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
  select * into v_c from public.daily_challenges where date = p_date;
  select * into v_a from public.daily_answers where date = p_date and user_id = p_uid;
  if v_a.user_id is null then
    return null;
  end if;
  if v_c.finalized_at is not null and v_a.result is not null then
    return v_a.result || pg_catalog.jsonb_build_object('streak', bj.daily_streak(p_uid));
  end if;

  select count(*)::integer into v_players from public.daily_answers where date = p_date;
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
           'text', x.v ->> 'text',
           'valid', x.v ->> 'norm' is not null,
           'points', case when x.v ->> 'norm' is null then 0
                          else bj.daily_points(coalesce(s.count, 1), v_players) end)
           order by x.ord), '[]')
    into v_answers
    from pg_catalog.jsonb_array_elements(v_a.answers) with ordinality x (v, ord)
    left join public.daily_stats s
      on s.date = p_date and s.category_index = x.ord - 1 and s.normalized = x.v ->> 'norm';
  select coalesce(sum((e ->> 'points')::integer), 0)::integer into v_total
    from pg_catalog.jsonb_array_elements(v_answers) e;
  select 1 + count(*)::integer into v_rank from bj.daily_totals(p_date) t where t.total > v_total;

  return pg_catalog.jsonb_build_object(
    'date', pg_catalog.to_char(p_date, 'YYYY-MM-DD'), 'letter', v_c.letter, 'answers', v_answers,
    'total', v_total, 'rank', v_rank, 'players', v_players, 'streak', bj.daily_streak(p_uid));
end
$$;

-- Freezes a finished day's results (idempotent).
create or replace function bj.finalize_daily(p_date date) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid;
  v_r jsonb;
begin
  perform 1 from public.daily_challenges where date = p_date and finalized_at is null for update;
  if not found then
    return;
  end if;
  for v_uid in select user_id from public.daily_answers where date = p_date loop
    v_r := bj.daily_result(p_date, v_uid) - 'streak';
    update public.daily_answers set result = v_r, score = (v_r ->> 'total')::integer
     where date = p_date and user_id = v_uid;
  end loop;
  update public.daily_challenges set finalized_at = bj.now() where date = p_date;
end
$$;

-- pg_cron job (hourly): prepare today and tomorrow, freeze every finished day.
create or replace function bj.daily_job() returns void
language plpgsql
set search_path = ''
as $$
declare
  v_today date := bj.stockholm_date(bj.now());
  v_date date;
begin
  perform bj.ensure_daily(v_today);
  perform bj.ensure_daily(v_today + 1);
  for v_date in
    select date from public.daily_challenges where date < v_today and finalized_at is null
     order by date
  loop
    perform bj.finalize_daily(v_date);
  end loop;
end
$$;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('bj-daily', '7 * * * *', 'select bj.daily_job()');
  end if;
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: get_daily({}) → { date, letter, categories, played, result? } (today in Stockholm)
-------------------------------------------------------------------------------------------------
create or replace function public.get_daily(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_c public.daily_challenges;
  v_result jsonb;
begin
  perform bj.check_payload(p, '{}');
  v_c := bj.ensure_daily(bj.stockholm_date(bj.now()));
  v_result := bj.daily_result(v_c.date, v_uid);
  return pg_catalog.jsonb_build_object(
    'date', pg_catalog.to_char(v_c.date, 'YYYY-MM-DD'), 'letter', v_c.letter,
    'categories', v_c.categories, 'played', v_result is not null)
    || case when v_result is null then '{}'::jsonb
            else pg_catalog.jsonb_build_object('result', v_result) end;
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: submit_daily({ date, answers: string[], idempotencyKey }) → DailyResult
-- answers[i] belongs to category i (at most one per category, each ≤ 40 code points).
-- The same idempotencyKey again returns the stored result (also after midnight); otherwise a
-- second attempt is already_played and a date other than today (Stockholm) is wrong_day.
-------------------------------------------------------------------------------------------------
create or replace function public.submit_daily(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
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
  perform bj.check_payload(p, array['date', 'answers', 'idempotencyKey'],
                           array['date', 'answers', 'idempotencyKey']);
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
  select * into v_existing from public.daily_answers where date = v_date and user_id = v_uid;
  if found and v_existing.idempotency_key = v_key then
    return bj.daily_result(v_date, v_uid);
  end if;
  if v_date <> bj.stockholm_date(bj.now()) then
    perform bj.raise('wrong_day');
  end if;
  if v_existing.user_id is not null then
    perform bj.raise('already_played');
  end if;

  v_c := bj.ensure_daily(v_date);
  for v_text in select a #>> '{}' from pg_catalog.jsonb_array_elements(p -> 'answers') a loop
    v_dict := v_c.categories -> i ->> 'dict';
    v_norm := bj.normalize(v_text, 'sv');
    if v_norm = '' or v_dict is null or not bj.starts_with_letter(v_text, v_c.letter, 'sv')
       or not exists (select 1 from public.dictionary_entries
                       where lang = 'sv' and dict = v_dict and normalized = v_norm) then
      v_norm := null;
    end if;
    v_stored := v_stored || pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object('text', v_text, 'norm', v_norm));
    i := i + 1;
  end loop;

  insert into public.daily_answers (date, user_id, answers, idempotency_key, submitted_at)
  values (v_date, v_uid, v_stored, v_key, bj.now())
  on conflict (date, user_id) do nothing;
  if not found then
    perform bj.raise('already_played'); -- a parallel attempt won
  end if;
  insert into public.daily_stats (date, category_index, normalized, count)
  select v_date, (x.ord - 1)::integer, x.v ->> 'norm', 1
    from pg_catalog.jsonb_array_elements(v_stored) with ordinality x (v, ord)
   where x.v ->> 'norm' is not null
  on conflict (date, category_index, normalized)
  do update set count = public.daily_stats.count + 1;
  return bj.daily_result(v_date, v_uid);
end
$$;

call bj.lockdown();
