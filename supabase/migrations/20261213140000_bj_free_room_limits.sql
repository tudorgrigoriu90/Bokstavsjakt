-- BJ-467 · Smaller free rooms (owner decision 2026-12-13): a free host opens rooms of up to 6
-- players (was 10) with 1 custom category (was 3); Pro keeps 50 players and unlimited custom
-- categories. Mirrors game-core FREE_MAX_PLAYERS / FREE_CUSTOM_CATEGORY_LIMIT and the shared test
-- vectors. Existing rooms keep what they have: unchanged categories stay (OQ-19) and the room's
-- current size stays, so a lobby opened at 10 is not broken by the change.

create or replace function bj.free_max_players() returns integer
language sql immutable
set search_path = ''
as $$ select 6 $$;

create or replace function bj.free_custom_category_limit() returns integer
language sql immutable
set search_path = ''
as $$ select 1 $$;

create or replace function bj.check_settings(s jsonb, p_ctx jsonb) returns jsonb
language plpgsql stable
set search_path = ''
as $$
declare
  v_pro boolean := coalesce((p_ctx ->> 'isPro')::boolean, false);
  c jsonb;
  i integer;
  v_keys text[] := '{}';
  v_key text;
  v_pack text;
begin
  if not bj.json_str_in(s -> 'language', array(select code from public.languages)) then
    return '{"ok": false, "code": "invalid_settings", "path": "language"}';
  end if;
  if not bj.json_int_in(s -> 'maxPlayers', 2, 50) then
    return '{"ok": false, "code": "invalid_settings", "path": "maxPlayers"}';
  end if;
  if (s ->> 'maxPlayers')::numeric
       > coalesce((p_ctx ->> 'freeMaxPlayers')::integer, bj.free_max_players()) and not v_pro then
    return '{"ok": false, "code": "pro_required", "path": "maxPlayers"}';
  end if;
  if not bj.json_int_in(s -> 'rounds', 1, 20) then
    return '{"ok": false, "code": "invalid_settings", "path": "rounds"}';
  end if;
  if not bj.json_str_in(s -> 'timePreset', array['snabb', 'normal', 'lugn', 'mycket_lugn']) then
    return '{"ok": false, "code": "invalid_settings", "path": "timePreset"}';
  end if;
  if not bj.json_str_in(s -> 'stopRule', array['all_filled', 'half_filled', 'any_filled', 'time_only']) then
    return '{"ok": false, "code": "invalid_settings", "path": "stopRule"}';
  end if;
  if pg_catalog.jsonb_typeof(s -> 'letters') is distinct from 'array'
     or exists (select 1 from pg_catalog.jsonb_array_elements(s -> 'letters') l
                 where pg_catalog.jsonb_typeof(l) <> 'string')
     or bj.validate_pool(array(select pg_catalog.jsonb_array_elements_text(s -> 'letters')),
                         s ->> 'language') is not null then
    return '{"ok": false, "code": "invalid_settings", "path": "letters"}';
  end if;

  if pg_catalog.jsonb_typeof(s -> 'categories') is distinct from 'array'
     or pg_catalog.jsonb_array_length(s -> 'categories') not between 3 and 15 then
    return '{"ok": false, "code": "invalid_settings", "path": "categories"}';
  end if;
  for c, i in select e, (o - 1)::integer
                from pg_catalog.jsonb_array_elements(s -> 'categories') with ordinality x (e, o) loop
    if pg_catalog.jsonb_typeof(c -> 'name') is distinct from 'string'
       or (c ->> 'name') collate "und-x-icu" ~ '^[[:space:]]|[[:space:]]$'
       or pg_catalog.char_length(c ->> 'name') not between 2 and 30 then
      return pg_catalog.jsonb_build_object('ok', false, 'code', 'invalid_settings',
        'path', pg_catalog.format('categories.%s.name', i));
    end if;
    v_key := bj.category_name_key(c ->> 'name');
    if v_key = any (v_keys) then
      return pg_catalog.jsonb_build_object('ok', false, 'code', 'invalid_settings',
        'path', pg_catalog.format('categories.%s.name', i));
    end if;
    v_keys := v_keys || v_key;
    if pg_catalog.jsonb_typeof(c -> 'custom') is distinct from 'boolean' then
      return pg_catalog.jsonb_build_object('ok', false, 'code', 'invalid_settings',
        'path', pg_catalog.format('categories.%s.custom', i));
    end if;
    if (case when (c -> 'custom')::boolean
             then coalesce(pg_catalog.jsonb_typeof(c -> 'id'), 'null') <> 'null'
             else pg_catalog.jsonb_typeof(c -> 'id') is distinct from 'string' or c ->> 'id' = '' end) then
      return pg_catalog.jsonb_build_object('ok', false, 'code', 'invalid_settings',
        'path', pg_catalog.format('categories.%s.id', i));
    end if;
    if coalesce(pg_catalog.jsonb_typeof(c -> 'dict'), 'null') <> 'null'
       and (pg_catalog.jsonb_typeof(c -> 'dict') <> 'string' or c ->> 'dict' = '') then
      return pg_catalog.jsonb_build_object('ok', false, 'code', 'invalid_settings',
        'path', pg_catalog.format('categories.%s.dict', i));
    end if;
  end loop;
  if not v_pro and (select count(*) from pg_catalog.jsonb_array_elements(s -> 'categories') x
                     where (x -> 'custom')::boolean) > bj.free_custom_category_limit() then
    return '{"ok": false, "code": "custom_category_limit", "path": "categories"}';
  end if;
  if not coalesce((p_ctx ->> 'allPacks')::boolean, false) then
    for c, i in select e, (o - 1)::integer
                  from pg_catalog.jsonb_array_elements(s -> 'categories') with ordinality x (e, o) loop
      v_pack := p_ctx -> 'categoryPacks' ->> (c ->> 'id');
      if v_pack is not null and not (coalesce(p_ctx -> 'ownedPacks', '[]') ? v_pack) then
        return pg_catalog.jsonb_build_object('ok', false, 'code', 'pack_required',
          'path', pg_catalog.format('categories.%s', i));
      end if;
    end loop;
  end if;

  if not bj.json_int_in(s -> 'reviewTimer', 0, 30)
     or (s ->> 'reviewTimer')::integer not in (0, 10, 20, 30) then
    return '{"ok": false, "code": "invalid_settings", "path": "reviewTimer"}';
  end if;
  if pg_catalog.jsonb_typeof(s -> 'hostOverride') is distinct from 'boolean' then
    return '{"ok": false, "code": "invalid_settings", "path": "hostOverride"}';
  end if;
  if not bj.json_str_in(s -> 'chatMode', array['off', 'phrases', 'free']) then
    return '{"ok": false, "code": "invalid_settings", "path": "chatMode"}';
  end if;
  if pg_catalog.jsonb_typeof(s -> 'soleSurvivorBonus') is distinct from 'boolean' then
    return '{"ok": false, "code": "invalid_settings", "path": "soleSurvivorBonus"}';
  end if;
  if not bj.json_str_in(s -> 'lateJoinScore', array['zero', 'lowest']) then
    return '{"ok": false, "code": "invalid_settings", "path": "lateJoinScore"}';
  end if;
  return '{"ok": true}';
