-- BJ-406 · Club stays active through billing retries. A renewal webhook can arrive a few hours
-- after `expires_at` (store retries, RevenueCat delivery delays), so membership lasts 24 h past
-- the stored expiry; an EXPIRATION or REFUND event still ends it at once (it sets active = false).
-- BILLING_ISSUE and SUBSCRIPTION_EXTENDED are mapped by the webhook (functions/_shared).

create or replace function bj.club_grace() returns interval
language sql immutable
set search_path = ''
as $$
  select interval '24 hours'
$$;

create or replace function bj.has_club(p_uid uuid) returns boolean
language sql stable
set search_path = ''
as $$
  select exists (
    select 1 from public.entitlements
     where user_id = p_uid and product_id = 'club' and active
       and expires_at is not null and expires_at + bj.club_grace() > bj.now())
$$;

-- When the caller's Club period ends (null when not a member); during the grace day it is the
-- stored expiry, already in the past.
create or replace function bj.club_expires_at(p_uid uuid) returns timestamptz
language sql stable
set search_path = ''
as $$
  select max(expires_at) from public.entitlements
   where user_id = p_uid and product_id = 'club' and active
     and expires_at + bj.club_grace() > bj.now()
$$;

create or replace function bj.club_drops_job() returns void
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid;
begin
  for v_uid in select distinct user_id from public.entitlements
                where product_id = 'club' and active
                  and expires_at + bj.club_grace() > bj.now() loop
    perform bj.claim_club_drops(v_uid);
  end loop;
end
$$;

call bj.lockdown();
