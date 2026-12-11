-- BJ-416 · Stop rule "first done" (any_filled, owner request 2026-12-11): whoever has at least
-- one answer may press STOPP, and the first STOPP ends the round for everyone (the usual 3 s
-- grace), so speed counts as well as knowledge. game-core canPressStop; protocol 21.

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
  if (s ->> 'maxPlayers')::numeric > 10 and not v_pro then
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
                     where (x -> 'custom')::boolean) > 3 then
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

-- game-core canPressStop (PRD §6.3, BJ-416).
create or replace function bj.can_press_stop(p_rule text, p_filled integer, p_total integer)
returns boolean
language sql immutable
set search_path = ''
as $$
  select case p_rule
    when 'all_filled' then p_filled >= p_total
    when 'half_filled' then p_filled * 2 >= p_total
    when 'any_filled' then p_filled >= 1
    else false
  end
$$;

create or replace function bj.protocol_version() returns integer
language sql immutable
set search_path = ''
as $$
  select 21
$$;

call bj.lockdown();
