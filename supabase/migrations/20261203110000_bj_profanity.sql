-- BJ-230 (server) · The sv+en profanity filter in SQL, identical to packages/content's matcher
-- (pinned by packages/content/test-vectors/profanity.json in tests/profanity.test.ts). Replaces
-- the BJ-115 stubs: bj.contains_profanity / bj.mask_profanity keep their signatures, so every
-- caller (create_room, chat, answers, nicknames) gets the real matcher.

-- Terms are stored in skeleton form (letters only, see bj.profanity_skeletons) with their match
-- mode; `pattern` is derived exactly like content's termPattern. Seeded from
-- packages/content/data/profanity.json; tests/profanity.test.ts fails when the two differ.
alter table public.profanity_terms
  add column lang text not null default 'sv' check (lang in ('sv', 'en')),
  add column mode text not null default 'substring' check (mode in ('word', 'prefix', 'substring'));

-- A letter run of length n becomes `x+` (n = 1) or `x{n,}`; 'word' anchors both ends, 'prefix'
-- the start (content termPattern).
create or replace function bj.term_pattern(p_term text, p_mode text) returns text
language plpgsql immutable
set search_path = ''
as $$
declare
  v_len integer := pg_catalog.char_length(p_term);
  v_body text := '';
  v_ch text;
  i integer := 1;
  n integer;
begin
  while i <= v_len loop
    v_ch := pg_catalog.substr(p_term, i, 1);
    n := 1;
    while i + n <= v_len and pg_catalog.substr(p_term, i + n, 1) = v_ch loop
      n := n + 1;
    end loop;
    v_body := v_body || v_ch || case when n = 1 then '+' else '{' || n || ',}' end;
    i := i + n;
  end loop;
  return case p_mode when 'word' then '^' || v_body || '$'
                     when 'prefix' then '^' || v_body
                     else v_body end;
end
$$;

alter table public.profanity_terms
  add column pattern text generated always as (bj.term_pattern(term, mode)) stored,
  add constraint profanity_terms_skeleton check (term collate "und-x-icu" ~ '^[[:alpha:]]+$');

insert into public.profanity_terms (term, lang, mode) values
  ('fitta', 'sv', 'word'),
  ('fittan', 'sv', 'word'),
  ('fittor', 'sv', 'word'),
  ('fittorna', 'sv', 'word'),
  ('kuk', 'sv', 'prefix'),
  ('knull', 'sv', 'substring'),
  ('runka', 'sv', 'word'),
  ('runkar', 'sv', 'word'),
  ('runkade', 'sv', 'word'),
  ('runkat', 'sv', 'word'),
  ('hora', 'sv', 'word'),
  ('horan', 'sv', 'word'),
  ('horor', 'sv', 'word'),
  ('hororna', 'sv', 'word'),
  ('horunge', 'sv', 'prefix'),
  ('porr', 'sv', 'prefix'),
  ('neger', 'sv', 'word'),
  ('negern', 'sv', 'word'),
  ('negrer', 'sv', 'word'),
  ('negrerna', 'sv', 'word'),
  ('blatte', 'sv', 'word'),
  ('blatten', 'sv', 'word'),
  ('blattar', 'sv', 'word'),
  ('blattarna', 'sv', 'word'),
  ('svartskalle', 'sv', 'prefix'),
  ('svartskallar', 'sv', 'prefix'),
  ('mongo', 'sv', 'word'),
  ('mongot', 'sv', 'word'),
  ('mongon', 'sv', 'word'),
  ('cpskadad', 'sv', 'prefix'),
  ('cpunge', 'sv', 'prefix'),
  ('bögjävel', 'sv', 'prefix'),
  ('fittjävel', 'sv', 'prefix'),
  ('rövhål', 'sv', 'prefix'),
  ('slyna', 'sv', 'word'),
  ('slynor', 'sv', 'word'),
  ('pattar', 'sv', 'word'),
  ('pattarna', 'sv', 'word'),
  ('fuck', 'en', 'substring'),
  ('cunt', 'en', 'substring'),
  ('nigger', 'en', 'substring'),
  ('nigga', 'en', 'substring'),
  ('fag', 'en', 'word'),
  ('fags', 'en', 'word'),
  ('faggot', 'en', 'word'),
  ('faggots', 'en', 'word'),
  ('retard', 'en', 'word'),
  ('retards', 'en', 'word'),
  ('retarded', 'en', 'word'),
  ('whore', 'en', 'prefix'),
  ('bitch', 'en', 'prefix'),
  ('dickhead', 'en', 'prefix'),
  ('cock', 'en', 'word'),
  ('cocks', 'en', 'word'),
  ('cocksucker', 'en', 'prefix'),
  ('pussy', 'en', 'word'),
  ('twat', 'en', 'prefix'),
  ('wank', 'en', 'word'),
  ('wanker', 'en', 'prefix'),
  ('wanking', 'en', 'word'),
  ('spic', 'en', 'word'),
  ('spics', 'en', 'word'),
  ('chink', 'en', 'word'),
  ('kike', 'en', 'word'),
  ('tranny', 'en', 'word'),
  ('porn', 'en', 'prefix'),
  ('blowjob', 'en', 'prefix')
