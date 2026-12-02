-- BJ-116 · Server-side game rules mirroring packages/game-core (PRD §12.4). Every function here
-- is checked against the shared JSON vectors in packages/game-core/test-vectors by the SQL suite
-- (tests/rules.test.ts), so client and server cannot drift. Only pgcrypto is needed: folding uses
-- the language data tables (no unaccent); case mapping and character classes use the ICU root
-- collation "und-x-icu" (present on Supabase and every Postgres 16 built with ICU), so results do
-- not depend on the database's libc locale.

create table public.languages (
  code text primary key,
  locale text not null,
  alphabet text[] not null,
  default_pool text[] not null,
  never_fold text[] not null,
  articles text[] not null
);

alter table public.language_folds
  add constraint language_folds_lang_fkey foreign key (lang) references public.languages (code);

-- Seeded from packages/game-core/src/languages/sv.json (tests/rules.test.ts compares them).
insert into public.languages (code, locale, alphabet, default_pool, never_fold, articles) values
  ('sv', 'sv-SE',
   array['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R',
         'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', 'Å', 'Ä', 'Ö'],
   array['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'R', 'S',
         'T', 'U', 'V', 'Y', 'Å', 'Ä', 'Ö'],
   array['å', 'ä', 'ö'], array['en', 'ett', 'the']);

insert into public.language_folds (lang, src, dst) values
  ('sv', 'à', 'a'), ('sv', 'á', 'a'), ('sv', 'â', 'a'), ('sv', 'ã', 'a'), ('sv', 'ā', 'a'), ('sv', 'ă', 'a'),
  ('sv', 'ą', 'a'), ('sv', 'æ', 'ä'), ('sv', 'ç', 'c'), ('sv', 'ć', 'c'), ('sv', 'ĉ', 'c'), ('sv', 'ċ', 'c'),
  ('sv', 'č', 'c'), ('sv', 'ď', 'd'), ('sv', 'đ', 'd'), ('sv', 'ð', 'd'), ('sv', 'è', 'e'), ('sv', 'é', 'e'),
  ('sv', 'ê', 'e'), ('sv', 'ë', 'e'), ('sv', 'ē', 'e'), ('sv', 'ĕ', 'e'), ('sv', 'ė', 'e'), ('sv', 'ę', 'e'),
  ('sv', 'ě', 'e'), ('sv', 'ĝ', 'g'), ('sv', 'ğ', 'g'), ('sv', 'ġ', 'g'), ('sv', 'ģ', 'g'), ('sv', 'ĥ', 'h'),
  ('sv', 'ħ', 'h'), ('sv', 'ì', 'i'), ('sv', 'í', 'i'), ('sv', 'î', 'i'), ('sv', 'ï', 'i'), ('sv', 'ĩ', 'i'),
  ('sv', 'ī', 'i'), ('sv', 'ĭ', 'i'), ('sv', 'į', 'i'), ('sv', 'ı', 'i'), ('sv', 'ĵ', 'j'), ('sv', 'ķ', 'k'),
  ('sv', 'ĺ', 'l'), ('sv', 'ļ', 'l'), ('sv', 'ľ', 'l'), ('sv', 'ŀ', 'l'), ('sv', 'ł', 'l'), ('sv', 'ñ', 'n'),
  ('sv', 'ń', 'n'), ('sv', 'ņ', 'n'), ('sv', 'ň', 'n'), ('sv', 'ò', 'o'), ('sv', 'ó', 'o'), ('sv', 'ô', 'o'),
  ('sv', 'õ', 'o'), ('sv', 'ō', 'o'), ('sv', 'ŏ', 'o'), ('sv', 'ő', 'o'), ('sv', 'ø', 'ö'), ('sv', 'œ', 'oe'),
  ('sv', 'ŕ', 'r'), ('sv', 'ŗ', 'r'), ('sv', 'ř', 'r'), ('sv', 'ś', 's'), ('sv', 'ŝ', 's'), ('sv', 'ş', 's'),
  ('sv', 'š', 's'), ('sv', 'ș', 's'), ('sv', 'ß', 'ss'), ('sv', 'ţ', 't'), ('sv', 'ť', 't'), ('sv', 'ŧ', 't'),
  ('sv', 'ț', 't'), ('sv', 'þ', 'th'), ('sv', 'ù', 'u'), ('sv', 'ú', 'u'), ('sv', 'û', 'u'), ('sv', 'ü', 'u'),
  ('sv', 'ũ', 'u'), ('sv', 'ū', 'u'), ('sv', 'ŭ', 'u'), ('sv', 'ů', 'u'), ('sv', 'ű', 'u'), ('sv', 'ų', 'u'),
  ('sv', 'ý', 'y'), ('sv', 'ÿ', 'y'), ('sv', 'ŷ', 'y'), ('sv', 'ź', 'z'), ('sv', 'ż', 'z'), ('sv', 'ž', 'z');

