-- BJ-135 (server) · Effects of the 13+ confirmation (FR-005, LEG-2, OQ-15): free-text chat
-- (`chatMode: 'free'`) is only possible while the host and every present player have confirmed
-- they are 13 or older.
-- * Choosing 'free' (create_room / update_room_settings) otherwise fails with
--   invalid_settings { field: "chatMode" }.
-- * A room already in 'free' drops to 'phrases' and broadcasts `state_changed` when an
--   unconfirmed player joins (or rejoins) or a present member withdraws their confirmation.
-- Implemented with triggers so every path that seats a player or changes settings (create, join,
-- rejoin, update, later public-room joins) is covered without touching those RPCs. send_chat
-- additionally refuses free text from an unconfirmed profile (BJ-221).

-- True when every age-relevant person of the room (host p_host plus the present players) has
-- age_confirmed.
create or replace function bj.room_all_age_confirmed(p_room_id uuid, p_host uuid) returns boolean
language sql stable
set search_path = ''
as $$
  select not exists (select 1 from public.profiles where id = p_host and not age_confirmed)
     and not exists (
       select 1 from public.room_players rp join public.profiles pr on pr.id = rp.user_id
        where rp.room_id = p_room_id and rp.left_at is null and not pr.age_confirmed)
$$;

-- Whether free-text chat may be switched on in a room (BJ-220 adds the feature flag).
create or replace function bj.free_chat_allowed(p_room_id uuid, p_host uuid) returns boolean
language sql stable
set search_path = ''
as $$
  select bj.room_all_age_confirmed(p_room_id, p_host)
$$;

-- Drops a 'free' room to 'phrases' when free text is no longer allowed; broadcasts the change.
create or replace function bj.enforce_chat_mode(p_room_id uuid) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_room public.rooms;
begin
  select * into v_room from public.rooms where id = p_room_id and state <> 'CLOSED';
  if found and v_room.settings ->> 'chatMode' = 'free'
     and not bj.free_chat_allowed(v_room.id, v_room.host_id) then
    update public.rooms
       set settings = pg_catalog.jsonb_set(settings, '{chatMode}', '"phrases"')
     where id = v_room.id;
    perform bj.publish_state(v_room.id);
  end if;
end
$$;

-- rooms: switching to 'free' must be allowed at that moment.
create or replace function bj.tg_rooms_chat_mode() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.settings ->> 'chatMode' = 'free'
     and (tg_op = 'INSERT' or old.settings ->> 'chatMode' is distinct from 'free')
     and not bj.free_chat_allowed(new.id, new.host_id) then
    perform bj.invalid_setting('chatMode');
  end if;
  return new;
end
$$;

create trigger rooms_chat_mode before insert or update of settings on public.rooms
  for each row execute function bj.tg_rooms_chat_mode();

-- room_players: a player (re)joining may switch a 'free' room to 'phrases'.
create or replace function bj.tg_room_players_chat_mode() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.left_at is null and (tg_op = 'INSERT' or old.left_at is not null) then
    perform bj.enforce_chat_mode(new.room_id);
  end if;
  return null;
end
$$;

create trigger room_players_chat_mode after insert or update of left_at on public.room_players
  for each row execute function bj.tg_room_players_chat_mode();

-- profiles: withdrawing the confirmation (Settings, BJ-135 AC4) applies to the rooms one is in.
create or replace function bj.tg_profiles_age() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_room uuid;
begin
  if old.age_confirmed and not new.age_confirmed then
    for v_room in
      select distinct room_id from public.room_players where user_id = new.id and left_at is null
    loop
      perform bj.enforce_chat_mode(v_room);
    end loop;
  end if;
  return null;
end
$$;

create trigger profiles_age after update of age_confirmed on public.profiles
  for each row execute function bj.tg_profiles_age();

call bj.lockdown();
