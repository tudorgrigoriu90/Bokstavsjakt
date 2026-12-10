-- BJ-385 (audit CORE-2) · Invisible format and control characters cannot dodge duplicate
-- detection: bj.normalize drops them right after NFC, exactly like game-core normalize()
-- (pinned by test-vectors/normalize.json). Whitespace controls still collapse to one space.

create or replace function bj.normalize(p_text text, p_lang text default 'sv') returns text
language plpgsql stable
set search_path = ''
as $$
declare
  v text := pg_catalog.lower(pg_catalog.regexp_replace(
    pg_catalog.normalize(coalesce(p_text, ''), 'NFC'),
    '[\u0001-\u0008\u000E-\u001F\u007F-\u0084\u0086-\u009F­؀-؅؜۝܏᠎​-‏‪-‮⁠-⁤⁦-⁯﻿￹-￻]',
    '', 'g') collate "und-x-icu");
  v_space integer;
begin
  select coalesce(pg_catalog.string_agg(coalesce(f.dst, c.ch), '' order by c.ord), '')
    into v
    from pg_catalog.unnest(pg_catalog.string_to_array(v, null)) with ordinality c (ch, ord)
    left join public.language_folds f on f.lang = p_lang and f.src = c.ch;
  v := bj.tidy(pg_catalog.regexp_replace(v, '[̀-ͯ]', '', 'g'));
  v_space := pg_catalog.strpos(v, ' ');
  if v_space > 0 and pg_catalog.left(v, v_space - 1) = any (
    coalesce((select articles from public.languages where code = p_lang), '{}')
  ) then
    v := bj.tidy(pg_catalog.substr(v, v_space + 1));
  end if;
  return v;
end
$$;

call bj.lockdown();