-- Letter pool check (PRD §6.1): non-empty, no duplicates, every entry exactly one letter of the
-- language's alphabet (upper case, NFC). Returns null when valid, else 'invalid_settings'.
create or replace function bj.validate_pool(p_pool text[], p_lang text default 'sv') returns text
language sql stable
set search_path = ''
as $$
  select case
    when coalesce(pg_catalog.cardinality(p_pool), 0) = 0 then 'invalid_settings'
    when (select count(distinct x) from pg_catalog.unnest(p_pool) x) <> pg_catalog.cardinality(p_pool)
      then 'invalid_settings'
    when not (p_pool <@ coalesce((select alphabet from public.languages where code = p_lang), '{}'))
      then 'invalid_settings'
  end
$$;

-- Collapse whitespace runs, trim, then strip leading/trailing characters that are not letters or
-- digits (normalize steps 4–5).
create or replace function bj.tidy(p_text text) returns text
language sql immutable
set search_path = ''
as $$
  select pg_catalog.regexp_replace(
    pg_catalog.btrim(pg_catalog.regexp_replace(p_text collate "und-x-icu", '[[:space:]]+', ' ', 'g')),
    '^[^[:alnum:]]+|[^[:alnum:]]+$', '', 'g')
$$;

-- Answer as stored and displayed (PRD §6.4): NFC, whitespace runs → one space, trim, ≤ 40 code
-- points (trimmed again so a cut never leaves a trailing space).
create or replace function bj.sanitize_answer(p_raw text) returns text
language sql immutable
set search_path = ''
as $$
  select pg_catalog.rtrim(pg_catalog.left(
    pg_catalog.btrim(pg_catalog.regexp_replace(
      pg_catalog.normalize(coalesce(p_raw, ''), 'NFC') collate "und-x-icu", '[[:space:]]+', ' ', 'g')),
    40))
$$;

-- Comparison form (PRD §6.5): NFC → lower-case → fold via language_folds and drop combining marks
-- U+0300–U+036F → tidy → remove one leading article when a word follows → tidy.
create or replace function bj.normalize(p_text text, p_lang text default 'sv') returns text
language plpgsql stable
set search_path = ''
as $$
declare
  v text := pg_catalog.lower(pg_catalog.normalize(coalesce(p_text, ''), 'NFC') collate "und-x-icu");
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

-- Optimal string alignment distance (restricted Damerau-Levenshtein) over code points.
create or replace function bj.osa_distance(p_a text, p_b text) returns integer
language plpgsql immutable
set search_path = ''
as $$
declare
  s text[] := coalesce(pg_catalog.string_to_array(p_a, null), '{}');
  t text[] := coalesce(pg_catalog.string_to_array(p_b, null), '{}');
  n integer := coalesce(pg_catalog.array_length(s, 1), 0);
  m integer := coalesce(pg_catalog.array_length(t, 1), 0);
  cols integer := m + 1;
  d integer[] := pg_catalog.array_fill(0, array[(n + 1) * (m + 1)]);
  i integer;
  j integer;
  cost integer;
  best integer;
begin
  -- d[i * cols + j + 1] = distance between s[1..i] and t[1..j] (arrays are 1-based).
  for i in 0..n loop d[i * cols + 1] := i; end loop;
  for j in 0..m loop d[j + 1] := j; end loop;
  for i in 1..n loop
    for j in 1..m loop
      cost := case when s[i] = t[j] then 0 else 1 end;
      best := least(d[(i - 1) * cols + j + 1] + 1, d[i * cols + j] + 1, d[(i - 1) * cols + j] + cost);
      if i > 1 and j > 1 and s[i] = t[j - 1] and s[i - 1] = t[j] then
        best := least(best, d[(i - 2) * cols + j - 1] + 1);
      end if;
      d[i * cols + j + 1] := best;
    end loop;
  end loop;
  return d[n * cols + m + 1];
