-- BJ-425 · Country registry, part 4 of 4: nothing on the server names a country any more
-- (protocol 22, OQ-95, OQ-96, OQ-200, OQ-201).
--
-- * The functions that compared with 'sv' / 'ro' or listed ('sv', 'en', 'ro') read
--   public.languages and public.ui_languages instead. For Sweden and Romania every answer is the
--   same as before (the existing SQL tests run unchanged).
-- * bj.default_lang() is the country with the lowest sort_order: what a payload without `lang`
--   means, and whose lists judge text that belongs to no country.
-- * Every table with per-country data has an index that starts with `lang`, so one country can be
--   exported or moved on its own later (OQ-96; tests/lang-columns.test.ts classifies every table).
-- * A profanity term may be on more than one country's list (the key was the term alone).

alter table public.languages
  alter column sort_order set not null,
  alter column flag set not null,
  alter column name set not null,
  alter column name_en set not null,
  alter column ui_language set not null,
  alter column utc_offset_minutes set not null,
  alter column definition set not null;

-- The default country: first in the registry. Used where a payload names none.
create or replace function bj.default_lang() returns text
language sql stable
set search_path = ''
as $$
  select code from public.languages order by sort_order, code limit 1
$$;

-- True when the country is listed in the apps: app_config flags "country.<code>" (remote
-- config, per build) wins over the registry's default. The server itself accepts every
-- registered country; this is for operators and health checks.
create or replace function bj.country_enabled(p_lang text) returns boolean
language sql stable
set search_path = ''
as $$
  select bj.flag('country.' || p_lang,
                 coalesce((select enabled from public.languages where code = p_lang), false))
$$;

-- A new room's settings: the default categories are the registry's list (they were app_config
-- keys named by country).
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
      select pg_catalog.jsonb_agg(bj.library_category(c, p_lang) order by o)
        from public.languages l, pg_catalog.unnest(l.default_categories) with ordinality e (c, o)
       where l.code = p_lang),
    'reviewTimer', 20,
    'hostOverride', false,
    'chatMode', 'phrases',
    'soleSurvivorBonus', false,
    'lateJoinScore', 'zero')
$$;

-- The profanity lists of a country's text: the registry's list (Sweden sv + en, Romania ro + en).
-- An unknown code (never reached: every caller has a registered country) gets the default
-- country's lists.
create or replace function bj.profanity_market(p_lang text) returns text[]
language sql stable
set search_path = ''
as $$
  select coalesce((select profanity_lists from public.languages where code = p_lang),
                  (select profanity_lists from public.languages where code = bj.default_lang()))
$$;

-- Comparison skeletons of one token, as in 20261203110000_bj_profanity.sql, normalised with the
-- default country's rules instead of naming Sweden (content `skeletons()` does the same).
create or replace function bj.profanity_skeletons(p_token text) returns text[]
language sql stable
set search_path = ''
as $$
  select array(
    select pg_catalog.regexp_replace(
             bj.normalize(pg_catalog.replace(pg_catalog.translate(p_token, '03457@$', 'oeastas'), '1', v),
                          bj.default_lang()) collate "und-x-icu",
             '[^[:alpha:]]', '', 'g')
      from pg_catalog.unnest(case when pg_catalog.strpos(p_token, '1') > 0 then array['i', 'l']
                                  else array['i'] end) with ordinality u (v, o)
     order by o)
$$;

-- Text that belongs to no country (nicknames, set names): the default country's lists.
create or replace function bj.contains_profanity(p_text text) returns boolean
language sql stable
set search_path = ''
as $$
  select bj.is_profane(p_text, bj.default_lang())
$$;

create or replace function bj.mask_profanity(p_text text) returns text
language sql stable
set search_path = ''
as $$
  select bj.mask_profanity(p_text, bj.default_lang())
$$;

-- The optional `lang` of a payload: a registered country, the default country when absent.
create or replace function bj.p_lang(p jsonb) returns text
language plpgsql stable
set search_path = ''
as $$
begin
  if not (p ? 'lang') then
    return bj.default_lang();
  end if;
  if not bj.json_str_in(p -> 'lang', array(select code from public.languages)) then
    perform bj.raise('invalid_payload', '{"field": "lang"}');
  end if;
  return p ->> 'lang';
end
$$;

