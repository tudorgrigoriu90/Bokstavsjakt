-- BJ-383 (audit REV-8) · The room snapshot says whether a room is public (protocol 16), so the
-- lobby can show it and the host is not offered settings the server refuses there (password,
-- free chat).

create or replace function bj.room_public_snapshot(p_room_id uuid) returns jsonb
language sql stable
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
      'protocolVersion', bj.protocol_version(),
      'serverNow', bj.iso(bj.now()),
      'room', pg_catalog.jsonb_build_object(
        'id', r.id,
        'code', r.code,
        'hostId', r.host_id,
        'state', r.state,
        'stateVersion', r.state_version,
        'settings', r.settings,
        'hasPassword', r.password_hash is not null,
        'currentRound', r.current_round,
        'totalRounds', (r.settings ->> 'rounds')::integer,
        'deadlineAt', bj.iso(r.deadline_at),
        'hostIsPro', bj.has_pro(r.host_id),
        'isPublic', r.is_public),
      'players', bj.player_views(r.id),
      'round', bj.round_view(r.id),
      'results', case when r.state in ('ROUND_RESULTS', 'GAME_OVER') then bj.round_results(r.id) end)
    from public.rooms r where r.id = p_room_id
$$;

-- PROTOCOL_VERSION of packages/protocol (16: RoomInfo.isPublic). Bump together.
create or replace function bj.protocol_version() returns integer
language sql immutable
set search_path = ''
as $$
  select 16
$$;

call bj.lockdown();
