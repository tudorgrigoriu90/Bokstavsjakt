-- BJ-355 · Romanian profanity in SQL, identical to packages/content/profanity/ro.json (pinned by
-- tests/profanity.test.ts against data/profanity.json).
--
-- The allow-list becomes per list language: the Romanian allow words (fag = beech, futur…) must
-- clear Romanian rooms only, while the English term "fag" still applies in Swedish rooms. A market
-- uses the terms and allow words of its own list plus English, exactly like content MARKET_LISTS.
alter table public.profanity_terms drop constraint profanity_terms_lang_check;
alter table public.profanity_terms
  add constraint profanity_terms_lang_check check (lang in ('sv', 'en', 'ro'));

insert into public.profanity_terms (term, lang, mode) values
  ('pizd', 'ro', 'prefix'),
  ('pula', 'ro', 'word'),
  ('pule', 'ro', 'word'),
  ('pulii', 'ro', 'word'),
  ('muie', 'ro', 'word'),
  ('muist', 'ro', 'prefix'),
  ('fut', 'ro', 'word'),
  ('fute', 'ro', 'word'),
  ('futu', 'ro', 'prefix'),
  ('futai', 'ro', 'prefix'),
  ('curva', 'ro', 'word'),
  ('curvar', 'ro', 'prefix'),
  ('tarfa', 'ro', 'word'),
  ('tarfe', 'ro', 'word'),
  ('coaie', 'ro', 'word'),
  ('coaiele', 'ro', 'word'),
  ('poponar', 'ro', 'prefix'),
  ('bozgor', 'ro', 'prefix'),
  ('jidan', 'ro', 'prefix'),
  ('labagiu', 'ro', 'prefix')
on conflict (term) do nothing;

create table public.profanity_allow (
  lang text not null check (lang in ('sv', 'en', 'ro')),
  skeleton text not null check (skeleton collate "und-x-icu" ~ '^[[:alpha:]]+$'),
  primary key (lang, skeleton)
);
alter table public.profanity_allow enable row level security;
revoke all on public.profanity_allow from anon, authenticated;

insert into public.profanity_allow (lang, skeleton) values
  ('sv', 'fittja'),
  ('sv', 'fittjabor'),
  ('sv', 'horror'),
  ('sv', 'horrorfilm'),
  ('sv', 'kukkola'),
  ('sv', 'kukkolaforsen'),
  ('en', 'scunthorpe'),
  ('en', 'snigger'),
  ('en', 'sniggered'),
  ('en', 'sniggering'),
  ('ro', 'futur'),
  ('ro', 'futurism'),
  ('ro', 'futurist'),
  ('ro', 'futurista'),
  ('ro', 'futuristic'),
  ('ro', 'futuristica'),
  ('ro', 'futura'),
  ('ro', 'fag'),
  ('ro', 'fagi'),
  ('ro', 'fagul'),
  ('ro', 'fagilor');

delete from public.app_config where key = 'profanity_allow';

-- The list languages a market applies (sv market: sv + en; any other: its own + en).
create or replace function bj.profanity_market(p_lang text) returns text[]
language sql immutable
set search_path = ''
as $$
  select case p_lang when 'sv' then array['sv', 'en'] else array[p_lang, 'en'] end
$$;

create or replace function bj.is_profane_token(p_token text, p_lang text default 'sv') returns boolean
language sql stable
set search_path = ''
as $$
  with s as (select pg_catalog.unnest(bj.profanity_skeletons(p_token)) as v)
  select not exists (
           select 1 from s
            where s.v = '' or exists (
              select 1 from public.profanity_allow a
               where a.lang = any (bj.profanity_market(p_lang)) and a.skeleton = s.v))
     and exists (
           select 1 from s, public.profanity_terms t
            where t.lang = any (bj.profanity_market(p_lang))
              and s.v ~ t.pattern)
$$;

call bj.lockdown();