-- The first-letter rule (BJ-386) with the country's article rule: 'either' accepts the letter of
-- the article or of the next word, 'next' only the next word's. Mirrors game-core
-- startsWithLetter (test-vectors/countries/qq.json has a country with 'next').
create or replace function bj.starts_with_letter(p_answer text, p_letter text, p_lang text default 'sv')
returns boolean
language sql stable
set search_path = ''
as $$
  select pg_catalog.lower(pg_catalog.normalize(p_letter, 'NFC') collate "und-x-icu") <> ''
     and (pg_catalog.lower(pg_catalog.normalize(p_letter, 'NFC') collate "und-x-icu")
            = pg_catalog.left(bj.normalize(p_answer, p_lang), 1)
          or (coalesce((select first_letter_article from public.languages where code = p_lang),
                       'either') = 'either'
              and pg_catalog.lower(pg_catalog.normalize(p_letter, 'NFC') collate "und-x-icu")
                    = pg_catalog.left(bj.normalize_keeping_article(p_answer, p_lang), 1)))
$$;

-- The calendar day of an instant in a country; an unknown code reads the default country's clock.
create or replace function bj.local_date(p_at timestamp with time zone, p_lang text) returns date
language sql stable
set search_path = ''
as $$
  select (p_at at time zone coalesce(
            (select time_zone from public.languages where code = p_lang),
            (select time_zone from public.languages where code = bj.default_lang())))::date
$$;

-- Profile settings: uiLanguage is an app language (public.ui_languages), gameLanguage a registered
-- country. Otherwise unchanged from 20261209100000_bj_romanian_rooms.sql.
create or replace function bj.check_profile_settings(s jsonb) returns void
language plpgsql stable
set search_path = ''
as $$
declare
  v_key text;
  v jsonb;
  v_ok boolean;
