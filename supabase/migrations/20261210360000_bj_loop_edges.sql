-- BJ-400 · Low-severity game-loop corrections (audit): the clock after a lock, host steps need
-- expectedVersion, leaving or kicking re-checks "all done", 60 s daily grace at midnight, a
-- purchase for a user without a profile row creates it, the letter after a restarted pool is not
-- the last one, the COLLECTING guard reads the stored grace, a room-wide password failure cap and
-- bcrypt cost 10.

-- The lock time: a request that waited for a room lock judges deadlines by when it got the lock,
-- not by when its transaction started (now()). The test clock still wins.
create or replace function bj.now() returns timestamptz
language sql stable
set search_path = ''
as $$
  select coalesce(nullif(pg_catalog.current_setting('bj.test_now', true), '')::timestamptz,
                  nullif(pg_catalog.current_setting('bj.locked_at', true), '')::timestamptz,
                  pg_catalog.now())
$$;

create or replace function bj.mark_locked() returns void
language sql volatile
set search_path = ''
as $$
  select null::void from (select pg_catalog.set_config('bj.locked_at',
                                                       pg_catalog.clock_timestamp()::text, true)) s
$$;

create or replace function bj.lock_room(p_room_id uuid) returns public.rooms
language plpgsql
set search_path = ''
as $$
declare
  v public.rooms;
begin
  select * into v from public.rooms where id = p_room_id for update;
  if not found then
    perform bj.raise('room_not_found');
  end if;
  perform bj.mark_locked();
  return v;
end
$$;

