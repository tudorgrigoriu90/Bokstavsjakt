-- BJ-203 · Saved category sets (Pro, FR-062): list / save / delete through RPCs only; RLS lets an
-- owner read only their own rows (category_sets_select_own, BJ-115). Saving needs Pro; listing and
-- deleting always work, so sets stay readable after a refund (OQ-18).

insert into public.app_config (key, value) values ('category_sets', '{"maxPerUser": 50}')
on conflict (key) do nothing;

-- CategorySet as docs/API.md §2 defines it.
create or replace function bj.category_set_json(s public.category_sets) returns jsonb
language sql stable
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object('id', s.id, 'name', s.name, 'categories', s.categories,
                                       'updatedAt', bj.iso(s.updated_at))
$$;

-------------------------------------------------------------------------------------------------
-- RPC: list_category_sets({}) → { sets: CategorySet[] } (newest edit first)
-------------------------------------------------------------------------------------------------
create or replace function public.list_category_sets(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
begin
  perform bj.check_payload(p, '{}');
  return pg_catalog.jsonb_build_object('sets', coalesce((
    select pg_catalog.jsonb_agg(bj.category_set_json(s) order by s.updated_at desc, s.id)
      from public.category_sets s where s.owner_id = v_uid), '[]'));
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: save_category_set({ id?, name, categories }) → CategorySet
-- Creates, or updates the caller's set `id`. An id that is not the caller's (missing, deleted or
-- another user's) behaves like no id: a new set with a fresh id (nothing is revealed).
-- Errors: pro_required, set_limit { limit } (new sets only), invalid_settings { field: "name" |
-- "categories…" }, profanity { field }, pack_required.
-------------------------------------------------------------------------------------------------
create or replace function public.save_category_set(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_id uuid;
  v_name text;
  v_categories jsonb;
  v_limit integer := bj.config_int('category_sets', 'maxPerUser', 50);
  v_set public.category_sets;
begin
  perform bj.check_payload(p, array['id', 'name', 'categories'], array['name', 'categories']);
  v_id := bj.p_uuid(p, 'id');
  v_name := bj.p_text(p, 'name');
  perform bj.ensure_profile_row(v_uid);
  if not bj.has_pro(v_uid) then
    perform bj.raise('pro_required', '{"field": "categorySets"}');
  end if;

  -- Same rules as category names (OQ-14): trimmed, 2–30 characters, no profanity.
  if v_name collate "und-x-icu" ~ '^[[:space:]]|[[:space:]]$'
     or pg_catalog.char_length(v_name) not between 2 and 30 then
    perform bj.invalid_setting('name');
  end if;
  if bj.contains_profanity(v_name) then
    perform bj.raise('profanity', '{"field": "name"}');
  end if;
  -- Categories: exactly the room rules (BJ-202) for this owner's entitlements.
  if pg_catalog.jsonb_typeof(p -> 'categories') <> 'array' then
    perform bj.invalid_setting('categories');
  end if;
  v_categories := bj.validate_room_settings(
    pg_catalog.jsonb_build_object('categories', p -> 'categories'), v_uid, null) -> 'categories';

  select * into v_set from public.category_sets
   where id = v_id and owner_id = v_uid for update;
  if not found then
    perform 1 from public.profiles where id = v_uid for update; -- serialise concurrent creates
    if (select count(*) from public.category_sets where owner_id = v_uid) >= v_limit then
      perform bj.raise('set_limit', pg_catalog.jsonb_build_object('limit', v_limit));
    end if;
  end if;
  if exists (select 1 from public.category_sets
              where owner_id = v_uid and id is distinct from v_set.id
                and bj.category_name_key(name) = bj.category_name_key(v_name)) then
    perform bj.invalid_setting('name');
  end if;

  if v_set.id is null then
    insert into public.category_sets (owner_id, name, categories, created_at, updated_at)
    values (v_uid, v_name, v_categories, bj.now(), bj.now())
    returning * into v_set;
  else
    update public.category_sets set name = v_name, categories = v_categories, updated_at = bj.now()
     where id = v_set.id
    returning * into v_set;
  end if;
  return bj.category_set_json(v_set);
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: delete_category_set({ id }) → { ok: true }. Idempotent; other users' ids are a no-op.
-------------------------------------------------------------------------------------------------
create or replace function public.delete_category_set(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
begin
  perform bj.check_payload(p, array['id'], array['id']);
  delete from public.category_sets where id = bj.p_uuid(p, 'id') and owner_id = v_uid;
  return '{"ok": true}';
end
$$;

call bj.lockdown();
