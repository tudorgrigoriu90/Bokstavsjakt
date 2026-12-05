-- BJ-337 · room_status({ codes }) for "Senaste rum" (BJ-142, FR-012): checks up to 5 recent room
-- codes without joining. Per code: open (a room with that code that is not CLOSED) and
-- playerCount (seated players; 0 when not open). Nothing else about the room is revealed: a
-- code alone already lets anyone join, so open/count is no more than join_room would show.
-- 20 calls per hour per user (limits.roomStatusPerHour), so it cannot be used to sweep codes
-- (≤ 100 codes / h out of 31⁶ ≈ 887 M). Protocol 3: also bj.protocol_version(), used by the
-- room snapshot (shared BJ-130 function, redefined).

update public.app_config set value = value || '{"roomStatusPerHour": 20}'
 where key = 'limits' and not value ? 'roomStatusPerHour';

create or replace function public.room_status(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_codes text[];
begin
  perform bj.check_payload(p, array['codes'], array['codes']);
  v_codes := array(select pg_catalog.upper(pg_catalog.btrim(c))
                     from pg_catalog.unnest(bj.p_text_array(p, 'codes')) with ordinality x (c, o)
                    order by o);
  if pg_catalog.cardinality(v_codes) not between 1 and 5 or exists (
       select 1 from pg_catalog.unnest(v_codes) c
        where c !~ '^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{6}$') then
    perform bj.raise('invalid_payload', '{"field": "codes"}');
  end if;
  perform bj.rate_limit_check(v_uid, 'room_status', '',
                              bj.config_int('limits', 'roomStatusPerHour', 20), interval '1 hour');
  perform bj.rate_limit_record(v_uid, 'room_status');

  return pg_catalog.jsonb_build_object('rooms', (
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'code', c,
             'open', r.id is not null,
             'playerCount', coalesce((select pg_catalog.count(*)::integer from public.room_players rp
                                       where rp.room_id = r.id and rp.left_at is null), 0))
             order by o)
      from pg_catalog.unnest(v_codes) with ordinality x (c, o)
      left join lateral (select id from public.rooms
                          where code = c and state <> 'CLOSED' limit 1) r on true));
end
$$;

-- PROTOCOL_VERSION of packages/protocol (3: room_status). Bump together with the package.
create or replace function bj.protocol_version() returns integer
language sql immutable
set search_path = ''
as $$
  select 3
$$;

-- Unchanged from 20261202100000_bj_create_room.sql except that the version comes from
-- bj.protocol_version(), so later protocol bumps redefine only that one-liner.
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
        'hostIsPro', bj.has_pro(r.host_id)),
      'players', bj.player_views(r.id),
      'round', bj.round_view(r.id),
      'results', case when r.state in ('ROUND_RESULTS', 'GAME_OVER') then bj.round_results(r.id) end)
    from public.rooms r where r.id = p_room_id
$$;

call bj.lockdown();