end
$$;

-- Same-answer test on normalised forms: equal and non-empty, or both ≥ 6 code points and OSA ≤ 1.
create or replace function bj.same_normalized(p_a text, p_b text) returns boolean
language sql immutable
set search_path = ''
as $$
  select case
    when p_a = '' or p_b = '' then false
    when p_a = p_b then true
    else least(pg_catalog.char_length(p_a), pg_catalog.char_length(p_b)) >= 6
         and bj.osa_distance(p_a, p_b) <= 1
  end
$$;

create or replace function bj.is_same_answer(p_a text, p_b text, p_lang text default 'sv')
returns boolean
language sql stable
set search_path = ''
as $$
  select bj.same_normalized(bj.normalize(p_a, p_lang), bj.normalize(p_b, p_lang))
$$;

-- First-letter rule (PRD §6.4): the normalised answer starts with the lower-cased round letter.
create or replace function bj.starts_with_letter(p_answer text, p_letter text, p_lang text default 'sv')
returns boolean
language sql stable
set search_path = ''
as $$
  select bj.normalize(p_answer, p_lang) <> ''
     and pg_catalog.left(bj.normalize(p_answer, p_lang), 1)
         = pg_catalog.lower(pg_catalog.normalize(p_letter, 'NFC') collate "und-x-icu")
$$;

-- 'empty' | 'wrong_letter' | null (profanity is decided by the content filter).
create or replace function bj.auto_invalid_reason(p_answer text, p_letter text, p_lang text default 'sv')
returns text
language sql stable
set search_path = ''
as $$
  select case
    when bj.normalize(p_answer, p_lang) = '' then 'empty'
    when not bj.starts_with_letter(p_answer, p_letter, p_lang) then 'wrong_letter'
  end
$$;

-- "×N" groups (OQ-26) over normalised forms: connected components of same_normalized, members
-- as 0-based input indices ascending, groups ordered by first member, key = first member's form.
-- Empty forms belong to no group.
create or replace function bj.group_normalized(p_forms text[]) returns jsonb
language plpgsql immutable
set search_path = ''
as $$
declare
  n integer := coalesce(pg_catalog.array_length(p_forms, 1), 0);
  parent integer[] := array(select g from pg_catalog.generate_series(1, n) g);
  i integer;
  j integer;
  ri integer;
  rj integer;
  result jsonb := '[]';
  members jsonb;
begin
  for i in 1..n loop
    for j in i + 1..n loop
      if bj.same_normalized(p_forms[i], p_forms[j]) then
        ri := i;
        while parent[ri] <> ri loop ri := parent[ri]; end loop;
        rj := j;
        while parent[rj] <> rj loop rj := parent[rj]; end loop;
        -- The smaller index stays root, so a group's root is its first member.
        if ri <> rj then parent[greatest(ri, rj)] := least(ri, rj); end if;
      end if;
    end loop;
  end loop;
  for i in 1..n loop
    if parent[i] = i and p_forms[i] <> '' then
      members := '[]';
      for j in i..n loop
        rj := j;
        while parent[rj] <> rj loop rj := parent[rj]; end loop;
        if rj = i then members := members || pg_catalog.to_jsonb(j - 1); end if;
      end loop;
      result := result || pg_catalog.jsonb_build_array(
        pg_catalog.jsonb_build_object('key', p_forms[i], 'members', members));
    end if;
  end loop;
  return result;
end
$$;

create or replace function bj.group_duplicates(p_answers text[], p_lang text default 'sv') returns jsonb
language sql stable
set search_path = ''
as $$
  select bj.group_normalized(array(
    select bj.normalize(a, p_lang) from pg_catalog.unnest(p_answers) with ordinality u (a, o)
     order by o))
$$;

