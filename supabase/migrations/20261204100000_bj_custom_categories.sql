-- BJ-202 (server) · Custom categories, the headline Pro feature (FR-061, FR-123, OQ-19).
-- Extends DB-A's settings validation (create or replace of bj.validate_settings and
-- public.update_room_settings, otherwise unchanged):
-- * custom_category_limit carries { field: "categories", limit: 3 } (the free limit);
-- * a custom category may not reuse a library category name of the room's language
--   (case-insensitive; pick the library category instead, which has "Känt ord") →
--   invalid_settings { field: "categories.<i>.name" };
-- * OQ-19: after the host role moved to a free player (or a pack owner left), the room keeps its
--   categories; an update that does not change the categories is not held to the new host's
--   custom-category limit or pack ownership, but any change to the categories is.

-- Validates and canonicalises room settings for host p_host; p_current = the room's current
-- settings for an update (null on create). See bj.validate_settings below for the rules.
create or replace function bj.validate_room_settings(p_settings jsonb, p_host uuid, p_current jsonb)
returns jsonb
language plpgsql stable
set search_path = ''
as $$
declare
  s jsonb;
  v_lang text;
  v_cat jsonb;
  v_lib jsonb;
  v_out jsonb := '[]';
  v_ctx jsonb;
  v_check jsonb;
  i integer;
begin
  if p_settings is null or pg_catalog.jsonb_typeof(p_settings) <> 'object' then
    perform bj.invalid_setting('settings');
  end if;
  select k into v_lang from pg_catalog.jsonb_object_keys(p_settings) k
   where k not in ('language', 'maxPlayers', 'rounds', 'timePreset', 'stopRule', 'letters',
                   'categories', 'reviewTimer', 'hostOverride', 'chatMode', 'soleSurvivorBonus',
                   'lateJoinScore')
   limit 1;
  if v_lang is not null then
    perform bj.invalid_setting(v_lang);
  end if;
  v_lang := case when bj.json_str_in(p_settings -> 'language', array(select code from public.languages))
                 then p_settings ->> 'language' else 'sv' end;
  s := bj.default_settings(v_lang) || p_settings;

  if pg_catalog.jsonb_typeof(s -> 'categories') = 'array' then
    for v_cat, i in select e, (o - 1)::integer
                      from pg_catalog.jsonb_array_elements(s -> 'categories') with ordinality x (e, o) loop
      if pg_catalog.jsonb_typeof(v_cat) <> 'object' or exists (
        select 1 from pg_catalog.jsonb_object_keys(v_cat) k where k not in ('id', 'name', 'custom', 'dict')
      ) then
        perform bj.invalid_setting(pg_catalog.format('categories.%s', i));
      end if;
      if v_cat -> 'custom' = 'false' then
        v_lib := case when pg_catalog.jsonb_typeof(v_cat -> 'id') = 'string'
                      then bj.library_category(v_cat ->> 'id', v_lang) end;
        if v_lib is null then
          perform bj.invalid_setting(pg_catalog.format('categories.%s.id', i));
        end if;
        v_cat := v_lib;
      end if;
      v_out := v_out || pg_catalog.jsonb_build_array(v_cat);
    end loop;
    s := s || pg_catalog.jsonb_build_object('categories', v_out);
  end if;

  v_ctx := pg_catalog.jsonb_build_object(
    'isPro', bj.has_pro(p_host),
    'ownedPacks', pg_catalog.to_jsonb(bj.owned_packs(p_host)),
    'categoryPacks', (select coalesce(pg_catalog.jsonb_object_agg(id, pack_id), '{}')
                        from public.category_library where lang = v_lang and pack_id is not null));
  v_check := bj.check_settings(s, v_ctx);
  if v_check ->> 'code' in ('custom_category_limit', 'pack_required') and p_current is not null
     and s -> 'categories' = p_current -> 'categories' then
    -- OQ-19: unchanged categories stay. Fields before `categories` (maxPlayers) already passed
    -- with the real entitlements, so lifting only the category rules is exact.
    v_check := bj.check_settings(s, v_ctx || '{"isPro": true, "allPacks": true}');
  end if;
  if not (v_check -> 'ok')::boolean then
    perform bj.raise(v_check ->> 'code', pg_catalog.jsonb_build_object('field', v_check ->> 'path')
      || case when v_check ->> 'code' = 'custom_category_limit'
              then '{"limit": 3}'::jsonb -- game-core FREE_CUSTOM_CATEGORY_LIMIT
              else '{}' end);
  end if;

  v_out := '[]';
  for v_cat, i in select e, (o - 1)::integer
                    from pg_catalog.jsonb_array_elements(s -> 'categories') with ordinality x (e, o) loop
    if (v_cat -> 'custom')::boolean then
      if exists (select 1 from public.category_library
                  where lang = v_lang and bj.category_name_key(name) = bj.category_name_key(v_cat ->> 'name')) then
        perform bj.invalid_setting(pg_catalog.format('categories.%s.name', i));
      end if;
      if bj.contains_profanity(v_cat ->> 'name') then
        perform bj.raise('profanity', pg_catalog.jsonb_build_object(
          'field', pg_catalog.format('categories.%s.name', i)));
      end if;
      -- "Känt ord" needs a library dictionary, so custom categories never carry one.
      v_cat := v_cat || '{"dict": null}';
    end if;
    v_out := v_out || pg_catalog.jsonb_build_array(v_cat);
  end loop;
  return s || pg_catalog.jsonb_build_object('categories', v_out);
end
$$;

-- Validates room settings for a new room of host p_host (FR-020) and returns them in canonical
-- form: strict shape, defaults for missing keys, library categories by id (name/dict from the
-- library), game-core's checks with the host's server-side entitlements (a client claim has no
-- effect), custom names not reusing a library name, profanity. Errors: invalid_settings,
-- pro_required, custom_category_limit (+ limit), pack_required, profanity, each with { field }.
create or replace function bj.validate_settings(p_settings jsonb, p_host uuid) returns jsonb
language sql stable
set search_path = ''
as $$
  select bj.validate_room_settings(p_settings, p_host, null)
$$;

-------------------------------------------------------------------------------------------------
-- RPC: update_room_settings({ roomId, settings, password?, expectedVersion? }) → RoomSnapshot
-- As in BJ-152, now validating against the room's current settings (OQ-19).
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
  v_settings := bj.validate_room_settings(v_room.settings || (p -> 'settings'), v_uid, v_room.settings);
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

call bj.lockdown();
