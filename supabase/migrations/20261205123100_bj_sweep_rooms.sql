-- BJ-319 · The minute sweep (NFR-REL-4, PRD §6.9, FR-025): no room stays stuck when no client
-- calls advance_room. pg_cron runs bj.sweep_rooms() every minute.

-- For every open room: presence (timeouts, host migration, close when empty; BJ-153), then every
-- due transition (deadlines, game-core nextState), and LOBBY / GAME_OVER rooms idle for 30 min
-- are closed. Idempotent: a second run at the same time changes nothing. Returns the number of
-- rooms that changed (stateVersion moved). One failing room does not stop the sweep.
create or replace function bj.sweep_rooms() returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
  v_room public.rooms;
  v_before integer;
  v_result jsonb;
  n integer := 0;
begin
  for v_id in select id from public.rooms where state <> 'CLOSED' order by id loop
    begin
      select state_version into v_before from public.rooms where id = v_id;
      perform bj.check_presence(v_id);
      select * into v_room from public.rooms where id = v_id for update;
      if v_room.state in ('LOBBY', 'GAME_OVER') then
        v_result := bj.next_state(v_room.state, 'close', bj.room_ctx(v_room, false));
        if (v_result ->> 'ok')::boolean then
          perform bj.close_room(v_id);
        end if;
      elsif v_room.state <> 'CLOSED' then
        perform bj.advance(v_id, false);
      end if;
      if (select state_version from public.rooms where id = v_id) <> v_before then
        n := n + 1;
      end if;
    exception when others then
      raise warning 'bj.sweep_rooms: room % failed: % (%)', v_id, sqlerrm, sqlstate;
    end;
  end loop;
  return n;
end
$$;

-- Schedule it where pg_cron exists (Supabase: enable the extension; tests: the cron shim). A
-- database without pg_cron still migrates; the sweep can then be scheduled by hand.
do $$
begin
  if not exists (select 1 from pg_namespace where nspname = 'cron')
     and exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    begin
      create extension if not exists pg_cron;
    exception when others then
      raise warning 'pg_cron is not loadable here: %', sqlerrm;
    end;
  end if;
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('bj-sweep-rooms', '* * * * *', 'select bj.sweep_rooms()');
  end if;
end
$$;

call bj.lockdown();
