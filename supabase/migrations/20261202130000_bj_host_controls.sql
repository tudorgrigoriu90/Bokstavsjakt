-- BJ-152 · Host controls: update_room_settings (lobby only), kick_player (+10 min ban),
-- transfer_host, close_room. Every change bumps stateVersion and broadcasts state_changed.

-- Locks the room and checks that p_uid is a present member and the host.
create or replace function bj.lock_room_as_host(p_room_id uuid, p_uid uuid) returns public.rooms
language plpgsql
set search_path = ''
as $$
declare
  v public.rooms;
begin
  perform bj.require_member(p_room_id, p_uid);
  v := bj.lock_room(p_room_id);
  if v.host_id <> p_uid then
    perform bj.raise('not_host');
  end if;
  return v;
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: update_room_settings({ roomId, settings, password?, expectedVersion? }) → RoomSnapshot
-- `settings` is merged into the current settings (send only what changed); `password: null`
-- removes the password, an absent key keeps it.
-------------------------------------------------------------------------------------------------
create or replace function public.update_room_settings(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_room public.rooms;
  v_settings jsonb;
  v_present integer;
begin
  perform bj.check_payload(p, array['roomId', 'settings', 'password', 'expectedVersion'],
                           array['roomId', 'settings']);
  v_room := bj.lock_room_as_host(bj.p_uuid(p, 'roomId'), v_uid);
  if bj.is_stale(p, v_room) then
    return bj.room_snapshot(v_room.id, v_uid);
  end if;
  if v_room.state <> 'LOBBY' then
    perform bj.raise('wrong_state');
  end if;
  if pg_catalog.jsonb_typeof(p -> 'settings') <> 'object' then
    perform bj.invalid_setting('settings');
  end if;
  v_settings := bj.validate_settings(v_room.settings || (p -> 'settings'), v_uid);
  select count(*) into v_present from public.room_players where room_id = v_room.id and left_at is null;
  if (v_settings ->> 'maxPlayers')::integer < v_present then
    -- Nobody is pushed out of a lobby by a smaller limit.
    perform bj.invalid_setting('maxPlayers');
  end if;
  update public.rooms
     set settings = v_settings,
         max_players = (v_settings ->> 'maxPlayers')::integer,
         password_hash = case when p ? 'password' then bj.hash_password(p) else password_hash end
   where id = v_room.id;
  perform bj.publish_state(v_room.id);
  return bj.room_snapshot(v_room.id, v_uid);
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: kick_player({ roomId, userId, ban, expectedVersion? }) → RoomSnapshot
-------------------------------------------------------------------------------------------------
create or replace function public.kick_player(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_room public.rooms;
  v_target uuid;
  v_ban boolean;
begin
  perform bj.check_payload(p, array['roomId', 'userId', 'ban', 'expectedVersion'],
                           array['roomId', 'userId', 'ban']);
  v_target := bj.p_uuid(p, 'userId');
  v_ban := bj.p_bool(p, 'ban');
  v_room := bj.lock_room_as_host(bj.p_uuid(p, 'roomId'), v_uid);
  if bj.is_stale(p, v_room) then
    return bj.room_snapshot(v_room.id, v_uid);
  end if;
  if v_target = v_uid then
    perform bj.raise('cannot_kick_self');
  end if;
  perform bj.require_member(v_room.id, v_target);
  update public.room_players
     set left_at = bj.now(), left_reason = 'kicked', is_connected = false,
         kicked_until = case when v_ban then bj.now() + interval '10 minutes' end
   where room_id = v_room.id and user_id = v_target;
  perform bj.publish_state(v_room.id);
  perform bj.broadcast(v_room.id, 'player_left',
    pg_catalog.jsonb_build_object('userId', v_target, 'reason', 'kicked'));
  return bj.room_snapshot(v_room.id, v_uid);
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: transfer_host({ roomId, userId, expectedVersion? }) → RoomSnapshot
-------------------------------------------------------------------------------------------------
create or replace function public.transfer_host(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_room public.rooms;
  v_target uuid;
begin
  perform bj.check_payload(p, array['roomId', 'userId', 'expectedVersion'], array['roomId', 'userId']);
  v_target := bj.p_uuid(p, 'userId');
  v_room := bj.lock_room_as_host(bj.p_uuid(p, 'roomId'), v_uid);
  if bj.is_stale(p, v_room) or v_target = v_uid then
    return bj.room_snapshot(v_room.id, v_uid);
  end if;
  perform bj.require_member(v_room.id, v_target);
  update public.rooms set host_id = v_target where id = v_room.id;
  perform bj.publish_state(v_room.id);
  return bj.room_snapshot(v_room.id, v_uid);
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: close_room({ roomId }) → { ok: true }. Only from LOBBY or GAME_OVER (OQ-31).
-------------------------------------------------------------------------------------------------
create or replace function public.close_room(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_room public.rooms;
begin
  perform bj.check_payload(p, array['roomId'], array['roomId']);
  v_room := bj.lock_room_as_host(bj.p_uuid(p, 'roomId'), v_uid);
  if v_room.state = 'CLOSED' then
    return '{"ok": true}';
  end if;
  if v_room.state not in ('LOBBY', 'GAME_OVER') then
    perform bj.raise('wrong_state');
  end if;
  perform bj.close_room(v_room.id);
  return '{"ok": true}';
end
$$;

-- Closes a room (host, sweep): CLOSED, no deadline, one state_changed.
create or replace function bj.close_room(p_room_id uuid) returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.rooms set state = 'CLOSED', closed_at = bj.now(), deadline_at = null
   where id = p_room_id;
  perform bj.publish_state(p_room_id);
end
$$;

call bj.lockdown();
