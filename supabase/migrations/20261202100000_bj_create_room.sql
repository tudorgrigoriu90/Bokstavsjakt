-- BJ-150 · create_room: settings validation (free/Pro limits, custom categories, packs), unique
-- room code, hashed password, rate limit, and the RoomSnapshot builder shared by every room RPC.

-- Avatars are "av01" … "av28" (packages/content, BJ-132).
alter table public.profiles alter column avatar set default 'av01';

-- The built-in category library (packages/content, BJ-200). Rooms store library ids; the server
-- takes names and dictionaries from here, so a client cannot disguise a custom category as a
-- library one to get past the free limit. tests/create-room.test.ts checks parity with the
-- content package. pack_id is set for paid pack categories (FR-063).
create table public.category_library (
  lang text not null references public.languages (code),
  id text not null,
  name text not null check (char_length(name) between 2 and 30),
  dict text,
  pack_id text references public.packs (id),
  primary key (lang, id)
);

insert into public.category_library (lang, id, name, dict) values
  ('sv', 'klassiker.stad', 'Stad', 'stad'),
  ('sv', 'klassiker.land', 'Land', 'land'),
  ('sv', 'klassiker.flod-sjo', 'Flod eller sjö', 'vatten'),
  ('sv', 'klassiker.djur', 'Djur', 'djur'),
  ('sv', 'klassiker.vaxt', 'Växt', 'vaxt'),
  ('sv', 'klassiker.fornamn', 'Förnamn', 'fornamn'),
  ('sv', 'klassiker.yrke', 'Yrke', 'yrke'),
  ('sv', 'klassiker.sak', 'Sak', null),
  ('sv', 'klassiker.efternamn', 'Efternamn', null),
  ('sv', 'klassiker.kand-person', 'Känd person', null),
  ('sv', 'klassiker.farg', 'Färg', 'farg'),
  ('sv', 'klassiker.kroppsdel', 'Kroppsdel', 'kroppsdel'),
  ('sv', 'klassiker.instrument', 'Musikinstrument', 'instrument'),
  ('sv', 'klassiker.fordon', 'Fordon', 'fordon'),
  ('sv', 'sverige.svensk-stad', 'Svensk stad eller ort', 'svensk-ort'),
  ('sv', 'sverige.landskap', 'Landskap', 'landskap'),
  ('sv', 'sverige.kommun', 'Kommun', 'kommun'),
  ('sv', 'sverige.lan', 'Län', 'lan'),
  ('sv', 'sverige.svensk-kandis', 'Svensk kändis', null),
  ('sv', 'sverige.svensk-matratt', 'Svensk maträtt', 'matratt'),
  ('sv', 'sverige.fikabrod', 'Fikabröd', 'bakverk'),
  ('sv', 'sverige.svensk-artist', 'Svensk artist', null),
  ('sv', 'sverige.svensk-o', 'Ö i Sverige', null),
  ('sv', 'sverige.svenskt-vatten', 'Svensk sjö eller å', 'vatten'),
  ('sv', 'sverige.svenskt-foretag', 'Svenskt företag', null),
  ('sv', 'sverige.svensk-film', 'Svensk film', null),
  ('sv', 'sverige.hogtid', 'Svensk tradition eller högtid', null),
  ('sv', 'sverige.sevardhet', 'Sevärdhet i Sverige', null),
  ('sv', 'sverige.uppfinning', 'Svensk uppfinning', null),
  ('sv', 'sverige.svenskt-efternamn', 'Svenskt efternamn', null),
  ('sv', 'sverige.gatunamn', 'Gatunamn', null),
  ('sv', 'sverige.dialektord', 'Dialektord', null),
  ('sv', 'mat.frukt', 'Frukt', 'frukt'),
  ('sv', 'mat.gronsak', 'Grönsak', 'gronsak'),
  ('sv', 'mat.matratt', 'Maträtt', 'matratt'),
  ('sv', 'mat.dryck', 'Dryck', 'dryck'),
  ('sv', 'mat.godis', 'Godis', null),
  ('sv', 'mat.krydda', 'Krydda eller ört', 'krydda'),
  ('sv', 'mat.ost', 'Ost', null),
  ('sv', 'mat.bar', 'Bär', 'bar'),
  ('sv', 'mat.bakverk', 'Bakverk', 'bakverk'),
  ('sv', 'mat.efterratt', 'Efterrätt', null),
  ('sv', 'mat.pasta', 'Pastasort', null),
  ('sv', 'mat.frukost', 'Frukostmat', null),
  ('sv', 'mat.palagg', 'Smörgåspålägg', null),
  ('sv', 'mat.glass', 'Glassmak', null),
  ('sv', 'mat.not-fro', 'Nöt eller frö', null),
  ('sv', 'mat.restaurang', 'Restaurang eller kafé', null),
  ('sv', 'mat.soppa', 'Soppa', null),
  ('sv', 'mat.italiensk', 'Italiensk mat', null),
  ('sv', 'mat.sas', 'Sås eller dipp', null),
  ('sv', 'mat.brod', 'Brödsort', null),
  ('sv', 'mat.drink', 'Drink eller cocktail', null),
  ('sv', 'kultur.film', 'Film', null),
  ('sv', 'kultur.tv-serie', 'TV-serie', null),
  ('sv', 'kultur.lat', 'Låt', null),
  ('sv', 'kultur.bok', 'Bok', null),
  ('sv', 'kultur.artist-band', 'Artist eller band', null),
  ('sv', 'kultur.seriefigur', 'Seriefigur', null),
  ('sv', 'kultur.forfattare', 'Författare', null),
  ('sv', 'kultur.skadespelare', 'Skådespelare', null),
  ('sv', 'kultur.sagofigur', 'Sagofigur', null),
  ('sv', 'kultur.konstnar', 'Konstnär', null),
  ('sv', 'kultur.dataspel', 'Dataspel', null),
  ('sv', 'kultur.sallskapsspel', 'Brädspel eller sällskapsspel', null),
  ('sv', 'kultur.superhjalte', 'Superhjälte', null),
  ('sv', 'kultur.musikgenre', 'Musikgenre', null),
  ('sv', 'kultur.dans', 'Dans', null),
  ('sv', 'kultur.barnprogram', 'Barnprogram', null),
  ('sv', 'kultur.filmskurk', 'Filmskurk', null),
  ('sv', 'kultur.app', 'App eller webbplats', null),
  ('sv', 'kultur.animerad-film', 'Animerad film', null),
  ('sv', 'kultur.museum', 'Museum', null),
  ('sv', 'kultur.kompositor', 'Kompositör', null),
  ('sv', 'kultur.musikal', 'Musikal eller opera', null),
  ('sv', 'sport.sport', 'Sport', 'sport'),
  ('sv', 'sport.idrottare', 'Idrottare', null),
  ('sv', 'sport.lag', 'Lag', null),
  ('sv', 'sport.allsvenskt-lag', 'Allsvenskt lag', null),
  ('sv', 'sport.shl-lag', 'SHL-lag', null),
  ('sv', 'sport.olympisk-gren', 'Olympisk gren', null),
  ('sv', 'sport.utrustning', 'Sportutrustning', null),
  ('sv', 'sport.fotbollsspelare', 'Fotbollsspelare', null),
  ('sv', 'sport.arena', 'Arena eller stadion', null),
  ('sv', 'sport.friluftsliv', 'Friluftsaktivitet', null),
  ('sv', 'sport.vintersport', 'Vintersport', null),
  ('sv', 'sport.bollsport', 'Bollsport', null),
  ('sv', 'sport.kampsport', 'Kampsport', null),
  ('sv', 'sport.gymovning', 'Gymövning', null),
  ('sv', 'vardag.kladesplagg', 'Klädesplagg', 'klader'),
  ('sv', 'vardag.marke', 'Märke', null),
  ('sv', 'vardag.koket', 'Sak i köket', null),
  ('sv', 'vardag.badrummet', 'Sak i badrummet', null),
  ('sv', 'vardag.stranden', 'Sak att ta med till stranden', null),
  ('sv', 'vardag.mobel', 'Möbel', null),
  ('sv', 'vardag.verktyg', 'Verktyg', null),
  ('sv', 'vardag.leksak', 'Leksak', null),
  ('sv', 'vardag.skolvaskan', 'Sak i skolväskan', null),
  ('sv', 'vardag.hushallsapparat', 'Hushållsapparat', null),
  ('sv', 'vardag.butik', 'Butik eller affär', null),
  ('sv', 'vardag.sko', 'Skomodell', null),
  ('sv', 'vardag.smycke', 'Smycke eller accessoar', null),
  ('sv', 'vardag.rum', 'Rum i ett hus', null),
  ('sv', 'vardag.tradgarden', 'Sak i trädgården', null),
  ('sv', 'vardag.kontoret', 'Sak på kontoret', null),
  ('sv', 'vardag.hobby', 'Hobby', null),
  ('sv', 'vardag.bilen', 'Sak i bilen', null),
  ('sv', 'vardag.material', 'Material', null),
  ('sv', 'vardag.kylskapet', 'Sak i kylskåpet', null),
  ('sv', 'natur.fagel', 'Fågel', 'fagel'),
  ('sv', 'natur.fisk', 'Fisk', 'fisk'),
  ('sv', 'natur.insekt', 'Insekt', 'insekt'),
  ('sv', 'natur.trad', 'Träd', 'trad'),
  ('sv', 'natur.blomma', 'Blomma', 'blomma'),
  ('sv', 'natur.svamp', 'Svamp', 'svamp'),
  ('sv', 'natur.daggdjur', 'Däggdjur', 'djur'),
  ('sv', 'natur.husdjur', 'Husdjur', null),
  ('sv', 'natur.bondgard', 'Djur på bondgården', null),
  ('sv', 'natur.havsdjur', 'Havsdjur', null),
  ('sv', 'natur.berg', 'Berg eller fjäll', null),
  ('sv', 'natur.vader', 'Väder', null),
  ('sv', 'natur.sten', 'Sten eller mineral', null),
  ('sv', 'natur.himlakropp', 'Himlakropp', null),
  ('sv', 'natur.naturfenomen', 'Naturfenomen', null),
  ('sv', 'natur.kraldjur', 'Kräldjur eller groddjur', null),
  ('sv', 'natur.hundras', 'Hundras', 'hundras'),
  ('sv', 'natur.skogen', 'Djur i skogen', null),
  ('sv', 'natur.afrika', 'Djur i Afrika', null),
  ('sv', 'kluriga.sen', 'Ursäkt för att komma sent', null),
  ('sv', 'kluriga.katt', 'Sak man säger till en katt', null),
  ('sv', 'kluriga.gult', 'Något som är gult', null),
  ('sv', 'kluriga.rott', 'Något som är rött', null),
  ('sv', 'kluriga.runt', 'Något som är runt', null),
  ('sv', 'kluriga.kallt', 'Något som är kallt', null),
  ('sv', 'kluriga.mjukt', 'Något mjukt', null),
  ('sv', 'kluriga.later', 'Något som låter', null),
  ('sv', 'kluriga.rimmar-sjo', 'Ord som rimmar på sjö', null),
  ('sv', 'kluriga.superkraft', 'Superkraft', null),
  ('sv', 'kluriga.ode-o', 'Sak att ha på en öde ö', null),
  ('sv', 'kluriga.fickan', 'Något som inte ryms i fickan', null),
  ('sv', 'kluriga.julklapp', 'Dålig julklapp', null),
  ('sv', 'kluriga.luktar-gott', 'Något som luktar gott', null),
  ('sv', 'kluriga.luktar-illa', 'Något som luktar illa', null),
  ('sv', 'kluriga.husdjursnamn', 'Namn på ett husdjur', null),
  ('sv', 'kluriga.langt-ord', 'Ord med minst tio bokstäver', null),
  ('sv', 'kluriga.radd', 'Något man kan vara rädd för', null),
  ('sv', 'kluriga.fira', 'Anledning att fira', null),
  ('sv', 'kluriga.samla', 'Något man samlar på', null),
  ('sv', 'kluriga.slott', 'Sak i ett slott', null),
  ('sv', 'kluriga.magiskt', 'Något magiskt', null),
  ('sv', 'kluriga.smeknamn', 'Smeknamn', null),
  ('sv', 'kluriga.ljudord', 'Ljudhärmande ord', null),
  ('sv', 'kluriga.hjul', 'Något med hjul', null),
  ('sv', 'kluriga.skort', 'Något som går sönder lätt', null),
  ('sv', 'kluriga.dejt', 'Något man säger på en dejt', null),
  ('sv', 'skola.grundamne', 'Grundämne', 'grundamne'),
  ('sv', 'skola.huvudstad', 'Huvudstad', 'huvudstad'),
  ('sv', 'skola.engelskt-verb', 'Engelskt verb', null),
  ('sv', 'skola.engelskt-substantiv', 'Engelskt substantiv', null),
  ('sv', 'skola.historisk-person', 'Historisk person', null),
  ('sv', 'skola.historisk-handelse', 'Historisk händelse', null),
  ('sv', 'skola.geometrisk-form', 'Geometrisk form', null),
  ('sv', 'skola.skolamne', 'Skolämne', null),
  ('sv', 'skola.forskare', 'Uppfinnare eller forskare', null),
  ('sv', 'skola.sprak', 'Språk', 'sprak'),
  ('sv', 'skola.gud', 'Gud eller gudinna', null),
  ('sv', 'skola.organ', 'Organ i kroppen', null),
  ('sv', 'skola.matteord', 'Matteord', null),
  ('sv', 'skola.kung', 'Kung eller drottning', null),
  ('sv', 'skola.varldsdel-hav', 'Världsdel eller hav', null);

