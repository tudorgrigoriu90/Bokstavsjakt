-- BJ-170 · start_game / advance_room: the room state machine (PRD §6.9) driven by deadlines and
-- "all done" conditions. Any member may call advance_room; the server decides. bj.next_state is
-- game-core's nextState in SQL (pinned by state-machine.json), bj.can_press_stop its canPressStop.

-- game-core nextState(state, event, ctx) → { ok, state, stateVersion, currentRound,
-- reviewCategoryIndex } or { ok: false, error: wrong_state | not_host | not_enough_players |
-- not_due }. `not_due` is internal: the request is legal but early; the snapshot is returned.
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
      return case when v_now >= v_deadline + interval '3 seconds'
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

create or replace function bj.state_ok(p_state text, p_version integer, p_round integer,
                                       p_review integer) returns jsonb
language sql immutable
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object('ok', true, 'state', p_state, 'stateVersion', p_version + 1,
    'currentRound', p_round, 'reviewCategoryIndex', p_review)
$$;

-- game-core canPressStop (PRD §6.3).
create or replace function bj.can_press_stop(p_rule text, p_filled integer, p_total integer)
returns boolean
language sql immutable
set search_path = ''
as $$
  select case p_rule
    when 'all_filled' then p_filled >= p_total
    when 'half_filled' then p_filled * 2 >= p_total
    else false
  end
$$;

-- Uniform draw (crypto random) from the pool letters not used yet in this game; when all are
-- used the pool starts over (PRD §6.1, game-core drawLetter). Returns { letter, used }.
create or replace function bj.draw_letter(p_pool text[], p_used text[]) returns jsonb
language plpgsql volatile
set search_path = ''
as $$
declare
  v_used text[] := array(select distinct u from pg_catalog.unnest(p_used) u where u = any (p_pool));
  v_available text[] := array(select distinct l from pg_catalog.unnest(p_pool) l
                               where not l = any (v_used) order by l);
  v_letter text;
begin
  if pg_catalog.cardinality(v_available) = 0 then
    v_used := '{}';
    v_available := array(select distinct l from pg_catalog.unnest(p_pool) l order by l);
  end if;
  v_letter := v_available[bj.random_int(pg_catalog.cardinality(v_available)) + 1];
  return pg_catalog.jsonb_build_object('letter', v_letter, 'used', pg_catalog.to_jsonb(v_used || v_letter));
end
$$;

-- Eligible reviewers of a round: its participants who are still in the room.
create or replace function bj.eligible_reviewers(p_round_id uuid) returns integer
language sql stable
set search_path = ''
as $$
  select count(*)::integer from public.rounds rd
    join public.room_players rp on rp.room_id = rd.room_id and rp.user_id = any (rd.participants)
   where rd.id = p_round_id and rp.left_at is null
$$;

create or replace function bj.review_done_count(p_round_id uuid, p_category integer) returns integer
language sql stable
set search_path = ''
as $$
  select count(*)::integer from public.review_done d
    join public.rounds rd on rd.id = d.round_id
    join public.room_players rp on rp.room_id = rd.room_id and rp.user_id = d.user_id
   where d.round_id = p_round_id and d.category_index = p_category
     and rp.left_at is null and d.user_id = any (rd.participants)
$$;

-- The transition context nextState needs, read from the room (and its current round).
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
    'categoryCount', pg_catalog.jsonb_array_length(coalesce(rd.categories, p_room.settings -> 'categories')),
    'allReviewersDone', coalesce(bj.review_done_count(rd.id, rd.review_category_index)
                                 >= bj.eligible_reviewers(rd.id), false))
  from (select 1) one
  left join public.rounds rd on rd.room_id = p_room.id and rd.number = p_room.current_round
$$;

-- LETTER_REVEAL of round p_number: draws the letter, snapshots the categories, seats waiting
-- players (late join), reveal deadline 3 s.
create or replace function bj.begin_round(p_room_id uuid, p_number integer) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_room public.rooms;
  v_draw jsonb;
