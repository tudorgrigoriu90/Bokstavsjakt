-- BJ-341 · Monthly Kubi Club drops (ADR 0009): a themed category pack per month, seeded from
-- packages/content getClubDrops('sv') (parity: tests/club-drops.test.ts).
-- * A drop is a row in public.packs plus public.club_drops (its month). It goes live at midnight
--   on the 1st of that month, Swedish time.
-- * Active Club members own every live drop. A drop a member received is recorded as an ordinary
--   pack entitlement `pack_<dropId>` with source 'club' and no expiry, so it stays after Club
--   lapses and shows up in the export, the entitlement log and account deletion like any other.
--   get_entitlements records it, and a monthly job does so for every active member.
-- * "Alla paket" (all current and future packs) covers drops once they are live, never before.
-- * Non-members see the drop as a preview in the app; hosting with it raises pack_required.
--   bj.owned_packs is the single source for create_room, update_room_settings, the picker data
--   and get_entitlements, so redefining it here is enough.

create table public.club_drops (
  pack_id text primary key references public.packs (id),
  month date not null unique check (pg_catalog.date_part('day', month) = 1)
);

insert into public.packs (id, name) values
  ('club_2026_12', 'Vintermys'),
  ('club_2027_01', 'Nystart')
on conflict (id) do update set name = excluded.name;

insert into public.club_drops (pack_id, month) values
  ('club_2026_12', '2026-12-01'),
  ('club_2027_01', '2027-01-01')
on conflict (pack_id) do nothing;

insert into public.category_library (lang, id, name, dict, pack_id) values
  ('sv', 'club_2026_12.varm-dryck', 'Varm dryck', 'dryck', 'club_2026_12'),
  ('sv', 'club_2026_12.mysplagg', 'Mysplagg', 'klader', 'club_2026_12'),
  ('sv', 'club_2026_12.gryta', 'Vintergryta', 'matratt', 'club_2026_12'),
  ('sv', 'club_2026_12.ugnsbakat', 'Något nybakat', 'bakverk', 'club_2026_12'),
  ('sv', 'club_2026_12.ide', 'Djur som går i ide', 'djur', 'club_2026_12'),
  ('sv', 'club_2026_12.vinterfagel', 'Fågel vid fågelbordet', 'fagel', 'club_2026_12'),
  ('sv', 'club_2026_12.barrtrad', 'Barrträd', 'trad', 'club_2026_12'),
  ('sv', 'club_2026_12.skidort', 'Skidort', 'svensk-ort', 'club_2026_12'),
  ('sv', 'club_2026_12.vinterresa', 'Land att fly vintern till', 'land', 'club_2026_12'),
  ('sv', 'club_2026_12.stugan', 'Sak i stugan', null, 'club_2026_12'),
  ('sv', 'club_2026_12.varmer', 'Något som värmer', null, 'club_2026_12'),
  ('sv', 'club_2026_12.soffbok', 'Bok att läsa i soffan', null, 'club_2026_12'),
  ('sv', 'club_2027_01.traningsform', 'Träningsform', 'sport', 'club_2027_01'),
  ('sv', 'club_2027_01.mellanmal', 'Nyttigt mellanmål', 'frukt', 'club_2027_01'),
  ('sv', 'club_2027_01.matlada', 'Grönt i matlådan', 'gronsak', 'club_2027_01'),
  ('sv', 'club_2027_01.sprak', 'Språk att lära sig', 'sprak', 'club_2027_01'),
  ('sv', 'club_2027_01.dromresa', 'Drömresa', 'land', 'club_2027_01'),
  ('sv', 'club_2027_01.storstad', 'Storstad att besöka', 'stad', 'club_2027_01'),
  ('sv', 'club_2027_01.dromyrke', 'Drömyrke', 'yrke', 'club_2027_01'),
  ('sv', 'club_2027_01.instrument', 'Instrument att lära sig', 'instrument', 'club_2027_01'),
  ('sv', 'club_2027_01.krukvaxt', 'Krukväxt', 'vaxt', 'club_2027_01'),
  ('sv', 'club_2027_01.nyarslofte', 'Nyårslöfte', null, 'club_2027_01'),
  ('sv', 'club_2027_01.ny-hobby', 'Ny hobby', null, 'club_2027_01'),
  ('sv', 'club_2027_01.rensa', 'Sak att rensa ut', null, 'club_2027_01')
on conflict (lang, id) do nothing;

-- True when drop p_pack is live at p_at (Europe/Stockholm calendar).
create or replace function bj.club_drop_live(p_pack text, p_at timestamptz) returns boolean
language sql stable
set search_path = ''
as $$
  select exists (select 1 from public.club_drops
                  where pack_id = p_pack and month <= (p_at at time zone 'Europe/Stockholm')::date)
$$;

-- Pack ids the user owns: own pack entitlements (bought, or drops received through Club),
-- 'all_packs' (every pack except drops not yet live), and every live drop while in Club.
create or replace function bj.owned_packs(p_uid uuid) returns text[]
language sql stable
set search_path = ''
as $$
  with active as (
    select product_id from public.entitlements
     where user_id = p_uid and active and (expires_at is null or expires_at > bj.now())
  )
  select coalesce(array_agg(distinct id order by id), '{}') from (
    select pg_catalog.substr(product_id, 6) as id from active where product_id like 'pack\_%'
    union all
    select p.id from public.packs p
     where exists (select 1 from active where product_id = 'all_packs')
       and (not exists (select 1 from public.club_drops d where d.pack_id = p.id)
            or bj.club_drop_live(p.id, bj.now()))
    union all
    select d.pack_id from public.club_drops d
     where bj.has_club(p_uid) and bj.club_drop_live(d.pack_id, bj.now())
  ) s
$$;

-- Records every live drop for p_uid while they are in Club (idempotent, logged as CLUB_DROP).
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
  on conflict (user_id, product_id) do nothing;
  perform pg_catalog.set_config('bj.entitlement_event_type', '', true);
end
$$;

-- Monthly (and safe to run any time): records the live drops for every active member.
create or replace function bj.club_drops_job() returns void
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid;
begin
  for v_uid in select distinct user_id from public.entitlements
                where product_id = 'club' and active and expires_at > bj.now() loop
    perform bj.claim_club_drops(v_uid);
  end loop;
end
$$;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('bj-club-drops', '13 0,6 1 * *', 'select bj.club_drops_job()');
  end if;
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: get_entitlements({}) → as in BJ-340, recording received drops first.
-------------------------------------------------------------------------------------------------
create or replace function public.get_entitlements(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
begin
  perform bj.check_payload(p, '{}');
  perform bj.claim_club_drops(v_uid);
  return pg_catalog.jsonb_build_object(
    'pro', bj.has_pro(v_uid),
    'packs', pg_catalog.to_jsonb(bj.owned_packs(v_uid)),
    'allPacks', bj.has_all_packs(v_uid),
    'club', bj.has_club(v_uid),
    'clubExpiresAt', bj.iso(bj.club_expires_at(v_uid)));
end
$$;

call bj.lockdown();
