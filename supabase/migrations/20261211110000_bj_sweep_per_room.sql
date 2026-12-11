-- BJ-409 · The minute sweep commits per room. bj.sweep_rooms() ran every open room in one
-- transaction, so one slow room held the locks of all the others until the end, and a sweep
-- blocked behind a player's RPC. Now:
-- * bj.sweep_room(id) handles one room and skips it when another transaction holds it
--   (FOR UPDATE SKIP LOCKED): that transaction is already moving the room, the next sweep
--   catches up.
-- * bj.sweep_rooms_job() is a procedure that commits after every room; pg_cron calls it.
--   Postgres forbids a SET clause on a procedure that commits, so it pins no search_path and uses
--   only schema-qualified names (exception listed in tests/security.test.ts).
-- * bj.sweep_rooms() stays (one transaction, same per-room logic) for tests and manual runs.

create or replace function bj.sweep_room(p_id uuid) returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_room public.rooms;
  v_before integer;
  v_result jsonb;
begin
  select * into v_room from public.rooms where id = p_id and state <> 'CLOSED'
     for update skip locked;
  if not found then
    return false;
  end if;
  v_before := v_room.state_version;
  begin
    perform bj.check_presence(p_id);
    select * into v_room from public.rooms where id = p_id;
    if v_room.state in ('LOBBY', 'GAME_OVER') then
      v_result := bj.next_state(v_room.state, 'close', bj.room_ctx(v_room, false));
      if (v_result ->> 'ok')::boolean then
        perform bj.close_room(p_id);
      end if;
    elsif v_room.state <> 'CLOSED' then
      perform bj.advance(p_id, false);
    end if;
  exception when others then
    raise warning 'bj.sweep_rooms: room % failed: % (%)', p_id, sqlerrm, sqlstate;
    return false;
  end;
  return (select state_version from public.rooms where id = p_id) <> v_before;
end
$$;

create or replace function bj.sweep_rooms() returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
  n integer := 0;
begin
  for v_id in select id from public.rooms where state <> 'CLOSED' order by id loop
    if bj.sweep_room(v_id) then
      n := n + 1;
    end if;
  end loop;
  return n;
end
$$;

create or replace procedure bj.sweep_rooms_job()
language plpgsql
as $$
declare
  v_id uuid;
begin
  for v_id in select r.id from public.rooms r where r.state <> 'CLOSED' order by r.id loop
    perform bj.sweep_room(v_id);
    commit;
  end loop;
end
$$;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('bj-sweep-rooms', '* * * * *', 'call bj.sweep_rooms_job()');
  end if;
end
$$;

call bj.lockdown();