on conflict (term) do nothing;

-- Allow-list skeletons (place names such as Fittja that are never flagged).
insert into public.app_config (key, value) values
  ('profanity_allow', '["fittja", "fittjabor", "kukkola", "kukkolaforsen", "scunthorpe", "snigger",
    "sniggered", "sniggering"]')
on conflict (key) do update set value = excluded.value;

-- Comparison skeletons of one token: leetspeak mapped (0→o 3→e 4→a 5→s 7→t @→a $→s, 1→i and a
-- second variant 1→l), bj.normalize(…, 'sv'), then every non-letter removed.
create or replace function bj.profanity_skeletons(p_token text) returns text[]
language sql stable
set search_path = ''
as $$
  select array(
    select pg_catalog.regexp_replace(
             bj.normalize(pg_catalog.replace(pg_catalog.translate(p_token, '03457@$', 'oeastas'), '1', v),
                          'sv') collate "und-x-icu",
             '[^[:alpha:]]', '', 'g')
      from pg_catalog.unnest(case when pg_catalog.strpos(p_token, '1') > 0 then array['i', 'l']
                                  else array['i'] end) with ordinality u (v, o)
     order by o)
$$;

-- One (possibly joined) token: clean when a skeleton is empty or allow-listed, otherwise profane
-- when any skeleton matches a term pattern of the market's lists (sv market: sv + en).
create or replace function bj.is_profane_token(p_token text, p_lang text default 'sv') returns boolean
language sql stable
set search_path = ''
as $$
  with s as (select pg_catalog.unnest(bj.profanity_skeletons(p_token)) as v)
  select not exists (
           select 1 from s
            where s.v = '' or exists (
              select 1 from public.app_config c, pg_catalog.jsonb_array_elements_text(c.value) a
               where c.key = 'profanity_allow' and a = s.v))
     and exists (
           select 1 from s, public.profanity_terms t
            where t.lang = any (case p_lang when 'sv' then array['sv', 'en'] else array[p_lang, 'en'] end)
              and s.v ~ t.pattern)
$$;

-- maskProfanity: split into whitespace and token pieces; consecutive single-letter tokens
-- ("f u c k") are judged as one joined token; each profane token (or whole run, inner spaces
-- included) becomes '****', everything else is kept as it is.
create or replace function bj.mask_profanity(p_text text, p_lang text) returns text
language plpgsql stable
set search_path = ''
as $$
declare
  v_piece text[];
  v_tok boolean[];
  v_single boolean[];
  v_out text := '';
  v_joined text;
  v_raw text;
  n integer;
  i integer := 1;
  j integer;
  k integer;
begin
  if p_text is null or p_text = '' then
    return p_text;
  end if;
  select pg_catalog.array_agg(coalesce(m[1], m[2]) order by o),
         pg_catalog.array_agg(m[2] is not null order by o),
         pg_catalog.array_agg(m[2] is not null and (
           select pg_catalog.bool_and(pg_catalog.char_length(v) = 1)
             from pg_catalog.unnest(bj.profanity_skeletons(m[2])) v) order by o)
    into v_piece, v_tok, v_single
    from pg_catalog.regexp_matches(p_text collate "und-x-icu", '(\s+)|(\S+)', 'g') with ordinality r (m, o);
  n := pg_catalog.array_length(v_piece, 1);
  while i <= n loop
    if not v_tok[i] then
      v_out := v_out || v_piece[i];
      i := i + 1;
      continue;
    end if;
    j := i;
    if v_single[i] then
      while j + 2 <= n and v_single[j + 2] loop
        j := j + 2;
      end loop;
    end if;
    v_joined := '';
    v_raw := '';
    for k in i .. j loop
      v_raw := v_raw || v_piece[k];
      if v_tok[k] then
        v_joined := v_joined || v_piece[k];
      end if;
    end loop;
    v_out := v_out || case when bj.is_profane_token(v_joined, p_lang) then '****' else v_raw end;
    i := j + 1;
  end loop;
  return v_out;
end
$$;

-- containsProfanity. A profane token is never '****' itself (its skeleton is not empty), so the
-- text is profane exactly when masking changes it.
create or replace function bj.is_profane(p_text text, p_lang text default 'sv') returns boolean
language sql stable
set search_path = ''
as $$
  select coalesce(bj.mask_profanity(p_text, p_lang) <> p_text, false)
$$;

-- The BJ-115 helper names every RPC already uses (sv market).
create or replace function bj.contains_profanity(p_text text) returns boolean
language sql stable
set search_path = ''
as $$
  select bj.is_profane(p_text, 'sv')
$$;

create or replace function bj.mask_profanity(p_text text) returns text
language sql stable
set search_path = ''
as $$
  select bj.mask_profanity(p_text, 'sv')
$$;

call bj.lockdown();