-- Peer-review decision (PRD §6.6): auto-invalid > host override > reports (> 50 % of eligible
-- reviewers = active players other than the author; ties stay valid). Same object as game-core's
-- decideValidity: { valid, reason, reports, eligible, hostOverride }.
create or replace function bj.decide_validity(
  p_author text, p_active text[], p_reporters text[], p_auto_invalid text, p_host_override boolean
) returns jsonb
language sql immutable
set search_path = ''
as $$
  with reviewers as (
    select distinct a from pg_catalog.unnest(p_active) a where a <> p_author
  ), counted as (
    select (select count(*) from reviewers)::integer as eligible,
           (select count(distinct r) from pg_catalog.unnest(p_reporters) r
             where r in (select a from reviewers))::integer as reports
  )
  select case
    when p_auto_invalid is not null then pg_catalog.jsonb_build_object(
      'valid', false, 'reason', p_auto_invalid, 'reports', 0, 'eligible', eligible,
      'hostOverride', null)
    when p_host_override is not null then pg_catalog.jsonb_build_object(
      'valid', p_host_override, 'reason', case when p_host_override then null else 'host' end,
      'reports', reports, 'eligible', eligible, 'hostOverride', p_host_override)
    else pg_catalog.jsonb_build_object(
      'valid', 2 * reports <= eligible,
      'reason', case when 2 * reports <= eligible then null else 'reported' end,
      'reports', reports, 'eligible', eligible, 'hostOverride', null)
  end
  from counted
$$;

-- Category scoring (PRD §6.7), same shape as game-core's scoreCategory:
-- input [{ text, valid }] in player order → { points: int[], groups: [{ key, members }] }.
-- Only valid answers are grouped, so an invalid answer never makes a valid one "shared".
-- Valid and alone → 10 (15 with "Ensam kvar" when it is the only valid answer of the category);
-- valid in a group of ≥ 2 → 5; otherwise 0.
create or replace function bj.score_category(
  p_answers jsonb, p_sole_survivor boolean, p_lang text default 'sv'
) returns jsonb
language plpgsql stable
set search_path = ''
as $$
declare
  groups jsonb := bj.group_duplicates(array(
    select case when (a ->> 'valid')::boolean then a ->> 'text' else '' end
      from pg_catalog.jsonb_array_elements(p_answers) with ordinality e (a, o) order by o), p_lang);
  points integer[] := pg_catalog.array_fill(0, array[pg_catalog.jsonb_array_length(p_answers)]);
  valid_count integer;
  g jsonb;
  m jsonb;
begin
  select coalesce(sum(pg_catalog.jsonb_array_length(x -> 'members')), 0) into valid_count
    from pg_catalog.jsonb_array_elements(groups) x;
  for g in select * from pg_catalog.jsonb_array_elements(groups) loop
    for m in select * from pg_catalog.jsonb_array_elements(g -> 'members') loop
      points[(m #>> '{}')::integer + 1] := case
        when pg_catalog.jsonb_array_length(g -> 'members') > 1 then 5
        when p_sole_survivor and valid_count = 1 then 15
        else 10 end;
    end loop;
  end loop;
  return pg_catalog.jsonb_build_object('points', pg_catalog.to_jsonb(points), 'groups', groups);
end
$$;

-- Element-wise sum of equal-length rows (round total over categories, game total over rounds).
create or replace function bj.sum_rows(p_rows jsonb) returns jsonb
language sql immutable
set search_path = ''
as $$
  select coalesce(pg_catalog.jsonb_agg(total order by i), '[]') from (
    select i, sum((v #>> '{}')::integer) as total
      from pg_catalog.jsonb_array_elements(p_rows) r,
           pg_catalog.jsonb_array_elements(r) with ordinality c (v, i)
     group by i
  ) s
$$;

-- Standard competition ranking, same as game-core's rankPlayers: [{ userId, total }] →
-- sorted by total desc (ties keep input order) with rank (50, 50, 40 → 1, 1, 3).
create or replace function bj.rank_players(p_players jsonb) returns jsonb
language sql immutable
set search_path = ''
as $$
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
           'userId', p ->> 'userId', 'total', (p ->> 'total')::integer, 'rank', r)
         order by (p ->> 'total')::integer desc, o), '[]')
    from (
      select p, o, rank() over (order by (p ->> 'total')::integer desc) as r
        from pg_catalog.jsonb_array_elements(p_players) with ordinality e (p, o)
    ) s
$$;

call bj.lockdown();
