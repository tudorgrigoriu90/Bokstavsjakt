-- BJ-251 (server) · "Radera mina data" (FR-111, NFR-PRIV): delete_my_data removes everything
-- stored about the caller, then the auth user. Order:
-- 1. leave every room the caller is in (same path as leave_room: the crown passes on, an empty
--    room closes, `player_left` is broadcast);
-- 2. rooms still hosted by the caller (closed or empty) are deleted with their game content;
-- 3. the caller's id is removed from rounds of other rooms (participants, stopped_by);
-- 4. rows without a foreign key to profiles: reports the caller authored, rate-limit events,
--    idempotency keys, entitlement log (purchases stay at the store / RevenueCat);
-- 5. auth.users → profiles cascade: profile, settings, stats, streak, saved sets, blocks (both
--    directions), entitlements, daily answers, co-player pairs, reports about the caller, room
--    seats, answers, review rows, admin actions.
-- Aggregates without a user id (daily_stats counts, usage_daily) stay. Realtime broadcasts are
-- not stored by the app; Supabase's realtime.messages partitions expire on their own (≤ 3 days).

create or replace function public.delete_my_data(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_room uuid;
  v_next uuid;
begin
  perform bj.check_payload(p, '{}');

  for v_room in
    select room_id from public.room_players where user_id = v_uid and left_at is null
     order by room_id
  loop
    perform public.leave_room(pg_catalog.jsonb_build_object('roomId', v_room));
  end loop;

  for v_room in select id from public.rooms where host_id = v_uid order by id loop
    v_next := (select user_id from public.room_players
                where room_id = v_room and left_at is null and user_id <> v_uid
                order by joined_at, user_id limit 1);
    if v_next is null then
      delete from public.rooms where id = v_room;
    else
      update public.rooms set host_id = v_next where id = v_room;
    end if;
  end loop;

  update public.rounds
     set participants = pg_catalog.array_remove(participants, v_uid),
         stopped_by = nullif(stopped_by, v_uid)
   where v_uid = any (participants) or stopped_by = v_uid;

  delete from public.moderation_reports where reporter_id = v_uid;
  delete from public.rate_limit_events where user_id = v_uid;
  delete from public.idempotency_keys where user_id = v_uid;
  delete from public.entitlement_log where user_id = v_uid;

  delete from auth.users where id = v_uid;
  -- A profile without an auth row (should not exist) goes too.
  delete from public.profiles where id = v_uid;
  return '{"ok": true}';
end
$$;

call bj.lockdown();
