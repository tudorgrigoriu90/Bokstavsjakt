-- BJ-356 · Romanian rooms on the server (OQ-69, OQ-70). The room code is already keyed by the
-- room language (letters, normalisation, duplicates, dictionary hits, chat masking); this adds:
-- * the Romanian category library, generated from packages/content (tests/romanian-rooms.test.ts
--   checks parity), so a Romanian room takes names and dictionaries from it and a Swedish id is
--   rejected there (and vice versa);
-- * per-language default categories (app_config default_categories_<lang>; sv keeps its key);
-- * custom category names are checked with the room language's profanity market, so "Fag"
--   (beech) is fine in a Romanian room while the English term still applies in Swedish rooms.

insert into public.category_library (lang, id, name, dict) values
  ('ro', 'klassiker.animal', 'Animal', 'djur'),
  ('ro', 'klassiker.culoare', 'Culoare', 'farg'),
  ('ro', 'klassiker.meserie', 'Meserie', 'yrke'),
  ('ro', 'klassiker.nume-familie', 'Nume de familie', null),
  ('ro', 'klassiker.obiect', 'Obiect', null),
  ('ro', 'klassiker.oras', 'Oraș', 'stad'),
  ('ro', 'klassiker.planta', 'Plantă', 'vaxt'),
  ('ro', 'klassiker.prenume', 'Prenume', 'fornamn'),
  ('ro', 'klassiker.rau-lac', 'Râu sau lac', 'vatten'),
  ('ro', 'klassiker.tara', 'Țară', 'land'),
  ('ro', 'kluriga.ceva-rece', 'Ceva rece', null),
  ('ro', 'kluriga.ceva-rosu', 'Ceva roșu', null),
  ('ro', 'kluriga.ceva-rotund', 'Ceva rotund', null),
  ('ro', 'kluriga.ceva-zgomotos', 'Ceva zgomotos', null),
  ('ro', 'kluriga.cuvant-lung', 'Cuvânt lung', null),
  ('ro', 'kluriga.in-rucsac', 'Ceva din rucsac', null),
  ('ro', 'kluriga.scuza', 'Scuză pentru întârziere', null),
  ('ro', 'kluriga.superputere', 'Superputere', null),
  ('ro', 'kluriga.vin', 'Vin sau băutură tare', null),
  ('ro', 'kultur.cantec', 'Cântec', null),
  ('ro', 'kultur.carte', 'Titlu de carte', null),
  ('ro', 'kultur.dans', 'Dans', null),
  ('ro', 'kultur.film', 'Film', null),
  ('ro', 'kultur.instrument', 'Instrument muzical', 'instrument'),
  ('ro', 'kultur.personaj', 'Personaj de poveste', null),
  ('ro', 'kultur.scriitor', 'Scriitor', null),
  ('ro', 'kultur.serial', 'Serial TV', null),
  ('ro', 'mat.bautura', 'Băutură', 'dryck'),
  ('ro', 'mat.branza', 'Brânză', null),
  ('ro', 'mat.condiment', 'Condiment', 'krydda'),
  ('ro', 'mat.desert', 'Desert', null),
  ('ro', 'mat.fel-principal', 'Fel principal', null),
  ('ro', 'mat.fruct', 'Fruct', 'frukt'),
  ('ro', 'mat.ingredient', 'Ingredient de prăjitură', null),
  ('ro', 'mat.leguma', 'Legumă', 'gronsak'),
  ('ro', 'natur.ciuperca', 'Ciupercă', 'svamp'),
  ('ro', 'natur.copac', 'Copac', 'trad'),
  ('ro', 'natur.floare', 'Floare', 'blomma'),
  ('ro', 'natur.insecta', 'Insectă', 'insekt'),
  ('ro', 'natur.mineral', 'Piatră sau mineral', null),
  ('ro', 'natur.pasare', 'Pasăre', 'fagel'),
  ('ro', 'natur.peste', 'Pește', 'fisk'),
  ('ro', 'natur.vreme', 'Fenomen meteo', null),
  ('ro', 'sport.echipa', 'Echipă de fotbal', null),
  ('ro', 'sport.echipament', 'Echipament sportiv', null),
  ('ro', 'sport.joc', 'Joc de societate', null),
  ('ro', 'sport.olimpic', 'Probă olimpică', null),
  ('ro', 'sport.sport', 'Sport', 'sport'),
  ('ro', 'sport.sport-iarna', 'Sport de iarnă', null),
  ('ro', 'sport.sportiv', 'Sportiv celebru', null),
  ('ro', 'sport.stadion', 'Stadion sau arenă', null),
  ('ro', 'sverige.judet', 'Județ', 'judet'),
  ('ro', 'sverige.mancare-romaneasca', 'Mâncare românească', null),
  ('ro', 'sverige.munte', 'Munte sau masiv', null),
  ('ro', 'sverige.oras-romanesc', 'Oraș din România', 'rumansk-ort'),
  ('ro', 'sverige.rau-romanesc', 'Râu din România', null),
  ('ro', 'sverige.regiune', 'Regiune istorică', null),
  ('ro', 'sverige.roman-celebru', 'Român celebru', null),
  ('ro', 'sverige.traditie', 'Tradiție sau obicei', null),
  ('ro', 'vardag.bucatarie', 'Obiect din bucătărie', null),
  ('ro', 'vardag.haina', 'Haină', 'klader'),
  ('ro', 'vardag.jucarie', 'Jucărie', null),
  ('ro', 'vardag.magazin', 'Magazin', null),
  ('ro', 'vardag.mobila', 'Mobilă', null),
  ('ro', 'vardag.parte-corp', 'Parte a corpului', 'kroppsdel'),
  ('ro', 'vardag.scoala', 'Lucru de la școală', null),
  ('ro', 'vardag.vehicul', 'Vehicul', 'fordon');

