-- BJ-425 · Country registry for more than two countries, part 1 of 4: the tables (OQ-95, OQ-96).
--
-- public.languages becomes the server's country registry: one row per country, written by
-- bj.register_language from the same JSON as packages/game-core/src/languages/<code>.json
-- (tests/countries.test.ts compares the two for every country). A country is added with one new
-- migration that calls bj.register_language and inserts its library, seasons and profanity list;
-- no function is rewritten (docs/runbooks/add-a-country.md).
--
-- public.ui_languages lists the languages text can be written in: the app languages (profile
-- uiLanguage, the language of a push) and the profanity list languages. English is one of them
-- without being a country. A country's row adds its own.
--
-- The functions that still name a country are replaced in part 4
-- (20261212090300_bj_country_registry_functions.sql), after Sweden and Romania are registered.

create table public.ui_languages (
  code text primary key check (code ~ '^[a-z]{2}$'),
  created_at timestamptz not null default now()
);

insert into public.ui_languages (code) values ('sv'), ('en'), ('ro');

alter table public.languages
  add constraint languages_code_check check (code ~ '^[a-z]{2}$'),
  -- Position in lists; the country with the lowest number is the default country.
  add column sort_order integer unique,
  -- Listed in the app by default; app_config flags "country.<code>" overrides it per build. The
  -- server accepts a disabled country, so a half-built country can be tested and data stays valid.
  add column enabled boolean not null default false,
  add column flag text,
  add column name text,
  add column name_en text,
  add column ui_language text references public.ui_languages (code),
  -- Standard-time UTC offset of time_zone; summer time follows the EU rule (checked on register).
  add column utc_offset_minutes integer,
  add column profanity_lists text[] not null default '{}',
  add column default_categories text[] not null default '{}',
  -- The first-letter rule for an answer that starts with an article (game-core
  -- LanguageDefinition.firstLetterArticle): 'either' (BJ-386) or 'next' (the next word only).
  add column first_letter_article text not null default 'either'
    check (first_letter_article in ('either', 'next')),
  -- The whole registry row as the clients have it (store listing, web pages, names, hints).
  add column definition jsonb;

alter table public.languages alter column time_zone drop default;

-- Minutes between UTC and the wall clock of a time zone at an instant.
create or replace function bj.zone_offset_minutes(p_at timestamptz, p_zone text) returns integer
language sql stable
set search_path = ''
as $$
  select (extract(epoch from (p_at at time zone p_zone) - (p_at at time zone 'UTC')) / 60)::integer
$$;

-- Adds or replaces a country from its registry JSON (the content of
-- packages/game-core/src/languages/<code>.json; `node scripts/gen-countries.mjs --sql <code>`
-- prints the call). Everything about the country row is replaced, so a changed JSON is applied by
-- a new migration with the same call. Bad data raises and leaves nothing behind.
create or replace function bj.register_language(p jsonb) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_code text := p ->> 'code';
  v_zone text := p ->> 'timeZone';
  v_offset integer;
  v_bad text;