create or replace function public.submit_answers(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_room_id uuid;
  v_key uuid;
  v_answers text[];
  v_round public.rounds;
  v_prev public.round_submissions;
  v_lang text;
  v_total integer;
  v_filled integer;
  v_closes timestamptz;
begin
  perform bj.check_payload(p, array['roomId', 'roundId', 'answers', 'idempotencyKey'],
                           array['roomId', 'roundId', 'answers', 'idempotencyKey']);
  v_room_id := bj.p_uuid(p, 'roomId');
  v_key := bj.p_uuid(p, 'idempotencyKey');
  v_answers := bj.p_text_array(p, 'answers');
  if exists (select 1 from pg_catalog.unnest(v_answers) a where pg_catalog.char_length(a) > 40) then
    perform bj.raise('invalid_payload', '{"field": "answers"}');
  end if;
  perform bj.require_member(v_room_id, v_uid);

  -- FOR SHARE: submissions run side by side but never interleave with a state change of the
  -- round (STOPP, end of COLLECTING), which updates the row.
  select * into v_round from public.rounds
   where id = bj.p_uuid(p, 'roundId') and room_id = v_room_id
   for share;
  perform bj.mark_locked();
  if v_round.id is null or v_round.started_at is null then
    perform bj.raise('wrong_state');
  end if;

  v_prev := bj.previous_submission(v_round.id, v_uid);
  if v_prev.idempotency_key = v_key::text then
    return bj.submission_result(v_round.id, v_uid, v_key);
  end if;
  if not v_uid = any (v_round.participants) then
    perform bj.raise('wrong_state');
  end if;
  v_closes := coalesce(v_round.grace_until, v_round.deadline_at + pg_catalog.make_interval(
       secs => bj.config_int('room_timing', 'graceSeconds', 3)))
    + pg_catalog.make_interval(secs => bj.config_int('room_timing', 'submitSlackSeconds', 1));
  if v_round.state not in ('ANSWERING', 'COLLECTING') or bj.now() > v_closes then
    if v_prev.round_id is not null then
      return bj.submission_result(v_round.id, v_uid, v_key);
    end if;
    perform bj.raise('too_late');
  end if;
  v_total := pg_catalog.jsonb_array_length(v_round.categories);
  if coalesce(pg_catalog.array_length(v_answers, 1), 0) > v_total then
    perform bj.raise('invalid_payload', '{"field": "answers"}');
  end if;

  select r.settings ->> 'language' into v_lang from public.rooms r where r.id = v_room_id;
  -- The submission row first: it locks the player's sheet, so racing submissions run one after
  -- the other and the last one wins.
  insert into public.round_submissions (round_id, user_id, idempotency_key, received_at)
  values (v_round.id, v_uid, v_key::text, bj.now())
  on conflict (round_id, user_id) do update
    set idempotency_key = excluded.idempotency_key, received_at = excluded.received_at,
        filled_count = 0;
  delete from public.answers where round_id = v_round.id and user_id = v_uid;
  insert into public.answers (round_id, user_id, category_index, text, display_text, normalized,
                              auto_invalid_reason)
  select v_round.id, v_uid, i - 1, t, coalesce(bj.mask_profanity(t, v_lang), ''),
         bj.normalize(t, v_lang), bj.answer_reason(t, v_round.letter, v_lang)
    from pg_catalog.generate_series(1, v_total) i,
         lateral (select bj.sanitize_answer(v_answers[i]) as t) s;

  select count(*) into v_filled from public.answers
   where round_id = v_round.id and user_id = v_uid and normalized <> '';
  update public.round_submissions set filled_count = v_filled
   where round_id = v_round.id and user_id = v_uid;

  if v_round.stopped_by = v_uid then
    update public.rounds
       set stop_claim_ok = bj.can_press_stop(
             (select settings ->> 'stopRule' from public.rooms where id = v_room_id), v_filled, v_total)
     where id = v_round.id;
  end if;
  return pg_catalog.jsonb_build_object('accepted', true, 'receivedAt', bj.iso(bj.now()));
end
$$;

create or replace function public.advance_room(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_room public.rooms;
begin
  perform bj.check_payload(p, array['roomId', 'expectedVersion'], array['roomId']);
  perform bj.require_member(bj.p_uuid(p, 'roomId'), v_uid);
  perform bj.check_presence(bj.p_uuid(p, 'roomId'));
  v_room := bj.lock_room(bj.p_uuid(p, 'roomId'));
  if not bj.is_stale(p, v_room) then
    -- A host step needs expectedVersion: a repeated tap must not skip two screens.
    perform bj.advance(v_room.id, v_room.host_id = v_uid and p ? 'expectedVersion');
  end if;
  return bj.room_snapshot(v_room.id, v_uid);
end
$$;

create or replace function bj.next_state(p_state text, p_event text, ctx jsonb) returns jsonb
language plpgsql immutable
set search_path = ''
as $$
declare
  v_now timestamptz := (ctx ->> 'now')::timestamptz;
  v_deadline timestamptz := (ctx ->> 'deadlineAt')::timestamptz;
  v_by_host boolean := (ctx ->> 'byHost')::boolean;
  v_version integer := (ctx ->> 'stateVersion')::integer;
  v_round integer := (ctx ->> 'currentRound')::integer;
  v_next integer;
  fail_due constant jsonb := '{"ok": false, "error": "not_due"}';
begin
  case p_state || '/' || p_event
    when 'LOBBY/start' then
      if not v_by_host then return '{"ok": false, "error": "not_host"}'; end if;
      if (ctx ->> 'playerCount')::integer < 2 then
        return '{"ok": false, "error": "not_enough_players"}';
      end if;
      return bj.state_ok('LETTER_REVEAL', v_version, 1, null);
    when 'LETTER_REVEAL/reveal_done' then
      return case when v_now >= v_deadline then bj.state_ok('ANSWERING', v_version, v_round, null)
                  else fail_due end;
    when 'ANSWERING/stop' then
      return bj.state_ok('COLLECTING', v_version, v_round, null);
    when 'ANSWERING/timeout' then
      return case when v_now >= v_deadline then bj.state_ok('COLLECTING', v_version, v_round, null)
                  else fail_due end;
    when 'COLLECTING/collect_done' then
      return case when v_now >= coalesce((ctx ->> 'graceUntil')::timestamptz,
                                         v_deadline + interval '3 seconds')
                  then bj.state_ok('VALIDATING', v_version, v_round, 0) else fail_due end;
    when 'VALIDATING/review_advance' then
      if not ((ctx ->> 'allReviewersDone')::boolean or coalesce(v_now >= v_deadline, false)
              or (v_deadline is null and v_by_host)) then
        return fail_due;
      end if;
      v_next := coalesce((ctx ->> 'reviewCategoryIndex')::integer, 0) + 1;
      return case when v_next < (ctx ->> 'categoryCount')::integer
                  then bj.state_ok('VALIDATING', v_version, v_round, v_next)
                  else bj.state_ok('ROUND_RESULTS', v_version, v_round, null) end;
    when 'ROUND_RESULTS/results_done' then
      if not v_by_host and not coalesce(v_now >= v_deadline, false) then
        return fail_due;
      end if;
      return case when v_round < (ctx ->> 'totalRounds')::integer
                  then bj.state_ok('LETTER_REVEAL', v_version, v_round + 1, null)
                  else bj.state_ok('GAME_OVER', v_version, v_round, null) end;
    when 'GAME_OVER/rematch' then
      return case when v_by_host then bj.state_ok('LOBBY', v_version, 0, null)
                  else '{"ok": false, "error": "not_host"}' end;
    when 'LOBBY/close', 'GAME_OVER/close' then
      return case when (ctx ->> 'playerCount')::integer = 0
                    or v_now - (ctx ->> 'lastActivityAt')::timestamptz >= interval '30 minutes'
                    or v_by_host
                  then bj.state_ok('CLOSED', v_version, v_round, null) else fail_due end;
    else
      return '{"ok": false, "error": "wrong_state"}';
  end case;
end
$$;

create or replace function bj.room_ctx(p_room public.rooms, p_by_host boolean) returns jsonb
language sql stable
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'stateVersion', p_room.state_version,
    'now', bj.now(),
    'byHost', p_by_host,
    'playerCount', (select count(*) from public.room_players
                     where room_id = p_room.id and left_at is null),
    'deadlineAt', p_room.deadline_at,
    'lastActivityAt', p_room.last_activity_at,
    'currentRound', p_room.current_round,
    'totalRounds', (p_room.settings ->> 'rounds')::integer,
    'reviewCategoryIndex', rd.review_category_index,
    'graceUntil', rd.grace_until,
    'categoryCount', pg_catalog.jsonb_array_length(coalesce(rd.categories, p_room.settings -> 'categories')),
    'allReviewersDone', coalesce(bj.review_done_count(rd.id, rd.review_category_index)
                                 >= bj.eligible_reviewers(rd.id), false))
  from (select 1) one
  left join public.rounds rd on rd.room_id = p_room.id and rd.number = p_room.current_round
$$;

-- The letter after a used-up pool is never the one just played (pools of 2+ letters).
create or replace function bj.draw_letter(p_pool text[], p_used text[]) returns jsonb
language plpgsql volatile
set search_path = ''
as $$
declare
  v_used text[] := array(select distinct u from pg_catalog.unnest(p_used) u where u = any (p_pool));
  v_available text[] := array(select distinct l from pg_catalog.unnest(p_pool) l
                               where not l = any (v_used) order by l);
  v_last text := p_used[pg_catalog.cardinality(p_used)];
  v_letter text;
begin
  if pg_catalog.cardinality(v_available) = 0 then
    v_used := '{}';
    v_available := array(select distinct l from pg_catalog.unnest(p_pool) l order by l);
    if pg_catalog.cardinality(v_available) > 1 then
      v_available := array(select l from pg_catalog.unnest(v_available) l
                            where l is distinct from v_last order by l);
    end if;
  end if;
  v_letter := v_available[bj.random_int(pg_catalog.cardinality(v_available)) + 1];
  return pg_catalog.jsonb_build_object('letter', v_letter, 'used', pg_catalog.to_jsonb(v_used || v_letter));
end
$$;

-- Leaving, being kicked or timing out during VALIDATING can make "everyone is done" true.
create or replace function bj.tg_room_players_left() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.rooms where id = new.room_id and state = 'VALIDATING')
     and exists (select 1 from public.room_players where room_id = new.room_id and left_at is null)
  then
    perform bj.advance(new.room_id, false);
  end if;
  return null;
