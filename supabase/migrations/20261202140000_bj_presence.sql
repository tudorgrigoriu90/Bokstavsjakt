-- BJ-153 · Connection heartbeat, host migration after 30 s, reconnect window of 5 min, leave_room.
-- No always-on process: bj.check_presence runs inside heartbeat, advance_room and the minute
-- sweep (BJ-319).

-- The longest-present connected player other than p_except, or null.
create or replace function bj.next_host(p_room_id uuid, p_except uuid) returns uuid
language sql stable
set search_path = ''
as $$
  select user_id from public.room_players
   where room_id = p_room_id and left_at is null and user_id <> p_except
     and last_seen_at >= bj.now() - pg_catalog.make_interval(
           secs => bj.config_int('room_timing', 'hostTimeoutSeconds', 30))
   order by joined_at, user_id
   limit 1
$$;

-- Applies the presence rules to one room and returns true when it changed something:
-- players unseen for > 5 min are marked left (`player_left` reason timeout); a host unseen for
-- > 30 s hands the crown to the longest-present connected player (`state_changed`); a room whose
-- players are all gone closes. Cheap when nothing is due (no lock taken).
create or replace function bj.check_presence(p_room_id uuid) returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_room public.rooms;
  v_host_timeout interval := pg_catalog.make_interval(
    secs => bj.config_int('room_timing', 'hostTimeoutSeconds', 30));
  v_reconnect interval := pg_catalog.make_interval(
    secs => bj.config_int('room_timing', 'reconnectSeconds', 300));
  v_gone uuid;
  v_new_host uuid;
  v_changed boolean := false;
begin
  if not exists (
    select 1 from public.rooms r
     where r.id = p_room_id and r.state <> 'CLOSED' and (
       exists (select 1 from public.room_players rp
                where rp.room_id = r.id and rp.left_at is null
                  and (rp.last_seen_at < bj.now() - v_reconnect
                       or (rp.user_id = r.host_id and rp.last_seen_at < bj.now() - v_host_timeout)))
       or not exists (select 1 from public.room_players rp
                       where rp.room_id = r.id and rp.left_at is null and rp.user_id = r.host_id)
       or not exists (select 1 from public.room_players rp where rp.room_id = r.id and rp.left_at is null)
     )
  ) then
    return false;
  end if;

  v_room := bj.lock_room(p_room_id);
  for v_gone in
    update public.room_players set left_at = bj.now(), left_reason = 'timeout', is_connected = false
     where room_id = p_room_id and left_at is null and last_seen_at < bj.now() - v_reconnect
    returning user_id
  loop
    perform bj.publish_version(p_room_id);
    perform bj.broadcast(p_room_id, 'player_left',
      pg_catalog.jsonb_build_object('userId', v_gone, 'reason', 'timeout'));
    v_changed := true;
  end loop;

  if not exists (select 1 from public.room_players where room_id = p_room_id and left_at is null) then
    perform bj.close_room(p_room_id);
    return true;
  end if;

  if not exists (select 1 from public.room_players
                  where room_id = p_room_id and user_id = v_room.host_id and left_at is null
                    and last_seen_at >= bj.now() - v_host_timeout) then
    v_new_host := bj.next_host(p_room_id, v_room.host_id);
    if v_new_host is not null then
      update public.rooms set host_id = v_new_host where id = p_room_id;
      perform bj.publish_state(p_room_id);
      v_changed := true;
    end if;
  end if;
  return v_changed;
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: heartbeat({ roomId }) → { stateVersion, serverNow }. Every 10 s while in a room; sends no
-- realtime message itself (NFR-SCALE-1).
-------------------------------------------------------------------------------------------------
create or replace function public.heartbeat(p jsonb) returns jsonb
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
  update public.room_players set last_seen_at = bj.now(), is_connected = true
   where room_id = v_room_id and user_id = v_uid;
  perform bj.check_presence(v_room_id);
  return (select pg_catalog.jsonb_build_object('stateVersion', state_version,
                                               'serverNow', bj.iso(bj.now()))
            from public.rooms where id = v_room_id);
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: leave_room({ roomId }) → { ok: true }. Idempotent; a leaving host hands over the crown at
-- once; the last player out closes the room.
-------------------------------------------------------------------------------------------------
create or replace function public.leave_room(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_room public.rooms;
  v_next uuid;
begin
  perform bj.check_payload(p, array['roomId'], array['roomId']);
  if not exists (select 1 from public.room_players
                  where room_id = bj.p_uuid(p, 'roomId') and user_id = v_uid and left_at is null) then
    return '{"ok": true}';
  end if;
  v_room := bj.lock_room(bj.p_uuid(p, 'roomId'));
  update public.room_players set left_at = bj.now(), left_reason = 'left', is_connected = false
   where room_id = v_room.id and user_id = v_uid;
  if not exists (select 1 from public.room_players where room_id = v_room.id and left_at is null) then
    if v_room.state <> 'CLOSED' then
      perform bj.close_room(v_room.id);
    end if;
    return '{"ok": true}';
  end if;
  if v_room.host_id = v_uid then
    -- Prefer a connected player; otherwise anyone still seated.
    v_next := coalesce(bj.next_host(v_room.id, v_uid),
                       (select user_id from public.room_players
                         where room_id = v_room.id and left_at is null
                         order by joined_at, user_id limit 1));
    update public.rooms set host_id = v_next where id = v_room.id;
    perform bj.publish_state(v_room.id);
  else
    perform bj.publish_version(v_room.id);
  end if;
  perform bj.broadcast(v_room.id, 'player_left',
    pg_catalog.jsonb_build_object('userId', v_uid, 'reason', 'left'));
  return '{"ok": true}';
end
$$;

call bj.lockdown();