begin
  if pg_catalog.jsonb_typeof(s) <> 'object' then
    perform bj.raise('invalid_payload', '{"badType": "settings"}');
  end if;
  for v_key, v in select * from pg_catalog.jsonb_each(s) loop
    if v_key not in ('uiLanguage', 'gameLanguage', 'friendsLeaderboard', 'sound', 'music',
                     'haptics', 'analyticsConsent', 'chatDefault', 'reminderTime') then
      perform bj.raise('invalid_payload',
        pg_catalog.jsonb_build_object('unknownKey', 'settings.' || v_key));
    end if;
    v_ok := pg_catalog.jsonb_typeof(v) = 'null' or case v_key
      when 'uiLanguage' then bj.json_str_in(v, array(select code from public.ui_languages))
      when 'gameLanguage' then bj.json_str_in(v, array(select code from public.languages))
      when 'chatDefault' then bj.json_str_in(v, array['off', 'phrases', 'free'])
      when 'reminderTime' then pg_catalog.jsonb_typeof(v) = 'string'
                               and (v #>> '{}') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      else pg_catalog.jsonb_typeof(v) = 'boolean'
    end;
    if not v_ok then
      perform bj.raise('invalid_payload',
        pg_catalog.jsonb_build_object('badType', 'settings.' || v_key));
    end if;
  end loop;
end
$$;

-- The push is written in an app language (public.ui_languages). Otherwise unchanged from
-- 20261210170000_bj_invite_push.sql.
create or replace function public.set_push_token(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_token text;
  v_lang text;
begin
  perform bj.check_payload(p, array['token', 'lang'], '{}');
  if not p ? 'token' then -- required, but null is a value here (it opts out)
    perform bj.raise('invalid_payload', '{"missingKey": "token"}');
  end if;
  if pg_catalog.jsonb_typeof(p -> 'token') = 'null' then
    delete from public.push_tokens where user_id = v_uid;
    delete from public.push_outbox where user_id = v_uid;
    return '{"ok": true}';
  end if;
  v_token := bj.p_text(p, 'token');
  if v_token is null or v_token !~ '^(Exponent|Expo)PushToken\[[A-Za-z0-9_-]{1,200}\]$' then
    perform bj.raise('invalid_payload', '{"field": "token"}');
  end if;
  v_lang := coalesce(bj.p_text(p, 'lang'),
                     (select ui_language from public.languages where code = bj.default_lang()));
  if not exists (select 1 from public.ui_languages where code = v_lang) then -- the app language
    perform bj.raise('invalid_payload', '{"field": "lang"}');
  end if;
  perform bj.ensure_profile_row(v_uid);
  delete from public.push_tokens where token = v_token and user_id <> v_uid;
  insert into public.push_tokens (user_id, token, lang, created_at, updated_at)
  values (v_uid, v_token, v_lang, bj.now(), bj.now())
  on conflict (user_id) do update
    set token = excluded.token, lang = excluded.lang, updated_at = excluded.updated_at;
  return '{"ok": true}';
end
$$;

-- Room settings without a valid language start from the default country's defaults. Otherwise
-- unchanged from 20261211130000_bj_public_low_batch.sql.
create or replace function bj.validate_room_settings(p_settings jsonb, p_host uuid, p_current jsonb) returns jsonb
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
                 then p_settings ->> 'language' else bj.default_lang() end;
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
      -- BJ-410: a Club drop's names are reserved only once the drop is live.
      if exists (select 1 from public.category_library cl
                  where cl.lang = v_lang
                    and bj.category_name_key(cl.name) = bj.category_name_key(v_cat ->> 'name')
                    and not exists (select 1 from public.club_drops d
                                     where d.pack_id = cl.pack_id
                                       and not bj.club_drop_live(d.pack_id, bj.now()))) then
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

-- Chat is masked with the room country's lists. Otherwise unchanged from
-- 20261205160000_bj_send_chat.sql.
create or replace function public.send_chat(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_room public.rooms;
  v_text text;
  v_phrase text;
begin
  perform bj.check_payload(p, array['roomId', 'text', 'phraseId'], array['roomId']);
  v_text := bj.p_text(p, 'text');
  v_phrase := bj.p_text(p, 'phraseId');
  if (v_text is null) = (v_phrase is null) then
    perform bj.raise('invalid_payload', '{"reason": "exactly one of text and phraseId"}');
  end if;
  if v_text is not null and (pg_catalog.char_length(v_text) > 120
                             or pg_catalog.btrim(v_text) = '') then
    perform bj.raise('invalid_payload', '{"field": "text"}');
  end if;
  if v_phrase is not null and not bj.config_has('quick_phrases', v_phrase) then
    perform bj.raise('invalid_payload', '{"field": "phraseId"}');
  end if;

  v_room := bj.social_preflight(v_uid, bj.p_uuid(p, 'roomId'));
  if exists (select 1 from public.profiles where id = v_uid and chat_muted_until > bj.now()) then
    perform bj.raise('chat_muted');
  end if;
  if v_text is not null and (
       v_room.settings ->> 'chatMode' <> 'free'
       or not bj.free_text_chat_enabled()
       or not exists (select 1 from public.profiles where id = v_uid and age_confirmed)) then
    perform bj.raise('phrases_only');
  end if;
  perform bj.social_rate_limit(v_uid, v_room.id, 'chat');

  perform bj.broadcast(v_room.id, 'chat', pg_catalog.jsonb_build_object(
    'userId', v_uid,
    'text', bj.mask_profanity(v_text, coalesce(v_room.settings ->> 'language', bj.default_lang())),
    'phraseId', v_phrase,
    'sentAt', bj.iso(bj.now())));
  return '{"ok": true}';
end
$$;

-- The registry is the one source of the default categories.
delete from public.app_config where key like 'default\_categories%';

-- Profanity lists exist per list language; which lists a country uses is the registry's business.
alter table public.profanity_terms drop constraint profanity_terms_lang_check;
alter table public.profanity_terms
  add constraint profanity_terms_lang_fkey foreign key (lang) references public.ui_languages (code);
alter table public.profanity_allow drop constraint profanity_allow_lang_check;
alter table public.profanity_allow
  add constraint profanity_allow_lang_fkey foreign key (lang) references public.ui_languages (code);
-- The same word may be on several lists (it was first come, first served).
alter table public.profanity_terms drop constraint profanity_terms_pkey;
alter table public.profanity_terms add primary key (lang, term);

-- OQ-96: every per-country table points at the registry and has an index that starts with lang.
alter table public.dictionary_entries
  add constraint dictionary_entries_lang_fkey foreign key (lang) references public.languages (code);
alter table public.daily_starts
  add constraint daily_starts_lang_fkey foreign key (lang) references public.languages (code);
create index daily_streaks_lang_idx on public.daily_streaks (lang, user_id);
create index daily_streak_shields_lang_idx on public.daily_streak_shields (lang, user_id, date);
create index league_history_lang_idx on public.league_history (lang, season, user_id);
create index private_leagues_lang_idx on public.private_leagues (lang);
create index seasonal_sets_lang_idx on public.seasonal_sets (lang, id);

-- PROTOCOL_VERSION of packages/protocol (22: Lang and UiLanguage are any two-letter code; the
-- registries decide which are known). Bump together with the package.
create or replace function bj.protocol_version() returns integer
language sql immutable
set search_path = ''
as $$
  select 22
$$;

call bj.lockdown();