end
$$;

create trigger room_players_left
  after update of left_at on public.room_players
  for each row when (old.left_at is null and new.left_at is not null)
  execute function bj.tg_room_players_left();

-- The daily challenge of a date is open on that local day and for 60 s after its midnight
-- (an answer sent at 23:59:59 that arrives at 00:00:01 still counts).
create or replace function bj.daily_date_open(p_date date, p_lang text) returns boolean
language sql stable
set search_path = ''
as $$
  select p_date = bj.local_date(bj.now(), p_lang)
      or p_date = bj.local_date(bj.now() - interval '60 seconds', p_lang)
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

-- A purchase event can arrive before the app's first request created the profile row: create it
-- while the auth user exists; a deleted account is still skipped.
create or replace function bj.set_entitlement(
  p_uid uuid, p_product text, p_active boolean, p_expires timestamptz, p_event_at timestamptz
) returns text
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles where id = p_uid) then
    if not exists (select 1 from auth.users where id = p_uid) then
      return 'skipped';
    end if;
    perform bj.ensure_profile_row(p_uid);
  end if;
  insert into public.entitlements as e (user_id, product_id, active, source, expires_at, updated_at,
                                        event_at)
  values (p_uid, p_product, p_active, 'revenuecat', p_expires, bj.now(), p_event_at)
  on conflict (user_id, product_id) do update
    set active = excluded.active, source = excluded.source, expires_at = excluded.expires_at,
        updated_at = excluded.updated_at, event_at = excluded.event_at
    where e.event_at is null or e.event_at <= excluded.event_at;
  return case when found then 'applied' else 'stale' end;
