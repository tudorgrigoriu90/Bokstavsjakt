-- BJ-386 (audit CORE-3) · The first-letter rule accepts the answer with its article: "The Who" is
-- valid for T and W, "O noapte furtunoasă" for O and N. Article removal stays for comparison only
-- (PRD §6.5). Mirrors game-core normalizeKeepingArticle / startsWithLetter (test vectors).

-- bj.normalize without the article step.
create or replace function bj.normalize_keeping_article(p_text text, p_lang text default 'sv')
returns text
language plpgsql stable
set search_path = ''
as $$
declare
  v text := pg_catalog.lower(pg_catalog.regexp_replace(
    pg_catalog.normalize(coalesce(p_text, ''), 'NFC'),
    '[\u0001-\u0008\u000E-\u001F\u007F-\u0084\u0086-\u009F­؀-؅؜۝܏᠎​-‏‪-‮⁠-⁤⁦-⁯﻿￹-￻]',
    '', 'g') collate "und-x-icu");
begin
  select coalesce(pg_catalog.string_agg(coalesce(f.dst, c.ch), '' order by c.ord), '')
    into v
    from pg_catalog.unnest(pg_catalog.string_to_array(v, null)) with ordinality c (ch, ord)
    left join public.language_folds f on f.lang = p_lang and f.src = c.ch;
  return bj.tidy(pg_catalog.regexp_replace(v, '[̀-ͯ]', '', 'g'));
end
$$;

create or replace function bj.normalize(p_text text, p_lang text default 'sv') returns text
language plpgsql stable
set search_path = ''
as $$
declare
  v text := bj.normalize_keeping_article(p_text, p_lang);
  v_space integer := pg_catalog.strpos(v, ' ');
begin
  if v_space > 0 and pg_catalog.left(v, v_space - 1) = any (
    coalesce((select articles from public.languages where code = p_lang), '{}')
  ) then
    v := bj.tidy(pg_catalog.substr(v, v_space + 1));
  end if;
  return v;
end
$$;

create or replace function bj.starts_with_letter(p_answer text, p_letter text, p_lang text default 'sv')
returns boolean
language sql stable
set search_path = ''
as $$
  select pg_catalog.lower(pg_catalog.normalize(p_letter, 'NFC') collate "und-x-icu") <> ''
     and pg_catalog.lower(pg_catalog.normalize(p_letter, 'NFC') collate "und-x-icu") in (
           pg_catalog.left(bj.normalize(p_answer, p_lang), 1),
           pg_catalog.left(bj.normalize_keeping_article(p_answer, p_lang), 1))
$$;

call bj.lockdown();