-- The 8 classic categories a new room starts with (PRD §6.2, content DEFAULT_CATEGORY_IDS).
insert into public.app_config (key, value) values
  ('default_categories', '["klassiker.stad", "klassiker.land", "klassiker.flod-sjo", "klassiker.djur",
    "klassiker.vaxt", "klassiker.fornamn", "klassiker.yrke", "klassiker.sak"]'),
  ('room_timing', '{"letterRevealSeconds": 3, "graceSeconds": 3, "roundResultsSeconds": 15,
    "hostTimeoutSeconds": 30, "reconnectSeconds": 300, "idleCloseSeconds": 1800}')
on conflict (key) do nothing;

-- ISO-8601 UTC with milliseconds, as docs/API.md requires.
create or replace function bj.iso(p_t timestamptz) returns text
language sql immutable
set search_path = ''
as $$
  select pg_catalog.to_char(p_t at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
$$;

-- Increments a usage_daily counter for today (free-tier dashboard, NFR-SCALE-3).
create or replace function bj.bump_usage(p_column text) returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_column not in ('rooms_created', 'games_started', 'rounds_completed') then
    perform bj.raise('invalid_payload', pg_catalog.jsonb_build_object('usage', p_column));
  end if;
  execute pg_catalog.format(
    'insert into public.usage_daily (date, %1$I) values ($1, 1)
     on conflict (date) do update set %1$I = public.usage_daily.%1$I + 1', p_column)
    using (bj.now() at time zone 'Europe/Stockholm')::date;
end
$$;

-- A library category as stored in rooms: { id, name, custom: false, dict }.
create or replace function bj.library_category(p_id text, p_lang text default 'sv') returns jsonb
language sql stable
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object('id', id, 'name', name, 'custom', false, 'dict', dict)
    from public.category_library where lang = p_lang and id = p_id
$$;

create or replace function bj.default_settings(p_lang text default 'sv') returns jsonb
language sql stable
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'language', p_lang,
    'maxPlayers', 10,
    'rounds', 5,
    'timePreset', 'normal',
    'stopRule', 'all_filled',
    'letters', (select pg_catalog.to_jsonb(default_pool) from public.languages where code = p_lang),
    'categories', (
      select pg_catalog.jsonb_agg(bj.library_category(c #>> '{}', p_lang) order by o)
        from public.app_config, pg_catalog.jsonb_array_elements(value) with ordinality e (c, o)
       where key = 'default_categories'),
    'reviewTimer', 20,
    'hostOverride', false,
    'chatMode', 'phrases',
    'soleSurvivorBonus', false,
    'lateJoinScore', 'zero')
$$;

create or replace function bj.invalid_setting(p_field text) returns void
language sql
set search_path = ''
as $$
  select bj.raise('invalid_settings', pg_catalog.jsonb_build_object('field', p_field))
$$;

-- Answering time per preset (PRD §6.3).
create or replace function bj.preset_seconds(p_preset text) returns integer
language sql immutable
set search_path = ''
as $$
  select case p_preset
    when 'snabb' then 60 when 'normal' then 90 when 'lugn' then 120 when 'mycket_lugn' then 180
  end
$$;

-- True when j is a JSON integer in [lo, hi].
create or replace function bj.json_int_in(j jsonb, lo integer, hi integer) returns boolean
language sql immutable
set search_path = ''
as $$
  select coalesce(pg_catalog.jsonb_typeof(j) = 'number' and (j #>> '{}')::numeric % 1 = 0
                  and (j #>> '{}')::numeric between lo and hi, false)
$$;

-- True when j is a JSON string contained in p_values.
create or replace function bj.json_str_in(j jsonb, p_values text[]) returns boolean
language sql immutable
set search_path = ''
as $$
  select coalesce(pg_catalog.jsonb_typeof(j) = 'string' and (j #>> '{}') = any (p_values), false)
$$;

-- "Unique case-insensitively" key of a category name: NFC, whitespace collapsed, trimmed,
-- lower-cased (game-core categoryNameKey).
create or replace function bj.category_name_key(p_name text) returns text
language sql immutable
set search_path = ''
as $$
  select pg_catalog.lower(pg_catalog.btrim(pg_catalog.regexp_replace(
    pg_catalog.normalize(p_name, 'NFC') collate "und-x-icu", '[[:space:]]+', ' ', 'g')))
$$;

-- Pure settings check, identical to game-core's validateSettings (pinned by settings.json):
-- p_ctx = { isPro, ownedPacks, allPacks?, categoryPacks? }. Returns { ok: true } or the first
-- problem in field order as { ok: false, code, path }.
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
  if not bj.json_str_in(s -> 'stopRule', array['all_filled', 'half_filled', 'time_only']) then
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

-- Validates room settings for host p_host (FR-020) and returns them in canonical form:
-- 1. shape: an object with only RoomSettings keys and category objects with only
--    { id, name, custom, dict } (invalid_settings { field });
-- 2. missing keys take the defaults; library categories (custom = false) must exist in
--    category_library and take its name and dict (so custom categories cannot pose as library
--    ones); custom categories are stored with id null and dict null;
-- 3. bj.check_settings with the host's entitlements (same rules as game-core);
-- 4. profanity in custom category names.
-- Errors: invalid_settings, pro_required, custom_category_limit, pack_required, profanity, each
-- with detail { field }.
create or replace function bj.validate_settings(p_settings jsonb, p_host uuid) returns jsonb
language plpgsql stable
set search_path = ''
as $$
declare
  s jsonb;
  v_lang text;
  v_cat jsonb;
  v_lib jsonb;
  v_out jsonb := '[]';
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

  v_check := bj.check_settings(s, pg_catalog.jsonb_build_object(
    'isPro', bj.has_pro(p_host),
    'ownedPacks', pg_catalog.to_jsonb(bj.owned_packs(p_host)),
    'categoryPacks', (select coalesce(pg_catalog.jsonb_object_agg(id, pack_id), '{}')
                        from public.category_library where lang = v_lang and pack_id is not null)));
  if not (v_check -> 'ok')::boolean then
    perform bj.raise(v_check ->> 'code', pg_catalog.jsonb_build_object('field', v_check ->> 'path'));
  end if;

  v_out := '[]';
  for v_cat, i in select e, (o - 1)::integer
                    from pg_catalog.jsonb_array_elements(s -> 'categories') with ordinality x (e, o) loop
    if (v_cat -> 'custom')::boolean then
      if bj.contains_profanity(v_cat ->> 'name') then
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

-- Room password (FR-020): absent/null = none; otherwise a 4–12 character string, stored as bcrypt.
create or replace function bj.hash_password(p jsonb) returns text
language plpgsql volatile
set search_path = ''
as $$
declare
  v text;
begin
  if p -> 'password' is null or pg_catalog.jsonb_typeof(p -> 'password') = 'null' then
    return null;
  end if;
  if pg_catalog.jsonb_typeof(p -> 'password') <> 'string' then
    perform bj.invalid_setting('password');
  end if;
  v := p ->> 'password';
  if pg_catalog.char_length(v) not between 4 and 12 then
    perform bj.invalid_setting('password');
  end if;
  return extensions.crypt(v, extensions.gen_salt('bf'));
end
$$;

-- A uniform random integer in [0, n) from pgcrypto's CSPRNG (rejection sampling, no modulo bias).
create or replace function bj.random_int(p_n integer) returns integer
language plpgsql volatile
set search_path = ''
as $$
declare
  v_limit bigint;
  v bigint;
begin
  if p_n < 1 then
    perform bj.raise('invalid_payload', '{"reason": "random_int range"}');
  end if;
  v_limit := (4294967296 / p_n) * p_n;
  loop
    v := ('x' || pg_catalog.encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint;
    if v < v_limit then
      return (v % p_n)::integer;
    end if;
  end loop;
end
$$;

-- 6 characters from the 31-character unambiguous alphabet (FR-021).
create or replace function bj.generate_room_code() returns text
language sql volatile
set search_path = ''
as $$
  select pg_catalog.string_agg(
    pg_catalog.substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', bj.random_int(31) + 1, 1), '')
    from pg_catalog.generate_series(1, 6)
$$;

-- PlayerView[] of a room's present players, longest-present first.
create or replace function bj.player_views(p_room_id uuid) returns jsonb
language sql stable
set search_path = ''
as $$
  with last_round as (
    select id from public.rounds
     where room_id = p_room_id and state = 'DONE' order by number desc limit 1
  )
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'userId', rp.user_id,
      'nickname', rp.nickname,
      'avatar', rp.avatar,
      'isHost', rp.user_id = r.host_id,
      'showProBadge', coalesce(p.show_pro_badge, false) and bj.has_pro(rp.user_id),
      'isConnected', rp.last_seen_at > bj.now() - pg_catalog.make_interval(
        secs => bj.config_int('room_timing', 'hostTimeoutSeconds', 30)),
      'scoreTotal', rp.score_total,
      'joinedAt', bj.iso(rp.joined_at),
      'lastRoundPoints', (
        select sum(a.points)::integer from public.answers a
         where a.round_id = (select id from last_round) and a.user_id = rp.user_id)
    ) order by rp.joined_at, rp.user_id), '[]')
    from public.room_players rp
    join public.rooms r on r.id = rp.room_id
    left join public.profiles p on p.id = rp.user_id
   where rp.room_id = p_room_id and rp.left_at is null
$$;

-- RoundView of the room's current round (null in LOBBY/CLOSED or before the first round).
create or replace function bj.round_view(p_room_id uuid) returns jsonb
language sql stable
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
      'id', rd.id,
      'number', rd.number,
      'letter', rd.letter,
      'categories', rd.categories,
      'startedAt', bj.iso(rd.started_at),
      'deadlineAt', bj.iso(rd.deadline_at),
      'stoppedBy', rd.stopped_by,
      'graceUntil', bj.iso(rd.grace_until),
      'reviewCategoryIndex', rd.review_category_index,
      'reviewDeadlineAt', bj.iso(rd.review_deadline_at),
      'reviewDoneCount', (
        select count(*)::integer from public.review_done d
         where d.round_id = rd.id and d.category_index = rd.review_category_index
           and d.user_id in (select e.user_id from public.room_players e
                              where e.room_id = rd.room_id and e.left_at is null
                                and e.user_id = any (rd.participants))),
      'eligibleReviewers', (
        select count(*)::integer from public.room_players e
         where e.room_id = rd.room_id and e.left_at is null and e.user_id = any (rd.participants)))
    from public.rooms r
    join public.rounds rd on rd.room_id = r.id and rd.number = r.current_round
   where r.id = p_room_id and r.state not in ('LOBBY', 'CLOSED')
$$;

-- RoundResult[] (filled in ROUND_RESULTS and GAME_OVER; extended by BJ-182).
create or replace function bj.round_results(p_room_id uuid) returns jsonb
language sql stable
set search_path = ''
as $$
  select null::jsonb
$$;

-- RoomSnapshot minus `me` (docs/API.md §2): the payload of `state_changed` broadcasts.
create or replace function bj.room_public_snapshot(p_room_id uuid) returns jsonb
language sql stable
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
      'protocolVersion', 1,
      'serverNow', bj.iso(bj.now()),
      'room', pg_catalog.jsonb_build_object(
        'id', r.id,
        'code', r.code,
        'hostId', r.host_id,
        'state', r.state,
        'stateVersion', r.state_version,
        'settings', r.settings,
        'hasPassword', r.password_hash is not null,
        'currentRound', r.current_round,
        'totalRounds', (r.settings ->> 'rounds')::integer,
        'deadlineAt', bj.iso(r.deadline_at),
        'hostIsPro', bj.has_pro(r.host_id)),
      'players', bj.player_views(r.id),
      'round', bj.round_view(r.id),
      'results', case when r.state in ('ROUND_RESULTS', 'GAME_OVER') then bj.round_results(r.id) end)
    from public.rooms r where r.id = p_room_id
$$;

-- The full RoomSnapshot for user p_uid (adds `me`).
create or replace function bj.room_snapshot(p_room_id uuid, p_uid uuid) returns jsonb
language sql stable
set search_path = ''
as $$
  select bj.room_public_snapshot(r.id) || pg_catalog.jsonb_build_object('me', pg_catalog.jsonb_build_object(
      'userId', p_uid,
      'submitted', exists (
        select 1 from public.round_submissions s join public.rounds rd on rd.id = s.round_id
         where rd.room_id = r.id and rd.number = r.current_round and s.user_id = p_uid),
      'reviewDoneForCurrent', exists (
        select 1 from public.review_done d join public.rounds rd on rd.id = d.round_id
         where rd.room_id = r.id and rd.number = r.current_round
           and d.category_index = rd.review_category_index and d.user_id = p_uid),
      'isHost', r.host_id = p_uid))
    from public.rooms r where r.id = p_room_id
$$;

-------------------------------------------------------------------------------------------------
-- RPC: create_room({ settings, password? }) → RoomSnapshot
-------------------------------------------------------------------------------------------------
create or replace function public.create_room(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_profile public.profiles;
  v_settings jsonb;
  v_hash text;
  v_room_id uuid;
  v_attempt integer := 0;
begin
  perform bj.check_payload(p, array['settings', 'password'], array['settings']);
  v_profile := bj.ensure_profile_row(v_uid);
  perform bj.check_not_banned(v_uid);
  v_settings := bj.validate_settings(p -> 'settings', v_uid);
  v_hash := bj.hash_password(p);
  perform bj.rate_limit_check(v_uid, 'create_room', '',
    bj.config_int('limits', 'roomCreatePerHour', 10), interval '1 hour');

  loop
    v_attempt := v_attempt + 1;
    begin
      insert into public.rooms (code, host_id, settings, password_hash, max_players, created_at,
                                last_activity_at)
      values (bj.generate_room_code(), v_uid, v_settings, v_hash, (v_settings ->> 'maxPlayers')::integer,
              bj.now(), bj.now())
      returning id into v_room_id;
      exit;
    exception when unique_violation then
      -- Code already used by an open room: draw again (31^6 ≈ 887M codes, so this is rare).
      if v_attempt >= 10 then
        raise;
      end if;
    end;
  end loop;

  insert into public.room_players (room_id, user_id, nickname, avatar, joined_at, last_seen_at)
  values (v_room_id, v_uid, v_profile.nickname, v_profile.avatar, bj.now(), bj.now());
  perform bj.rate_limit_record(v_uid, 'create_room');
  perform bj.bump_usage('rooms_created');
  return bj.room_snapshot(v_room_id, v_uid);
end
$$;

call bj.lockdown();
