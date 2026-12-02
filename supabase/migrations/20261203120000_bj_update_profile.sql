-- BJ-131 · update_profile: nickname (sanitised, 2–16, profanity-filtered), avatar id from the
-- content avatar set, 13+ confirmation, Pro badge opt-out and schema-checked synced settings.

-- The caller's own Profile (docs/API.md §2), now with createdAt as packages/protocol requires.
create or replace function bj.profile_json(p_uid uuid) returns jsonb
language sql stable
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
      'userId', id,
      'nickname', nickname,
      'avatar', avatar,
      'ageConfirmed', age_confirmed,
      'showProBadge', show_pro_badge,
      'settings', settings,
      'createdAt', bj.iso(created_at))
    from public.profiles where id = p_uid
$$;

-- Content ids the server validates against (packages/content; tests/profile.test.ts checks
-- parity): avatars (BJ-132), quick phrases (BJ-220) and reaction emoji (FR-081).
insert into public.app_config (key, value) values
  ('avatars', '["av01", "av02", "av03", "av04", "av05", "av06", "av07", "av08", "av09", "av10",
    "av11", "av12", "av13", "av14", "av15", "av16", "av17", "av18", "av19", "av20", "av21", "av22",
    "av23", "av24", "av25", "av26", "av27", "av28"]'),
  ('quick_phrases', '["hej", "lycka-till", "snyggt", "bra-ord", "raknas-inte", "hur-tankte-du",
    "sa-nara", "svar-bokstav", "kom-inte-pa", "skynda", "vanta", "klar", "haha", "imponerande",
    "tjuvkik", "forlat", "grattis", "bra-spelat", "revansch", "en-runda-till", "kort-paus", "tack",
    "hej-da", "kul"]'),
  ('reaction_emoji', '["👏", "😂", "😮", "🔥", "❤️", "🙈", "🤔", "🎉"]')
on conflict (key) do update set value = excluded.value;

-- True when p_value is listed in the app_config array p_key.
create or replace function bj.config_has(p_key text, p_value text) returns boolean
language sql stable
set search_path = ''
as $$
  select coalesce((select value ? p_value from public.app_config where key = p_key), false)
$$;

-- Nickname as stored (FR-002): NFC, whitespace runs → one space, trimmed. Null when it is not
-- 2–16 characters or contains control/format characters (→ invalid_nickname).
create or replace function bj.sanitize_nickname(p_raw text) returns text
language sql immutable
set search_path = ''
as $$
  select case when pg_catalog.char_length(v) between 2 and 16
                   and v !~ '[[:cntrl:]​-‏ -‮⁠-⁤﻿]' then v end
    from (select pg_catalog.btrim(pg_catalog.regexp_replace(
                   pg_catalog.normalize(p_raw, 'NFC') collate "und-x-icu", '[[:space:]]+', ' ', 'g')) as v) s
$$;

-- Synced profile settings (docs/API.md / packages/protocol ProfileSettings). Unknown keys and wrong types →
-- invalid_payload { unknownKey | badType: "settings.<key>" }. JSON null removes a key.
create or replace function bj.check_profile_settings(s jsonb) returns void
language plpgsql immutable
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
    if v_key not in ('uiLanguage', 'sound', 'music', 'haptics', 'analyticsConsent', 'chatDefault',
                     'reminderTime') then
      perform bj.raise('invalid_payload',
        pg_catalog.jsonb_build_object('unknownKey', 'settings.' || v_key));
    end if;
    v_ok := pg_catalog.jsonb_typeof(v) = 'null' or case v_key
      when 'uiLanguage' then bj.json_str_in(v, array['sv', 'en'])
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

-------------------------------------------------------------------------------------------------
-- RPC: update_profile({ nickname?, avatar?, ageConfirmed?, showProBadge?, settings? }) → Profile
-- Only the caller's own row; absent keys stay unchanged; settings are merged key by key.
-------------------------------------------------------------------------------------------------
create or replace function public.update_profile(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_raw text;
  v_nickname text;
  v_avatar text;
  v_age boolean;
  v_badge boolean;
  v_settings jsonb;
begin
  perform bj.check_payload(p, array['nickname', 'avatar', 'ageConfirmed', 'showProBadge', 'settings']);
  v_raw := bj.p_text(p, 'nickname');
  v_avatar := bj.p_text(p, 'avatar');
  v_age := bj.p_bool(p, 'ageConfirmed');
  v_badge := bj.p_bool(p, 'showProBadge');
  if p ? 'settings' and pg_catalog.jsonb_typeof(p -> 'settings') <> 'null' then
    v_settings := p -> 'settings';
    perform bj.check_profile_settings(v_settings);
  end if;

  if v_raw is not null then
    v_nickname := bj.sanitize_nickname(v_raw);
    if v_nickname is null then
      perform bj.raise('invalid_nickname', '{"field": "nickname"}');
    end if;
    if bj.contains_profanity(v_nickname) then
      perform bj.raise('profanity', '{"field": "nickname"}');
    end if;
  end if;
  if v_avatar is not null and not bj.config_has('avatars', v_avatar) then
    perform bj.raise('invalid_avatar', '{"field": "avatar"}');
  end if;

  perform bj.ensure_profile_row(v_uid);
  update public.profiles set
    nickname = coalesce(v_nickname, nickname),
    avatar = coalesce(v_avatar, avatar),
    age_confirmed = coalesce(v_age, age_confirmed),
    show_pro_badge = coalesce(v_badge, show_pro_badge),
    settings = case when v_settings is null then settings
                    else pg_catalog.jsonb_strip_nulls(settings || v_settings) end,
    updated_at = bj.now()
  where id = v_uid;
  return bj.profile_json(v_uid);
end
$$;

call bj.lockdown();
