-- BJ-155 · get_room_snapshot, versioned broadcasts on the private channel room:<id>, the realtime
-- authorisation policy, and the shared helpers every room RPC uses (lock, membership,
-- expectedVersion).

-- Only members of a room may receive its broadcasts (docs/API.md §4). Supabase checks this policy
-- when a client joins the private channel `room:<roomId>`.
create or replace function bj.can_access_topic(p_topic text) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(
    p_topic ~ '^room:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and bj.is_room_member(pg_catalog.substr(p_topic, 6)::uuid),
    false)
$$;

grant execute on function bj.can_access_topic(text) to authenticated;

drop policy if exists bj_room_members_receive on realtime.messages;
create policy bj_room_members_receive on realtime.messages for select to authenticated
  using (bj.can_access_topic((select realtime.topic())));

-- Sends { type, roomId, stateVersion, payload } to room:<id> (private channel). The version is
-- the room's current one, so call it after bumping the version for a state change.
create or replace function bj.broadcast(p_room_id uuid, p_type text, p_payload jsonb) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_version integer;
begin
  select state_version into v_version from public.rooms where id = p_room_id;
  perform realtime.send(
    pg_catalog.jsonb_build_object('type', p_type, 'roomId', p_room_id, 'stateVersion', v_version,
                                  'payload', p_payload),
    p_type, 'room:' || p_room_id::text, true);
end
$$;

-- Bumps the version (every state change, NFR-REL-3) and broadcasts `state_changed` with the
-- snapshot minus `me`.
create or replace function bj.publish_state(p_room_id uuid) returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.rooms set state_version = state_version + 1, last_activity_at = bj.now()
   where id = p_room_id;
  perform bj.broadcast(p_room_id, 'state_changed', bj.room_public_snapshot(p_room_id));
end
$$;

-- The room row locked for update (serialises concurrent mutations of one room), or
-- `room_not_found`.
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
  return v;
end
$$;

-- `not_member` unless p_uid is a present member (unknown rooms also answer `not_member`, so the
-- RPCs do not reveal which room ids exist).
create or replace function bj.require_member(p_room_id uuid, p_uid uuid) returns public.room_players
language plpgsql
set search_path = ''
as $$
declare
  v public.room_players;
begin
  select * into v from public.room_players
   where room_id = p_room_id and user_id = p_uid and left_at is null;
  if not found then
    perform bj.raise('not_member');
  end if;
  return v;
end
$$;

-- True when the payload carries an `expectedVersion` that differs from the room's version: the
-- RPC then returns the current snapshot without mutating (NFR-REL-3).
create or replace function bj.is_stale(p jsonb, p_room public.rooms) returns boolean
language sql immutable
set search_path = ''
as $$
  select coalesce(bj.p_int(p, 'expectedVersion') <> p_room.state_version, false)
$$;

-------------------------------------------------------------------------------------------------
-- RPC: get_room_snapshot({ roomId }) → RoomSnapshot
-------------------------------------------------------------------------------------------------
create or replace function public.get_room_snapshot(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_room_id uuid;
begin
  perform bj.check_payload(p, array['roomId'], array['roomId']);
  v_room_id := bj.p_uuid(p, 'roomId');
  perform bj.require_member(v_room_id, v_uid);
  return bj.room_snapshot(v_room_id, v_uid);
end
$$;

call bj.lockdown();