begin
  select * into v_room from public.rooms where id = p_room_id;
  v_draw := bj.draw_letter(array(select pg_catalog.jsonb_array_elements_text(v_room.settings -> 'letters')),
                           v_room.used_letters);
  perform bj.seat_waiting_players(p_room_id);
  insert into public.rounds (room_id, number, letter, categories, participants, state, created_at)
  values (p_room_id, p_number, v_draw ->> 'letter', v_room.settings -> 'categories',
          array(select user_id from public.room_players where room_id = p_room_id and left_at is null),
          'LETTER_REVEAL', bj.now());
  update public.rooms
     set state = 'LETTER_REVEAL', current_round = p_number,
         used_letters = array(select pg_catalog.jsonb_array_elements_text(v_draw -> 'used')),
         deadline_at = bj.now() + pg_catalog.make_interval(
           secs => bj.config_int('room_timing', 'letterRevealSeconds', 3))
   where id = p_room_id;
end
$$;

-- Late joiners enter at the next LETTER_REVEAL (FR-026; BJ-154 adds the starting score).
create or replace function bj.seat_waiting_players(p_room_id uuid) returns void
language sql
set search_path = ''
as $$
  update public.room_players set waiting = false
   where room_id = p_room_id and waiting and left_at is null
$$;

-- Hooks the later stories fill in: closing a review category (BJ-182 validity) and finishing a
-- round (BJ-182 scoring).
create or replace function bj.close_category(p_round_id uuid, p_category integer) returns void
language sql
set search_path = ''
as $$
  select null::void
$$;

create or replace function bj.finish_round(p_round_id uuid) returns void
language sql
set search_path = ''
as $$
  update public.rounds set state = 'DONE', finished_at = bj.now(), review_category_index = null,
                           review_deadline_at = null
   where id = p_round_id
$$;

-- Review deadline for the category screen starting now (null = host advances).
create or replace function bj.review_deadline(p_room public.rooms) returns timestamptz
language sql stable
set search_path = ''
as $$
  select case when (p_room.settings ->> 'reviewTimer')::integer > 0
              then bj.now() + pg_catalog.make_interval(secs => (p_room.settings ->> 'reviewTimer')::integer)
         end
$$;

-- Applies one transition of the locked room if it is due. Returns the nextState result.
create or replace function bj.advance_once(p_room_id uuid, p_by_host boolean) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_room public.rooms;
  v_round public.rounds;
  v_event text;
  v_result jsonb;
begin
  select * into v_room from public.rooms where id = p_room_id;
  select * into v_round from public.rounds where room_id = p_room_id and number = v_room.current_round;
  v_event := case v_room.state
    when 'LETTER_REVEAL' then 'reveal_done'
    when 'ANSWERING' then 'timeout'
    when 'COLLECTING' then 'collect_done'
    when 'VALIDATING' then 'review_advance'
    when 'ROUND_RESULTS' then 'results_done'
    else 'none' end;
  v_result := bj.next_state(v_room.state, v_event, bj.room_ctx(v_room, p_by_host));
  if not (v_result ->> 'ok')::boolean then
    return v_result;
  end if;

  case v_event
    when 'reveal_done' then
      update public.rounds
         set state = 'ANSWERING', started_at = bj.now(),
             deadline_at = bj.now() + pg_catalog.make_interval(
               secs => bj.preset_seconds(v_room.settings ->> 'timePreset'))
       where id = v_round.id returning * into v_round;
      update public.rooms set state = 'ANSWERING', deadline_at = v_round.deadline_at where id = p_room_id;
    when 'timeout' then
      perform bj.enter_collecting(v_room, v_round, null);
      return v_result;
    when 'collect_done' then
      update public.rounds set state = 'VALIDATING', review_category_index = 0,
                               review_deadline_at = bj.review_deadline(v_room)
       where id = v_round.id returning * into v_round;
      update public.rooms set state = 'VALIDATING', deadline_at = v_round.review_deadline_at
       where id = p_room_id;
    when 'review_advance' then
      perform bj.close_category(v_round.id, v_round.review_category_index);
      if v_result ->> 'state' = 'VALIDATING' then
        update public.rounds set review_category_index = (v_result ->> 'reviewCategoryIndex')::integer,
                                 review_deadline_at = bj.review_deadline(v_room)
         where id = v_round.id returning * into v_round;
        update public.rooms set deadline_at = v_round.review_deadline_at where id = p_room_id;
      else
        perform bj.finish_round(v_round.id);
        update public.rooms
           set state = 'ROUND_RESULTS', deadline_at = bj.now() + pg_catalog.make_interval(
                 secs => bj.config_int('room_timing', 'roundResultsSeconds', 15))
         where id = p_room_id;
        perform bj.bump_usage('rounds_completed');
      end if;
    when 'results_done' then
      if v_result ->> 'state' = 'LETTER_REVEAL' then
        perform bj.begin_round(p_room_id, (v_result ->> 'currentRound')::integer);
      else
        update public.rooms set state = 'GAME_OVER', deadline_at = null, game_ended_at = bj.now()
         where id = p_room_id;
      end if;
  end case;
  perform bj.publish_state(p_room_id);
  return v_result;
