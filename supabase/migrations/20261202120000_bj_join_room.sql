-- BJ-151 · join_room: code lookup, password (5 failures / 10 min), capacity, "#2" nickname
-- suffix, ban/kick/block checks, rejoin. Also the committed-error pattern used when a failed
-- call must still leave a trace (rate-limit bookkeeping).

-- Returns an API error **without rolling back** the call's transaction. A raised exception would
-- also undo the rate-limit rows we just wrote (failed joins, wrong passwords), so these RPCs
-- instead set PostgREST's `response.status` and return PostgREST's error body: supabase-js then
-- reports `error.message = <code>` exactly as for a raised error, and the transaction commits.
create or replace function bj.committed_error(p_code text, p_detail text default null) returns jsonb
language sql
set search_path = ''
as $$
  select pg_catalog.set_config('response.status', '400', true);
  select pg_catalog.jsonb_build_object('code', 'P0001', 'message', p_code,
    'details', nullif(p_detail, ''), 'hint', null)
$$;

-- One player's PlayerView.
create or replace function bj.player_view(p_room_id uuid, p_uid uuid) returns jsonb
language sql stable
set search_path = ''
as $$
  select e from pg_catalog.jsonb_array_elements(bj.player_views(p_room_id)) e
   where e ->> 'userId' = p_uid::text
$$;

-- The room nickname: the profile nickname, or "<nickname>#2", "#3", … when a present player
-- already uses it (case-insensitive, FR-002).
create or replace function bj.room_nickname(p_room_id uuid, p_uid uuid, p_base text) returns text
language plpgsql stable
set search_path = ''
as $$
declare
  v_taken text[];
  n integer := 2;
begin
  select coalesce(array_agg(pg_catalog.lower(nickname collate "und-x-icu")), '{}') into v_taken
    from public.room_players
   where room_id = p_room_id and left_at is null and user_id <> p_uid;
  if not pg_catalog.lower(p_base collate "und-x-icu") = any (v_taken) then
    return p_base;
  end if;
  while pg_catalog.lower((p_base || '#' || n) collate "und-x-icu") = any (v_taken) loop
    n := n + 1;
  end loop;
  return p_base || '#' || n;
end
$$;

-- The checks and the seat. Raises the API error codes; join_room turns them into committed errors.
create or replace function bj.join_room_inner(p_uid uuid, p jsonb) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_profile public.profiles := bj.ensure_profile_row(p_uid);
  v_code text := pg_catalog.upper(pg_catalog.btrim(bj.p_text(p, 'code')));
  v_password text := bj.p_text(p, 'password');
  v_room public.rooms;
  v_seat public.room_players;
  v_present integer;
begin
  perform bj.check_not_banned(p_uid);
  select * into v_room from public.rooms where code = v_code and state <> 'CLOSED' for update;
  if not found then
    if exists (select 1 from public.rooms where code = v_code) then
      perform bj.raise('room_closed');
    end if;
    perform bj.raise('room_not_found');
  end if;

  select * into v_seat from public.room_players where room_id = v_room.id and user_id = p_uid;
  if found and v_seat.left_at is null then
    -- Already seated (reconnect, a second device, a retried request): same seat, score, answers.
    update public.room_players set last_seen_at = bj.now(), is_connected = true
     where room_id = v_room.id and user_id = p_uid;
    return bj.room_snapshot(v_room.id, p_uid);
  end if;
  if v_seat.kicked_until > bj.now() then
    perform bj.raise('kicked', pg_catalog.jsonb_build_object('until', bj.iso(v_seat.kicked_until)));
  end if;
  if exists (select 1 from public.blocks
              where user_id = v_room.host_id and blocked_user_id = p_uid and kind = 'block') then
    perform bj.raise('blocked');
  end if;
  if v_room.password_hash is not null then
    perform bj.rate_limit_check(p_uid, 'join_password_failure', v_room.id::text,
      bj.config_int('limits', 'passwordFailures', 5),
      pg_catalog.make_interval(secs => bj.config_int('limits', 'passwordFailureWindowSeconds', 600)));
    if v_password is null then
      perform bj.raise('password_required');
    end if;
    if extensions.crypt(v_password, v_room.password_hash) <> v_room.password_hash then
      perform bj.raise('wrong_password', pg_catalog.jsonb_build_object('roomId', v_room.id));
    end if;
  end if;
  select count(*) into v_present from public.room_players where room_id = v_room.id and left_at is null;
  if v_present >= v_room.max_players then
    perform bj.raise('room_full', pg_catalog.jsonb_build_object('maxPlayers', v_room.max_players));
  end if;

  insert into public.room_players as rp (room_id, user_id, nickname, avatar, joined_at, last_seen_at,
                                         waiting)
  values (v_room.id, p_uid, bj.room_nickname(v_room.id, p_uid, v_profile.nickname), v_profile.avatar,
          bj.now(), bj.now(), v_room.state <> 'LOBBY')
  on conflict (room_id, user_id) do update
    set nickname = excluded.nickname, avatar = excluded.avatar, joined_at = excluded.joined_at,
        last_seen_at = excluded.last_seen_at, is_connected = true, left_at = null,
        left_reason = null, kicked_until = null, waiting = excluded.waiting;
  -- A player who left keeps their score when they come back to the same game.

  perform bj.publish_version(v_room.id);
  perform bj.broadcast(v_room.id, 'player_joined', bj.player_view(v_room.id, p_uid));
  return bj.room_snapshot(v_room.id, p_uid);
end
$$;

-- Bumps state_version without a state_changed broadcast (the caller sends a smaller event).
create or replace function bj.publish_version(p_room_id uuid) returns void
language sql
set search_path = ''
as $$
  update public.rooms set state_version = state_version + 1, last_activity_at = bj.now()
   where id = p_room_id
$$;

-------------------------------------------------------------------------------------------------
-- RPC: join_room({ code, password? }) → RoomSnapshot
-------------------------------------------------------------------------------------------------
create or replace function public.join_room(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_message text;
  v_detail text;
begin
  perform bj.check_payload(p, array['code', 'password'], array['code']);
  perform bj.p_text(p, 'code');
  perform bj.p_text(p, 'password');
  -- 30 join attempts per hour per user (OQ-10), counted whether or not they succeed.
  perform bj.rate_limit_check(v_uid, 'join_room', '', bj.config_int('limits', 'joinPerHour', 30),
                              interval '1 hour');
  perform bj.rate_limit_record(v_uid, 'join_room');
  begin
    return bj.join_room_inner(v_uid, p);
  exception when sqlstate 'P0001' then
    get stacked diagnostics v_message = message_text, v_detail = pg_exception_detail;
    if v_message = 'wrong_password' then
      perform bj.rate_limit_record(v_uid, 'join_password_failure',
                                   (v_detail::jsonb ->> 'roomId'));
      v_detail := null;
    end if;
    return bj.committed_error(v_message, v_detail);
  end;
end
$$;

call bj.lockdown();
