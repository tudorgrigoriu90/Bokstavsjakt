-- BJ-371 · Launch scope (owner decision 2026-12-10, OQ-86): free-text chat and the school packs are
-- hidden until the owner turns them on in app_config.flags. Free-text chat: open rooms already fall
-- back to phrases while the flag is off (BJ-220). School packs: a new flag `schoolPacks` (default
-- off); while it is off the server refuses `skola.*` library categories in new or changed settings.

update public.app_config
   set value = value || '{"freeTextChat": false, "schoolPacks": false}'::jsonb
 where key = 'flags';

create or replace function bj.free_text_chat_enabled() returns boolean
language sql stable
set search_path = ''
as $$
  select bj.flag('freeTextChat', false)
$$;

-- The seasonal rule of BJ-204 plus the school-pack switch. Called only when the categories change.
create or replace function bj.check_seasonal_categories(s jsonb, p_host uuid) returns void
language plpgsql stable
set search_path = ''
as $$
declare
  v_field text;
begin
  if not bj.flag('schoolPacks', false) then
    select pg_catalog.format('categories.%s', o - 1) into v_field
      from pg_catalog.jsonb_array_elements(s -> 'categories') with ordinality x (c, o)
     where not (c -> 'custom')::boolean and (c ->> 'id') like 'skola.%'
     order by o
     limit 1;
    if v_field is not null then
      perform bj.raise('invalid_settings', pg_catalog.jsonb_build_object('field', v_field));
    end if;
  end if;

  select pg_catalog.format('categories.%s', o - 1) into v_field
    from pg_catalog.jsonb_array_elements(s -> 'categories') with ordinality x (c, o)
    join public.category_library l on l.lang = s ->> 'language' and l.id = c ->> 'id'
   where not (c -> 'custom')::boolean and l.season_id is not null
     and not bj.seasonal_available(l.season_id, bj.now(), p_host)
   order by o
   limit 1;
  if v_field is not null then
    perform bj.raise('pro_required', pg_catalog.jsonb_build_object('field', v_field));
  end if;
end
$$;
