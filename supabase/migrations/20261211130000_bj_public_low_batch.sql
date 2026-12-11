-- BJ-410 · Public rooms and Club, low-severity batch (server part):
-- * A public room's categories come from the library only: strangers see no free text, so a
--   custom category name is refused (invalid_settings { field: categories.N.name }).
-- * A Club drop's category names block custom categories of the same name only once the drop is
--   live, not a month before.

create or replace function bj.tg_rooms_public() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  i integer;
begin
  if new.is_public then
    if new.password_hash is not null then
      perform bj.invalid_setting('password');
    end if;
    if new.settings ->> 'chatMode' = 'free' then
      perform bj.invalid_setting('chatMode');
    end if;
    select (o - 1)::integer into i
      from pg_catalog.jsonb_array_elements(new.settings -> 'categories') with ordinality x (c, o)
     where x.c -> 'custom' = 'true'
     order by o limit 1;
    if i is not null then
      perform bj.invalid_setting(pg_catalog.format('categories.%s.name', i));
    end if;
  end if;
  return new;
end
$$;

-- As in BJ-365 (20261209120000), with drop names reserved only once live (BJ-410).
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