end
$$;

create or replace function bj.default_settings(p_lang text default 'sv') returns jsonb
language sql stable
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'language', p_lang,
    'maxPlayers', bj.free_max_players(),
    'rounds', 5,
    'timePreset', 'normal',
    'stopRule', 'all_filled',
    'letters', (select pg_catalog.to_jsonb(default_pool) from public.languages where code = p_lang),
    'categories', (
      select pg_catalog.jsonb_agg(bj.library_category(c, p_lang) order by o)
        from public.languages l, pg_catalog.unnest(l.default_categories) with ordinality e (c, o)
       where l.code = p_lang),
    'reviewTimer', 20,
    'hostOverride', false,
    'chatMode', 'phrases',
    'soleSurvivorBonus', false,
    'lateJoinScore', 'zero')
$$;

create or replace function bj.validate_room_settings(p_settings jsonb, p_host uuid, p_current jsonb) returns jsonb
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
                 then p_settings ->> 'language' else bj.default_lang() end;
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
    -- BJ-467: a room keeps the size it already has (opened under the old free limit of 10, or
    -- handed over by a Pro host); only raising it past the free limit needs Pro.
    'freeMaxPlayers', greatest(bj.free_max_players(),
                         coalesce((p_current ->> 'maxPlayers')::integer, 0)),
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
              then pg_catalog.jsonb_build_object('limit', bj.free_custom_category_limit())
              else '{}' end);
  end if;

  v_out := '[]';
  for v_cat, i in select e, (o - 1)::integer
                    from pg_catalog.jsonb_array_elements(s -> 'categories') with ordinality x (e, o) loop
    if (v_cat -> 'custom')::boolean then
      -- BJ-410: a Club drop's names are reserved only once the drop is live.
      if exists (select 1 from public.category_library cl
                  where cl.lang = v_lang
                    and bj.category_name_key(cl.name) = bj.category_name_key(v_cat ->> 'name')
                    and not exists (select 1 from public.club_drops d
                                     where d.pack_id = cl.pack_id
                                       and not bj.club_drop_live(d.pack_id, bj.now()))) then
        perform bj.invalid_setting(pg_catalog.format('categories.%s.name', i));
      end if;
      if bj.is_profane(v_cat ->> 'name', v_lang) then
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

call bj.lockdown();
