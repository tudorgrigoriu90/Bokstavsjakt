-- BJ-206 (server) · Seasonal event sets (FR-064, FR-121, OQ-24), seeded from packages/content
-- getSeasonalSets('sv') (parity: tests/seasons.test.ts).
-- * A seasonal category (`category_library.season_id`) is free for everyone while its window is
--   open on the Europe/Stockholm calendar (inclusive dates, wrapping over new year), and always
--   for Pro hosts; otherwise `pro_required` { field: "categories.<i>" }. The `seasonalOverride`
--   flag (app_config.flags, BJ-331) opens every season.
-- * As with OQ-19, a room keeps categories it already has: an update that leaves `categories`
--   unchanged is not re-checked (e.g. a season ending while the lobby is open).
-- Changes shared functions with create or replace: bj.validate_settings and
-- public.update_room_settings now go through bj.validate_room_settings_v2 (BJ-202 + seasons).

create table public.seasonal_sets (
  id text primary key check (id ~ '^[a-z0-9_]+$'),
  name text not null,
  from_month integer not null check (from_month between 1 and 12),
  from_day integer not null check (from_day between 1 and 31),
  to_month integer not null check (to_month between 1 and 12),
  to_day integer not null check (to_day between 1 and 31)
);

alter table public.category_library
  add column season_id text references public.seasonal_sets (id),
  add constraint category_library_pack_or_season check (pack_id is null or season_id is null);

insert into public.seasonal_sets (id, name, from_month, from_day, to_month, to_day) values
  ('sasong_mello', 'Mello-säsong', 2, 1, 3, 31),
  ('sasong_midsommar', 'Midsommar', 6, 1, 6, 30),
  ('sasong_jul', 'Jul', 12, 1, 12, 31)
on conflict (id) do nothing;

insert into public.category_library (lang, id, name, dict, season_id) values
  ('sv', 'sasong_mello.publik', 'Något i publiken', null, 'sasong_mello'),
  ('sv', 'sasong_mello.rekvisita', 'Rekvisita', null, 'sasong_mello'),
  ('sv', 'sasong_mello.tavlingsland', 'Land som röstar', 'land', 'sasong_mello'),
  ('sv', 'sasong_mello.finalstad', 'Stad med finalfest', 'stad', 'sasong_mello'),
  ('sv', 'sasong_mello.snacks', 'Tv-snacks', null, 'sasong_mello'),
  ('sv', 'sasong_mello.kostymdetalj', 'Kostymdetalj', null, 'sasong_mello'),
  ('sv', 'sasong_mello.musikinstrument', 'Instrument i en schlager', 'instrument', 'sasong_mello'),
  ('sv', 'sasong_mello.kanslor', 'Känsla vid röstningen', null, 'sasong_mello'),
  ('sv', 'sasong_midsommar.krans', 'Blomma i kransen', 'blomma', 'sasong_midsommar'),
  ('sv', 'sasong_midsommar.angsblomma', 'Ängsblomma', 'blomma', 'sasong_midsommar'),
  ('sv', 'sasong_midsommar.dans', 'Lek kring stången', null, 'sasong_midsommar'),
  ('sv', 'sasong_midsommar.sommarmat', 'Sommarmat', 'matratt', 'sasong_midsommar'),
  ('sv', 'sasong_midsommar.sommarbar', 'Sommarbär', 'bar', 'sasong_midsommar'),
  ('sv', 'sasong_midsommar.sommarort', 'Sommarort', 'svensk-ort', 'sasong_midsommar'),
  ('sv', 'sasong_midsommar.badplats', 'Badsjö eller hav', 'vatten', 'sasong_midsommar'),
  ('sv', 'sasong_midsommar.utelek', 'Utelek', null, 'sasong_midsommar'),
  ('sv', 'sasong_midsommar.sommardryck', 'Sommardryck', 'dryck', 'sasong_midsommar'),
  ('sv', 'sasong_jul.adventsljus', 'Något som lyser i advent', null, 'sasong_jul'),
  ('sv', 'sasong_jul.julbak', 'Julbak', 'bakverk', 'sasong_jul'),
  ('sv', 'sasong_jul.onskelista', 'På önskelistan', null, 'sasong_jul'),
  ('sv', 'sasong_jul.granen', 'Något i granen', null, 'sasong_jul'),
  ('sv', 'sasong_jul.vinterdjur', 'Vinterdjur', 'djur', 'sasong_jul'),
  ('sv', 'sasong_jul.vinterklader', 'Vinterkläder', 'klader', 'sasong_jul'),
  ('sv', 'sasong_jul.julkrydda', 'Julkrydda', 'krydda', 'sasong_jul'),
  ('sv', 'sasong_jul.snolek', 'Lek i snön', null, 'sasong_jul'),
  ('sv', 'sasong_jul.julnamn', 'Namn i almanackan i december', 'fornamn', 'sasong_jul')
