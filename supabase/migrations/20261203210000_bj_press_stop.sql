-- BJ-171 · press_stop: a player ends ANSWERING for everyone when the room's STOPP rule allows it
-- (PRD §6.3, FR-034). The round deadline becomes now, answers in flight get the 3 s grace.

-- The filledCount the stopper claimed; submit_answers (BJ-172) compares it with the stopper's
-- real answers (OQ-42).
alter table public.rounds
  add column stop_filled_count integer check (stop_filled_count between 0 and 15);

-------------------------------------------------------------------------------------------------
-- RPC: press_stop({ roomId, roundId, filledCount }) → RoomSnapshot
-------------------------------------------------------------------------------------------------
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
  perform bj.check_payload(p, array['roomId', 'roundId', 'filledCount'],
                           array['roomId', 'roundId', 'filledCount']);
  v_filled := bj.p_int(p, 'filledCount');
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
  v_total := pg_catalog.jsonb_array_length(v_round.categories);
  if v_filled not between 0 and v_total then
    perform bj.raise('invalid_payload', pg_catalog.jsonb_build_object('field', 'filledCount'));
  end if;
  -- Someone else's STOPP (or the timeout) got there first: an idempotent no-op.
  if v_room.state = 'COLLECTING' then
    return bj.room_snapshot(v_room.id, v_uid);
  end if;
  if v_room.state <> 'ANSWERING' or not v_uid = any (v_round.participants) then
    perform bj.raise('wrong_state');
  end if;
  if not bj.can_press_stop(v_room.settings ->> 'stopRule', v_filled, v_total) then
    perform bj.raise('stop_not_allowed');
  end if;

  update public.rounds set stop_filled_count = v_filled where id = v_round.id
  returning * into v_round;
  perform bj.enter_collecting(v_room, v_round, v_uid);
  return bj.room_snapshot(v_room.id, v_uid);
end
$$;

call bj.lockdown();
