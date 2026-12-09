-- BJ-354 · Romanian rooms (protocol 6, OQ-69, OQ-70).
-- * public.languages / language_folds get 'ro' from packages/game-core/src/languages/ro.json
--   (tests/rules.test.ts compares them). Romanian answers compare without diacritics, so the
--   alphabet is A–Z and the default pool drops K, Q, W, X, Y. Valid room languages are the codes
--   in public.languages, so this also lets create_room accept language 'ro'.
-- * Profile settings accept gameLanguage (the game country) and friendsLeaderboard (BJ-349).

insert into public.languages (code, locale, alphabet, default_pool, never_fold, articles) values
  ('ro', 'ro-RO',
   array['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z']::text[],
   array['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'L', 'M', 'N', 'O', 'P', 'R', 'S', 'T', 'U', 'V', 'Z']::text[],
   array[]::text[], array['un', 'o', 'the']::text[])
on conflict (code) do update set
  locale = excluded.locale, alphabet = excluded.alphabet, default_pool = excluded.default_pool,
  never_fold = excluded.never_fold, articles = excluded.articles;

delete from public.language_folds where lang = 'ro';
insert into public.language_folds (lang, src, dst) values
  ('ro', 'ă', 'a'), ('ro', 'â', 'a'), ('ro', 'î', 'i'), ('ro', 'ș', 's'), ('ro', 'ş', 's'), ('ro', 'ț', 't'),
  ('ro', 'ţ', 't'), ('ro', 'à', 'a'), ('ro', 'á', 'a'), ('ro', 'ä', 'a'), ('ro', 'å', 'a'), ('ro', 'ã', 'a'),
  ('ro', 'ā', 'a'), ('ro', 'ą', 'a'), ('ro', 'æ', 'ae'), ('ro', 'ç', 'c'), ('ro', 'ć', 'c'), ('ro', 'č', 'c'),
  ('ro', 'ď', 'd'), ('ro', 'đ', 'd'), ('ro', 'ð', 'd'), ('ro', 'è', 'e'), ('ro', 'é', 'e'), ('ro', 'ê', 'e'),
  ('ro', 'ë', 'e'), ('ro', 'ē', 'e'), ('ro', 'ė', 'e'), ('ro', 'ę', 'e'), ('ro', 'ě', 'e'), ('ro', 'ğ', 'g'),
  ('ro', 'ì', 'i'), ('ro', 'í', 'i'), ('ro', 'ï', 'i'), ('ro', 'ī', 'i'), ('ro', 'į', 'i'), ('ro', 'ı', 'i'),
  ('ro', 'ł', 'l'), ('ro', 'ľ', 'l'), ('ro', 'ĺ', 'l'), ('ro', 'ñ', 'n'), ('ro', 'ń', 'n'), ('ro', 'ň', 'n'),
  ('ro', 'ò', 'o'), ('ro', 'ó', 'o'), ('ro', 'ô', 'o'), ('ro', 'õ', 'o'), ('ro', 'ö', 'o'), ('ro', 'ø', 'o'),
  ('ro', 'ō', 'o'), ('ro', 'ő', 'o'), ('ro', 'œ', 'oe'), ('ro', 'ř', 'r'), ('ro', 'ŕ', 'r'), ('ro', 'ś', 's'),
  ('ro', 'š', 's'), ('ro', 'ß', 'ss'), ('ro', 'ť', 't'), ('ro', 'þ', 'th'), ('ro', 'ù', 'u'), ('ro', 'ú', 'u'),
  ('ro', 'û', 'u'), ('ro', 'ü', 'u'), ('ro', 'ū', 'u'), ('ro', 'ů', 'u'), ('ro', 'ű', 'u'), ('ro', 'ų', 'u'),
  ('ro', 'ý', 'y'), ('ro', 'ÿ', 'y'), ('ro', 'ź', 'z'), ('ro', 'ż', 'z'), ('ro', 'ž', 'z');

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
    if v_key not in ('uiLanguage', 'gameLanguage', 'friendsLeaderboard', 'sound', 'music',
                     'haptics', 'analyticsConsent', 'chatDefault', 'reminderTime') then
      perform bj.raise('invalid_payload',
        pg_catalog.jsonb_build_object('unknownKey', 'settings.' || v_key));
    end if;
    v_ok := pg_catalog.jsonb_typeof(v) = 'null' or case v_key
      when 'uiLanguage' then bj.json_str_in(v, array['sv', 'en', 'ro'])
      when 'gameLanguage' then bj.json_str_in(v, array['sv', 'ro'])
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

-- PROTOCOL_VERSION of packages/protocol (6). Bump together with the package.
create or replace function bj.protocol_version() returns integer
language sql immutable
set search_path = ''
as $$
  select 6
$$;

call bj.lockdown();
