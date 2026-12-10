-- BJ-390 · STOPP checks the real filled count (audit SEC-3).
-- Before, press_stop trusted the filledCount the client claimed and only recorded afterwards
-- (OQ-42) whether the stopper's answers matched. Now STOPP carries the stopper's answers: the call
-- stores them through submit_answers (same idempotency key semantics) and counts the filled fields
-- on the server. A call without answers is `stop_not_allowed`. `filledCount` is still accepted from
-- older clients but ignored.

create or replace function public.press_stop(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_room public.rooms;
  v_round public.rounds;
  v_filled integer;
  v_total integer;
begin
  perform bj.check_payload(p, array['roomId', 'roundId', 'answers', 'idempotencyKey', 'filledCount'],
                           array['roomId', 'roundId']);
  perform bj.require_member(bj.p_uuid(p, 'roomId'), v_uid);
  v_room := bj.lock_room(bj.p_uuid(p, 'roomId'));
  -- A deadline that has already passed wins over the press (the timeout has no stopper).
  perform bj.advance(v_room.id, false);
  select * into v_room from public.rooms where id = v_room.id;
  select * into v_round from public.rounds
   where room_id = v_room.id and number = v_room.current_round and id = bj.p_uuid(p, 'roundId');

  if v_round.id is null then
    perform bj.raise('wrong_state');
  end if;
  -- Someone else's STOPP (or the timeout) got there first: an idempotent no-op. The client sends
  -- its answers with submit_answers right after, inside the grace.
  if v_room.state = 'COLLECTING' then
    return bj.room_snapshot(v_room.id, v_uid);
  end if;
  if v_room.state <> 'ANSWERING' or not v_uid = any (v_round.participants) then
    perform bj.raise('wrong_state');
  end if;
  if p -> 'answers' is null or p -> 'idempotencyKey' is null then
    perform bj.raise('stop_not_allowed');
  end if;

  perform public.submit_answers(pg_catalog.jsonb_build_object(
    'roomId', p -> 'roomId', 'roundId', p -> 'roundId',
    'answers', p -> 'answers', 'idempotencyKey', p -> 'idempotencyKey'));
  select filled_count into v_filled from public.round_submissions
   where round_id = v_round.id and user_id = v_uid;
  v_total := pg_catalog.jsonb_array_length(v_round.categories);
  if not bj.can_press_stop(v_room.settings ->> 'stopRule', coalesce(v_filled, 0), v_total) then
    perform bj.raise('stop_not_allowed');
  end if;

  update public.rounds set stop_filled_count = v_filled, stop_claim_ok = true
   where id = v_round.id
  returning * into v_round;
  perform bj.enter_collecting(v_room, v_round, v_uid);
  return bj.room_snapshot(v_room.id, v_uid);
end
$$;

call bj.lockdown();

-- PROTOCOL_VERSION of packages/protocol (18: STOPP carries the answers). Bump together.
create or replace function bj.protocol_version() returns integer
language sql immutable
set search_path = ''
as $$
  select 18
$$;

call bj.lockdown();