insert into public.app_config (key, value) values
  ('default_categories_ro', '["klassiker.oras", "klassiker.tara", "klassiker.rau-lac", "klassiker.animal", "klassiker.planta", "klassiker.prenume", "klassiker.meserie", "klassiker.obiect"]')
on conflict (key) do update set value = excluded.value;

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
       where key = case p_lang when 'sv' then 'default_categories'
                                else 'default_categories_' || p_lang end),
    'reviewTimer', 20,
    'hostOverride', false,
    'chatMode', 'phrases',
    'soleSurvivorBonus', false,
    'lateJoinScore', 'zero')
$$;

-- As in BJ-202 (20261204100000), with the custom-name profanity check in the room language.
create or replace function bj.validate_room_settings(p_settings jsonb, p_host uuid, p_current jsonb)
returns jsonb
language plpgsql stable
set search_path = ''
as $$
declare
  s jsonb;
  v_lang text;
  v_cat jsonb;
  v_lib jsonb;
  v_out jsonb := '[]';
  v_ctx jsonb;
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

  v_ctx := pg_catalog.jsonb_build_object(
    'isPro', bj.has_pro(p_host),
    'ownedPacks', pg_catalog.to_jsonb(bj.owned_packs(p_host)),
    'categoryPacks', (select coalesce(pg_catalog.jsonb_object_agg(id, pack_id), '{}')
                        from public.category_library where lang = v_lang and pack_id is not null));
  v_check := bj.check_settings(s, v_ctx);
  if v_check ->> 'code' in ('custom_category_limit', 'pack_required') and p_current is not null
     and s -> 'categories' = p_current -> 'categories' then
    -- OQ-19: unchanged categories stay. Fields before `categories` (maxPlayers) already passed
    -- with the real entitlements, so lifting only the category rules is exact.
    v_check := bj.check_settings(s, v_ctx || '{"isPro": true, "allPacks": true}');
  end if;
  if not (v_check -> 'ok')::boolean then
    perform bj.raise(v_check ->> 'code', pg_catalog.jsonb_build_object('field', v_check ->> 'path')
      || case when v_check ->> 'code' = 'custom_category_limit'
              then '{"limit": 3}'::jsonb -- game-core FREE_CUSTOM_CATEGORY_LIMIT
              else '{}' end);
  end if;

  v_out := '[]';
  for v_cat, i in select e, (o - 1)::integer
                    from pg_catalog.jsonb_array_elements(s -> 'categories') with ordinality x (e, o) loop
    if (v_cat -> 'custom')::boolean then
      if exists (select 1 from public.category_library
                  where lang = v_lang and bj.category_name_key(name) = bj.category_name_key(v_cat ->> 'name')) then
        perform bj.invalid_setting(pg_catalog.format('categories.%s.name', i));
      end if;
      if bj.is_profane(v_cat ->> 'name', v_lang) then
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

call bj.lockdown();