on conflict (lang, id) do nothing;

-- True when the season's window contains the Europe/Stockholm calendar date of p_at.
create or replace function bj.season_active(p_set text, p_at timestamptz) returns boolean
language sql stable
set search_path = ''
as $$
  select coalesce((
    select case when from_month * 100 + from_day <= to_month * 100 + to_day
                then d between from_month * 100 + from_day and to_month * 100 + to_day
                else d >= from_month * 100 + from_day or d <= to_month * 100 + to_day end
      from public.seasonal_sets,
           lateral (select pg_catalog.date_part('month', l)::integer * 100
                           + pg_catalog.date_part('day', l)::integer as d
                      from (select (p_at at time zone 'Europe/Stockholm')::date as l) x) t
     where id = p_set), false)
$$;

-- seasonal_available(set, now, uid) of BJ-206: in season, or Pro (permanently), or the
-- seasonalOverride flag.
create or replace function bj.seasonal_available(p_set text, p_at timestamptz, p_uid uuid)
returns boolean
language sql stable
set search_path = ''
as $$
  select bj.season_active(p_set, p_at) or bj.has_pro(p_uid)
      or coalesce((select (value ->> 'seasonalOverride')::boolean from public.app_config
                    where key = 'flags'), false)
$$;

-- Seasonal categories of canonical settings s that host p_host may not use now: raises
-- pro_required { field: "categories.<i>" } for the first one.
create or replace function bj.check_seasonal_categories(s jsonb, p_host uuid) returns void
language plpgsql stable
set search_path = ''
as $$
declare
  v_field text;
begin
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

-- BJ-202's validation plus the seasonal rule (create or replace of bj.validate_room_settings's
-- wrapper chain: validate_settings → validate_room_settings → here).
create or replace function bj.validate_room_settings_v2(p_settings jsonb, p_host uuid, p_current jsonb)
returns jsonb
language plpgsql stable
set search_path = ''
as $$
declare
  s jsonb := bj.validate_room_settings(p_settings, p_host, p_current);
begin
  if p_current is null or s -> 'categories' is distinct from p_current -> 'categories' then
    perform bj.check_seasonal_categories(s, p_host);
  end if;
  return s;
end
$$;

create or replace function bj.validate_settings(p_settings jsonb, p_host uuid) returns jsonb
language sql stable
set search_path = ''
as $$
  select bj.validate_room_settings_v2(p_settings, p_host, null)
$$;

-------------------------------------------------------------------------------------------------
-- RPC: update_room_settings — as in BJ-202, now through validate_room_settings_v2.
-------------------------------------------------------------------------------------------------
create or replace function public.update_room_settings(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_room public.rooms;
  v_settings jsonb;
  v_present integer;
begin
  perform bj.check_payload(p, array['roomId', 'settings', 'password', 'expectedVersion'],
                           array['roomId', 'settings']);
  v_room := bj.lock_room_as_host(bj.p_uuid(p, 'roomId'), v_uid);
  if bj.is_stale(p, v_room) then
    return bj.room_snapshot(v_room.id, v_uid);
  end if;
  if v_room.state <> 'LOBBY' then
    perform bj.raise('wrong_state');
  end if;
  if pg_catalog.jsonb_typeof(p -> 'settings') <> 'object' then
    perform bj.invalid_setting('settings');
  end if;
  v_settings := bj.validate_room_settings_v2(v_room.settings || (p -> 'settings'), v_uid,
                                             v_room.settings);
  select count(*) into v_present from public.room_players where room_id = v_room.id and left_at is null;
  if (v_settings ->> 'maxPlayers')::integer < v_present then
    -- Nobody is pushed out of a lobby by a smaller limit.
    perform bj.invalid_setting('maxPlayers');
  end if;
  update public.rooms
     set settings = v_settings,
         max_players = (v_settings ->> 'maxPlayers')::integer,
         password_hash = case when p ? 'password' then bj.hash_password(p) else password_hash end
   where id = v_room.id;
  perform bj.publish_state(v_room.id);
  return bj.room_snapshot(v_room.id, v_uid);
end
$$;

-- Saved sets (BJ-203) need Pro, which unlocks every season, so they need no seasonal check.

call bj.lockdown();
