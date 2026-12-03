-- BJ-192 · rematch: "Spela igen" (PRD §6.8). GAME_OVER → LOBBY in the same room with the same
-- players and settings; scores, rounds and the used-letter list start over.

-------------------------------------------------------------------------------------------------
-- RPC: rematch({ roomId }) → RoomSnapshot
-------------------------------------------------------------------------------------------------
create or replace function public.rematch(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_room public.rooms;
  v_result jsonb;
begin
  perform bj.check_payload(p, array['roomId'], array['roomId']);
  perform bj.require_member(bj.p_uuid(p, 'roomId'), v_uid);
  v_room := bj.lock_room(bj.p_uuid(p, 'roomId'));
  v_result := bj.next_state(v_room.state, 'rematch', bj.room_ctx(v_room, v_room.host_id = v_uid));
  if not (v_result ->> 'ok')::boolean then
    perform bj.raise(v_result ->> 'error');
  end if;
  -- The finished game's answers go with its rounds (data minimisation); stats were counted.
  delete from public.rounds where room_id = v_room.id;
  update public.room_players set score_total = 0, waiting = false
   where room_id = v_room.id and left_at is null;
  update public.rooms
     set state = 'LOBBY', current_round = 0, used_letters = '{}', deadline_at = null,
         game_ended_at = null
   where id = v_room.id;
  perform bj.publish_state(v_room.id);
  return bj.room_snapshot(v_room.id, v_uid);
end
$$;

call bj.lockdown();
