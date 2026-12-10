-- BJ-380 (audit REV-2) · A refunded Club membership takes back the Club drops it claimed.
-- * REFUND, or CANCELLATION with cancelReason CUSTOMER_SUPPORT, for product 'club' (and not stale)
--   sets the member's source = 'club' pack rows inactive. EXPIRATION and an ordinary
--   cancellation keep them (ADR 0009). Packs bought separately (another source) are untouched.
-- * A new purchase gives them back: claiming reactivates an inactive 'club' row (idempotent).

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
    -- BJ-380: a refunded Club membership takes back the drops it claimed (an expiry keeps them).
    if v_result = 'applied' and bj.p_text(c, 'productId') = 'club' and not bj.p_bool(c, 'active')
       and (v_type = 'REFUND'
            or (v_type = 'CANCELLATION' and p #>> '{payload,cancelReason}' = 'CUSTOMER_SUPPORT')) then
      update public.entitlements
         set active = false, updated_at = bj.now()
       where user_id = bj.p_uuid(c, 'userId') and source = 'club' and product_id like 'pack\_%'
         and active;
    end if;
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

-- Records every live drop for p_uid while they are in Club, and reactivates drops a refund took
-- back (idempotent, logged as CLUB_DROP). A pack bought separately (another source) is untouched.
create or replace function bj.claim_club_drops(p_uid uuid) returns void
language plpgsql
set search_path = ''
as $$
begin
  if not bj.has_club(p_uid) then
    return;
  end if;
  perform pg_catalog.set_config('bj.entitlement_event_type', 'CLUB_DROP', true);
  insert into public.entitlements (user_id, product_id, active, source, expires_at, updated_at)
  select p_uid, 'pack_' || d.pack_id, true, 'club', null, bj.now()
    from public.club_drops d
   where bj.club_drop_live(d.pack_id, bj.now())
  on conflict (user_id, product_id) do update
    set active = true, updated_at = excluded.updated_at
    where public.entitlements.source = 'club' and not public.entitlements.active;
  perform pg_catalog.set_config('bj.entitlement_event_type', '', true);
end
$$;

call bj.lockdown();
