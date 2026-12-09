-- BJ-340 · The Club subscription entitlement (ADR 0009). Product `club` (a RevenueCat entitlement
-- identifier, like `pro`), renewed monthly or yearly: the row carries `expires_at`, and Club is
-- active only until then, so a missed RENEWAL webhook lapses it on its own. Pro stays a one-time
-- purchase; neither unlocks the other. get_entitlements gains `club` and `clubExpiresAt`
-- (protocol 9).

alter table public.entitlements drop constraint entitlements_product_id_check;
alter table public.entitlements
  add constraint entitlements_product_id_check
  check (product_id ~ '^(pro|club|all_packs|pack_[a-z0-9_]+)$');

create or replace function bj.has_club(p_uid uuid) returns boolean
language sql stable
set search_path = ''
as $$
  select exists (
    select 1 from public.entitlements
     where user_id = p_uid and product_id = 'club' and active
       and expires_at is not null and expires_at > bj.now())
$$;

-- When the caller's Club period ends (null when not a member).
create or replace function bj.club_expires_at(p_uid uuid) returns timestamptz
language sql stable
set search_path = ''
as $$
  select max(expires_at) from public.entitlements
   where user_id = p_uid and product_id = 'club' and active and expires_at > bj.now()
$$;

-- As in BJ-260 (20261203140000), accepting the `club` product.
create or replace function bj.apply_entitlement_event(p jsonb) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_event_id text;
  v_type text;
  v_at timestamptz;
  c jsonb;
  v_counts jsonb := '{"applied": 0, "stale": 0, "skipped": 0}';
  v_result text;
  v_from uuid;
  v_to uuid;
  v_moved record;
  v_products text[];
begin
  perform bj.check_payload(p, array['eventId', 'type', 'eventAt', 'changes', 'transfer', 'payload'],
                           array['eventId', 'type', 'eventAt']);
  v_event_id := bj.p_text(p, 'eventId');
  v_type := bj.p_text(p, 'type');
  begin
    v_at := bj.p_text(p, 'eventAt')::timestamptz;
  exception when invalid_datetime_format or datetime_field_overflow then
    perform bj.raise('invalid_payload', '{"badType": "eventAt"}');
  end;
  if coalesce(pg_catalog.jsonb_typeof(p -> 'changes'), 'array') <> 'array'
     or coalesce(pg_catalog.jsonb_typeof(p -> 'transfer'), 'object') not in ('object', 'null')
     or coalesce(pg_catalog.jsonb_typeof(p -> 'payload'), 'object') not in ('object', 'null') then
    perform bj.raise('invalid_payload', '{"badType": "changes"}');
  end if;

  insert into public.entitlement_events (event_id, event_type, event_at, received_at)
  values (v_event_id, v_type, v_at, bj.now())
  on conflict (event_id) do nothing;
  if not found then
    return '{"duplicate": true, "applied": 0, "stale": 0, "skipped": 0}';
  end if;
  perform pg_catalog.set_config('bj.entitlement_event_id', v_event_id, true);
  perform pg_catalog.set_config('bj.entitlement_event_type', v_type, true);
  perform pg_catalog.set_config('bj.entitlement_event_payload', coalesce(p -> 'payload', 'null')::text, true);

  for c in select * from pg_catalog.jsonb_array_elements(coalesce(p -> 'changes', '[]')) loop
    perform bj.check_payload(c, array['userId', 'productId', 'active', 'expiresAt'],
                             array['userId', 'productId', 'active']);
    if bj.p_text(c, 'productId') !~ '^(pro|club|all_packs|pack_[a-z0-9_]+)$' then
      perform bj.raise('invalid_payload', '{"badType": "productId"}');
    end if;
    v_result := bj.set_entitlement(bj.p_uuid(c, 'userId'), bj.p_text(c, 'productId'),
                                   bj.p_bool(c, 'active'), bj.p_text(c, 'expiresAt')::timestamptz, v_at);
    v_counts := pg_catalog.jsonb_set(v_counts, array[v_result], pg_catalog.to_jsonb((v_counts ->> v_result)::integer + 1));
  end loop;

  if pg_catalog.jsonb_typeof(p -> 'transfer') = 'object' then
    perform bj.check_payload(p -> 'transfer', array['from', 'to', 'productIds'], array['from', 'to']);
    perform bj.p_text_array(p -> 'transfer', 'from');
    perform bj.p_text_array(p -> 'transfer', 'to');
    v_products := bj.p_text_array(p -> 'transfer', 'productIds');
    -- Each previous owner's (matching, active) entitlements move to every new owner.
    for v_from in select bj.p_uuid(pg_catalog.jsonb_build_object('id', x), 'id')
                    from pg_catalog.jsonb_array_elements(coalesce(p #> '{transfer,from}', '[]')) x loop
      for v_moved in
        select product_id, expires_at from public.entitlements
         where user_id = v_from and active and (v_products is null or product_id = any (v_products))
      loop
        for v_to in select bj.p_uuid(pg_catalog.jsonb_build_object('id', x), 'id')
                      from pg_catalog.jsonb_array_elements(coalesce(p #> '{transfer,to}', '[]')) x loop
          v_result := bj.set_entitlement(v_to, v_moved.product_id, true, v_moved.expires_at, v_at);
          v_counts := pg_catalog.jsonb_set(v_counts, array[v_result], pg_catalog.to_jsonb((v_counts ->> v_result)::integer + 1));
        end loop;
        v_result := bj.set_entitlement(v_from, v_moved.product_id, false, v_moved.expires_at, v_at);
        v_counts := pg_catalog.jsonb_set(v_counts, array[v_result], pg_catalog.to_jsonb((v_counts ->> v_result)::integer + 1));
      end loop;
    end loop;
  end if;

  update public.entitlement_events set outcome = v_counts where event_id = v_event_id;
  return v_counts || '{"duplicate": false}';
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC for the webhook: apply_entitlement_event(p) → { duplicate, applied, stale, skipped }.
-- Only the service_role key (the Edge Function) may call it; app users get not_authenticated.

-------------------------------------------------------------------------------------------------
-- RPC: get_entitlements({}) → { pro, packs, allPacks, club, clubExpiresAt }
-------------------------------------------------------------------------------------------------
create or replace function public.get_entitlements(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
begin
  perform bj.check_payload(p, '{}');
  return pg_catalog.jsonb_build_object(
    'pro', bj.has_pro(v_uid),
    'packs', pg_catalog.to_jsonb(bj.owned_packs(v_uid)),
    'allPacks', bj.has_all_packs(v_uid),
    'club', bj.has_club(v_uid),
    'clubExpiresAt', bj.iso(bj.club_expires_at(v_uid)));
end
$$;

-- PROTOCOL_VERSION of packages/protocol (9: the Club entitlement). Bump together.
create or replace function bj.protocol_version() returns integer
language sql immutable
set search_path = ''
as $$
  select 9
$$;

call bj.lockdown();
