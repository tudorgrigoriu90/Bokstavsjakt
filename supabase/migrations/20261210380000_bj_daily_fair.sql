-- BJ-405 · The daily challenge cannot be farmed.
-- * Rarity (per-answer points, total, rank, the leaderboard) stays hidden until the day is final,
--   so a second account learns nothing from a first one during the day.
-- * get_daily({ start: true }) records when the player pressed Start; submit_daily is refused
--   (`too_late`) more than daily.seconds + daily.submitGraceSeconds (90 + 10 s) after it, and
--   (`wrong_state`) without a start.

create table public.daily_starts (
  lang text not null,
  date date not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  started_at timestamptz not null,
  primary key (lang, date, user_id)
);
alter table public.daily_starts enable row level security;
revoke all on public.daily_starts from anon, authenticated;

update public.app_config set value = value || '{"seconds": 90, "submitGraceSeconds": 10}'
 where key = 'daily';

-- The live score of a player's day (what finalisation freezes); never shown before it.
create or replace function bj.daily_scored(p_date date, p_uid uuid, p_lang text default 'sv')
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


-- What a player sees of their day: the frozen result once final, otherwise only which answers
-- were valid (no points, total or rank) with final = false.
create or replace function bj.daily_result(p_date date, p_uid uuid, p_lang text default 'sv')
returns jsonb
language plpgsql stable
set search_path = ''
as $$
declare
  v_c public.daily_challenges;
  v_a public.daily_answers;
  v_r jsonb;
begin
  select * into v_c from public.daily_challenges where lang = p_lang and date = p_date;
  select * into v_a from public.daily_answers
   where lang = p_lang and date = p_date and user_id = p_uid;
  if v_a.user_id is null then
    return null;
  end if;
  if v_c.finalized_at is not null and v_a.result is not null then
    return v_a.result || pg_catalog.jsonb_build_object(
      'streak', bj.daily_streak(p_uid, p_lang), 'final', true);
  end if;
  v_r := bj.daily_scored(p_date, p_uid, p_lang);
  if v_c.finalized_at is not null then
    return v_r || '{"final": true}';
  end if;
  return v_r || pg_catalog.jsonb_build_object(
    'answers', coalesce((select pg_catalog.jsonb_agg(e || '{"points": 0}' order by o)
                           from pg_catalog.jsonb_array_elements(v_r -> 'answers')
                                with ordinality x (e, o)), '[]'),
    'total', 0, 'rank', null, 'final', false);
end
$$;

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
    v_r := bj.daily_scored(p_date, v_uid, p_lang) - 'streak';
    update public.daily_answers set result = v_r, score = (v_r ->> 'total')::integer
     where lang = p_lang and date = p_date and user_id = v_uid;
  end loop;
  update public.daily_challenges set finalized_at = bj.now()
   where lang = p_lang and date = p_date;
end
$$;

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
  perform bj.check_payload(p, array['lang', 'start'], array[]::text[]);
  v_lang := bj.p_lang(p);
  v_c := bj.ensure_daily(bj.local_date(bj.now(), v_lang), v_lang);
  v_result := bj.daily_result(v_c.date, v_uid, v_lang);
  if p ? 'start' and bj.p_bool(p, 'start') and v_result is null then
    perform bj.ensure_profile_row(v_uid);
    insert into public.daily_starts (lang, date, user_id, started_at)
    values (v_lang, v_c.date, v_uid, bj.now())
    on conflict (lang, date, user_id) do nothing;
  end if;
  return pg_catalog.jsonb_build_object(
    'date', pg_catalog.to_char(v_c.date, 'YYYY-MM-DD'), 'letter', v_c.letter,
    'categories', v_c.categories, 'played', v_result is not null)
    || case when v_result is null then '{}'::jsonb
            else pg_catalog.jsonb_build_object('result', v_result) end;
end
$$;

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
  v_started timestamptz;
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
  if not bj.daily_date_open(v_date, v_lang) then
    perform bj.raise('wrong_day');
  end if;
  if v_existing.user_id is not null then
    perform bj.raise('already_played');
  end if;
  select started_at into v_started from public.daily_starts
   where lang = v_lang and date = v_date and user_id = v_uid;
  if v_started is null then
    perform bj.raise('wrong_state');
  end if;
  if bj.now() > v_started + pg_catalog.make_interval(
       secs => bj.config_int('daily', 'seconds', 90)
               + bj.config_int('daily', 'submitGraceSeconds', 10)) then
    perform bj.raise('too_late');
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

create or replace function bj.daily_job() returns void
language plpgsql
set search_path = ''
as $$
declare
  v_lang text;
  v_today date;
  v_date date;
begin
  delete from public.daily_starts where started_at < bj.now() - interval '7 days';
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
       where lang = v_lang and finalized_at is null
         and date < bj.local_date(bj.now() - interval '60 seconds', v_lang)
       order by date
    loop
      perform bj.finalize_daily(v_date, v_lang);
    end loop;
  end loop;
end
$$;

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
  -- Live totals would show which answers are rare: nothing until the day is final.
  if not exists (select 1 from public.daily_challenges
                  where lang = v_lang and date = v_date and finalized_at is not null) then
    return '{"top": [], "me": null, "friends": [], "final": false}';
  end if;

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
  return v_board || '{"final": true}';
end
$$;

create or replace function bj.protocol_version() returns integer
language sql immutable
set search_path = ''
as $$
  select 20
$$;

call bj.lockdown();
