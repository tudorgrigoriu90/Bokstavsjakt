-- BJ-260 · Entitlements from verified store purchases only (FR-123, NFR-SEC-7, §8.4).
-- RevenueCat → Edge Function revenuecat-webhook (shared secret) → public.apply_entitlement_event
-- (service_role only). Idempotent by event id, ordered by event time, every change logged.
-- Clients can only read their own rows (entitlements_select_own) and call get_entitlements.

-- Time of the store event that last set the row: an older event never overwrites a newer one
-- (webhooks can arrive out of order or be retried late).
alter table public.entitlements add column event_at timestamptz;
alter table public.entitlements
  add constraint entitlements_product_id_check check (product_id ~ '^(pro|all_packs|pack_[a-z0-9_]+)$');

-- One event can change several rows (a TRANSFER, several entitlement ids), so event_id is no
-- longer unique in the log; idempotency lives in entitlement_events.
alter table public.entitlement_log drop constraint entitlement_log_event_id_key;
alter table public.entitlement_log add column expires_at timestamptz;
create index entitlement_log_user_idx on public.entitlement_log (user_id, created_at);
create index entitlement_log_event_idx on public.entitlement_log (event_id);

-- Every processed webhook event (no personal data: ids and counts only).
create table public.entitlement_events (
  event_id text primary key check (char_length(event_id) between 1 and 200),
  event_type text not null,
  event_at timestamptz not null,
  outcome jsonb not null default '{}',
  received_at timestamptz not null default now()
);

-- Logs every insert/update of an entitlement, whoever makes it: the webhook sets
-- bj.entitlement_event_id/type for its transaction, anything else (an operator in the SQL
-- editor, a test) is logged as 'direct'.
create or replace function bj.tg_entitlements_log() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.active = new.active and old.expires_at is not distinct from new.expires_at
     and old.source = new.source then
    return null;
  end if;
  insert into public.entitlement_log (user_id, product_id, event_id, event_type, active, expires_at,
                                      payload, created_at)
  values (new.user_id, new.product_id,
          nullif(pg_catalog.current_setting('bj.entitlement_event_id', true), ''),
          coalesce(nullif(pg_catalog.current_setting('bj.entitlement_event_type', true), ''), 'direct'),
          new.active, new.expires_at,
          nullif(pg_catalog.current_setting('bj.entitlement_event_payload', true), '')::jsonb,
          bj.now());
  return null;
end
$$;

create trigger entitlements_log after insert or update on public.entitlements
  for each row execute function bj.tg_entitlements_log();

-- True when the user owns pack p_pack (its own entitlement or all_packs, which also covers packs
-- added later). Pro alone never grants packs (§8.2).
create or replace function bj.has_pack(p_uid uuid, p_pack text) returns boolean
language sql stable
set search_path = ''
as $$
  select p_pack = any (bj.owned_packs(p_uid))
$$;

create or replace function bj.has_all_packs(p_uid uuid) returns boolean
language sql stable
set search_path = ''
as $$
  select exists (
    select 1 from public.entitlements
     where user_id = p_uid and product_id = 'all_packs' and active
       and (expires_at is null or expires_at > bj.now()))
$$;

-- Sets one entitlement unless a newer event already set it. Returns 'applied', 'stale' or
-- 'skipped' (no profile: the account was deleted or never existed).
create or replace function bj.set_entitlement(
  p_uid uuid, p_product text, p_active boolean, p_expires timestamptz, p_event_at timestamptz
) returns text
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles where id = p_uid) then
    return 'skipped';
  end if;
  insert into public.entitlements as e (user_id, product_id, active, source, expires_at, updated_at,
                                        event_at)
  values (p_uid, p_product, p_active, 'revenuecat', p_expires, bj.now(), p_event_at)
  on conflict (user_id, product_id) do update
    set active = excluded.active, source = excluded.source, expires_at = excluded.expires_at,
        updated_at = excluded.updated_at, event_at = excluded.event_at
    where e.event_at is null or e.event_at <= excluded.event_at;
  return case when found then 'applied' else 'stale' end;
end
$$;

-- Applies one mapped RevenueCat event (supabase/functions/_shared/revenuecat.ts EntitlementEvent):
-- { eventId, type, eventAt, changes: [{ userId, productId, active, expiresAt }],
--   transfer?: { from: uuid[], to: uuid[], productIds: string[] | null }, payload? }.
-- Returns { duplicate, applied, stale, skipped }.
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
    if bj.p_text(c, 'productId') !~ '^(pro|all_packs|pack_[a-z0-9_]+)$' then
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
create or replace function public.apply_entitlement_event(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
begin
  if auth.role() is distinct from 'service_role' then
    perform bj.raise('not_authenticated', '{"reason": "service_role only"}');
  end if;
  return bj.apply_entitlement_event(p);
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: get_entitlements({}) → { pro, packs, allPacks } (FR-121). `packs` lists every pack the
-- caller can use, so with all_packs it is the whole catalogue.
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
    'allPacks', bj.has_all_packs(v_uid));
end
$$;

call bj.lockdown();
grant execute on function public.apply_entitlement_event(jsonb) to service_role;