end
$$;

-- ANSWERING → COLLECTING (timeout or STOPP): the round deadline is fixed, answers in flight have
-- until deadline + 3 s; `stop_pressed` tells everyone (userId null on timeout).
create or replace function bj.enter_collecting(p_room public.rooms, p_round public.rounds,
                                               p_stopped_by uuid) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_deadline timestamptz := case when p_stopped_by is null then p_round.deadline_at else bj.now() end;
  v_grace timestamptz := v_deadline + pg_catalog.make_interval(
    secs => bj.config_int('room_timing', 'graceSeconds', 3));
begin
  update public.rounds set state = 'COLLECTING', deadline_at = v_deadline, stopped_by = p_stopped_by,
                           grace_until = v_grace
   where id = p_round.id;
  update public.rooms set state = 'COLLECTING', deadline_at = v_deadline where id = p_room.id;
  perform bj.publish_state(p_room.id);
  perform bj.broadcast(p_room.id, 'stop_pressed', pg_catalog.jsonb_build_object(
    'userId', p_stopped_by,
    'nickname', (select nickname from public.room_players
                  where room_id = p_room.id and user_id = p_stopped_by),
    'graceUntil', bj.iso(v_grace)));
end
$$;

-- Runs every due transition (a host request counts for the first step only, so one host tap
-- advances one review screen). Returns the number of transitions.
create or replace function bj.advance(p_room_id uuid, p_by_host boolean) returns integer
language plpgsql
set search_path = ''
as $$
declare
  n integer := 0;
begin
  while n < 50 and (bj.advance_once(p_room_id, p_by_host and n = 0) ->> 'ok')::boolean loop
    n := n + 1;
  end loop;
  return n;
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: start_game({ roomId, expectedVersion? }) → RoomSnapshot
-------------------------------------------------------------------------------------------------
create or replace function public.start_game(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_room public.rooms;
  v_result jsonb;
begin
  perform bj.check_payload(p, array['roomId', 'expectedVersion'], array['roomId']);
  perform bj.require_member(bj.p_uuid(p, 'roomId'), v_uid);
  v_room := bj.lock_room(bj.p_uuid(p, 'roomId'));
  if bj.is_stale(p, v_room) then
    return bj.room_snapshot(v_room.id, v_uid);
  end if;
  v_result := bj.next_state(v_room.state, 'start', bj.room_ctx(v_room, v_room.host_id = v_uid));
  if not (v_result ->> 'ok')::boolean then
    perform bj.raise(v_result ->> 'error');
  end if;
  -- A new game: everyone present plays from 0 with a fresh letter pool.
  delete from public.rounds where room_id = v_room.id;
  update public.room_players set score_total = 0, waiting = false
   where room_id = v_room.id and left_at is null;
  update public.rooms set used_letters = '{}', game_ended_at = null where id = v_room.id;
  perform bj.begin_round(v_room.id, 1);
  perform bj.bump_usage('games_started');
  perform bj.publish_state(v_room.id);
  return bj.room_snapshot(v_room.id, v_uid);
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: advance_room({ roomId, expectedVersion? }) → RoomSnapshot. Anyone in the room may call it
-- (e.g. when their local countdown ends); the server checks deadlines / all-done itself.
-------------------------------------------------------------------------------------------------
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
    perform bj.advance(v_room.id, v_room.host_id = v_uid);
  end if;
  return bj.room_snapshot(v_room.id, v_uid);
end
$$;

call bj.lockdown();