end
$$;

-- Wrong room passwords are also capped per room across all players (many accounts guessing).
update public.app_config set value = value || '{"roomPasswordFailures": 30}' where key = 'limits';

create or replace function bj.rate_limit_check(
  p_uid uuid, p_action text, p_scope text, p_max integer, p_window interval
) returns void
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.rate_limit_events
       where user_id = p_uid and action = p_action and scope = p_scope
         and created_at > bj.now() - p_window) >= p_max then
    perform bj.raise('rate_limited', pg_catalog.jsonb_build_object('action', p_action));
  end if;
  if p_action = 'join_password_failure'
     and (select count(*) from public.rate_limit_events
           where action = p_action and scope = p_scope and created_at > bj.now() - p_window)
         >= bj.config_int('limits', 'roomPasswordFailures', 30) then
    perform bj.raise('rate_limited', pg_catalog.jsonb_build_object('action', p_action));
  end if;
end
$$;

create or replace function bj.hash_password(p jsonb) returns text
language plpgsql volatile
set search_path = ''
as $$
declare
  v text;
begin
  if p -> 'password' is null or pg_catalog.jsonb_typeof(p -> 'password') = 'null' then
    return null;
  end if;
  if pg_catalog.jsonb_typeof(p -> 'password') <> 'string' then
    perform bj.invalid_setting('password');
  end if;
  v := p ->> 'password';
  if pg_catalog.char_length(v) not between 4 and 12 then
    perform bj.invalid_setting('password');
  end if;
  return extensions.crypt(v, extensions.gen_salt('bf', 10));
end
$$;

create or replace function bj.protocol_version() returns integer
language sql immutable
set search_path = ''
as $$
  select 19
$$;

call bj.lockdown();