begin
  if pg_catalog.jsonb_typeof(p) is distinct from 'object' or v_code is null
     or v_code !~ '^[a-z]{2}$' then
    raise exception 'register_language: code must be two lower-case letters';
  end if;
  select r.k into v_bad
    from (values ('locale', 'string'), ('timeZone', 'string'), ('utcOffsetMinutes', 'number'),
                 ('alphabet', 'array'), ('defaultPool', 'array'), ('neverFold', 'array'),
                 ('folding', 'object'), ('articles', 'array'), ('order', 'number'),
                 ('enabled', 'boolean'), ('flag', 'string'), ('name', 'string'),
                 ('nameEn', 'string'), ('uiLanguage', 'string'), ('profanityLists', 'array'),
                 ('defaultCategories', 'array')) r (k, t)
   where pg_catalog.jsonb_typeof(p -> r.k) is distinct from r.t
   limit 1;
  if v_bad is not null then
    raise exception 'register_language(%): "%" is missing or has the wrong type', v_code, v_bad;
  end if;
  if p ? 'firstLetterArticle' and (p ->> 'firstLetterArticle') is distinct from 'either'
     and (p ->> 'firstLetterArticle') is distinct from 'next' then
    raise exception 'register_language(%): firstLetterArticle must be "either" or "next"', v_code;
  end if;
  if (p ->> 'uiLanguage') !~ '^[a-z]{2}$' or exists (
       select 1 from pg_catalog.jsonb_array_elements_text(p -> 'profanityLists') l
        where l !~ '^[a-z]{2}$') then
    raise exception 'register_language(%): uiLanguage and profanityLists are two-letter codes', v_code;
  end if;

  -- The day of the daily challenge is computed by the clients with the EU summer-time rule from
  -- utcOffsetMinutes and by the server from the time zone: they must describe the same clock.
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = v_zone) then
    raise exception 'register_language(%): unknown time zone "%"', v_code, v_zone;
  end if;
  v_offset := (p ->> 'utcOffsetMinutes')::integer;
  if bj.zone_offset_minutes('2026-01-15 12:00:00+00', v_zone) <> v_offset
     or bj.zone_offset_minutes('2026-07-15 12:00:00+00', v_zone) <> v_offset + 60 then
    raise exception
      'register_language(%): time zone "%" is not utcOffsetMinutes % with EU summer time',
      v_code, v_zone, v_offset;
  end if;

  insert into public.ui_languages (code)
  select p ->> 'uiLanguage'
  union
  select l from pg_catalog.jsonb_array_elements_text(p -> 'profanityLists') l
  on conflict do nothing;

  insert into public.languages as l (
    code, locale, alphabet, default_pool, never_fold, articles, time_zone, sort_order, enabled,
    flag, name, name_en, ui_language, utc_offset_minutes, profanity_lists, default_categories,
    first_letter_article, definition)
  values (
    v_code, p ->> 'locale',
    array(select e from pg_catalog.jsonb_array_elements_text(p -> 'alphabet') with ordinality x (e, o) order by o),
    array(select e from pg_catalog.jsonb_array_elements_text(p -> 'defaultPool') with ordinality x (e, o) order by o),
    array(select e from pg_catalog.jsonb_array_elements_text(p -> 'neverFold') with ordinality x (e, o) order by o),
    array(select e from pg_catalog.jsonb_array_elements_text(p -> 'articles') with ordinality x (e, o) order by o),
    v_zone, (p ->> 'order')::integer, (p ->> 'enabled')::boolean, p ->> 'flag', p ->> 'name',
    p ->> 'nameEn', p ->> 'uiLanguage', v_offset,
    array(select e from pg_catalog.jsonb_array_elements_text(p -> 'profanityLists') with ordinality x (e, o) order by o),
    array(select e from pg_catalog.jsonb_array_elements_text(p -> 'defaultCategories') with ordinality x (e, o) order by o),
    coalesce(p ->> 'firstLetterArticle', 'either'), p)
  on conflict (code) do update set
    locale = excluded.locale, alphabet = excluded.alphabet, default_pool = excluded.default_pool,
    never_fold = excluded.never_fold, articles = excluded.articles,
    time_zone = excluded.time_zone, sort_order = excluded.sort_order, enabled = excluded.enabled,
    flag = excluded.flag, name = excluded.name, name_en = excluded.name_en,
    ui_language = excluded.ui_language, utc_offset_minutes = excluded.utc_offset_minutes,
    profanity_lists = excluded.profanity_lists,
    default_categories = excluded.default_categories,
    first_letter_article = excluded.first_letter_article, definition = excluded.definition;

  delete from public.language_folds where lang = v_code;
  insert into public.language_folds (lang, src, dst)
  select v_code, f.key, f.value from pg_catalog.jsonb_each_text(p -> 'folding') f;

  -- The same rules as parseCountryDefinition in game-core, as far as the server relies on them.
  if exists (select 1 from public.languages
              where code = v_code
                and (pg_catalog.cardinality(alphabet) = 0
                     or exists (select 1 from pg_catalog.unnest(alphabet) a
                                 where pg_catalog.char_length(a) <> 1)
                     or (select count(distinct a) from pg_catalog.unnest(alphabet) a)
                        <> pg_catalog.cardinality(alphabet))) then
    raise exception 'register_language(%): alphabet must be distinct single letters', v_code;
  end if;
  if bj.validate_pool(
       array(select pg_catalog.jsonb_array_elements_text(p -> 'defaultPool')), v_code) is not null then
    raise exception 'register_language(%): defaultPool must be a non-empty part of alphabet', v_code;
  end if;
  if exists (select 1 from pg_catalog.jsonb_each_text(p -> 'folding') f
              where pg_catalog.char_length(f.key) <> 1) then
    raise exception 'register_language(%): a fold is one character to a replacement', v_code;
  end if;
  -- Articles are compared with the folded answer, so they are written in folded form.
  select a into v_bad from pg_catalog.jsonb_array_elements_text(p -> 'articles') a
   where bj.normalize_keeping_article(a, v_code) <> a
   limit 1;
  if v_bad is not null then
    raise exception 'register_language(%): article "%" is not in comparison form', v_code, v_bad;
  end if;
end
$$;

call bj.lockdown();
