-- BJ-357 · Romanian seasonal sets (OQ-70): Mărțișor, Paște, 1 Decembrie and Crăciun, generated
-- from packages/content getSeasonalSets('ro') (parity: tests/seasons.test.ts). A set belongs to
-- one country (seasonal_sets.lang); its window is judged on that country's calendar (sv
-- Europe/Stockholm, ro Europe/Bucharest, public.languages.time_zone). A Romanian room only finds
-- Romanian seasonal categories in its library, so Swedish seasons never apply in Romania.
-- Romania launches with no paid packs: no 'ro' category_library row has a pack_id.

alter table public.seasonal_sets
  add column lang text not null default 'sv' references public.languages (code);

insert into public.seasonal_sets (id, lang, name, from_month, from_day, to_month, to_day) values
  ('sezon_martisor', 'ro', 'Mărțișor', 3, 1, 3, 31),
  ('sezon_paste', 'ro', 'Paște', 4, 1, 5, 10),
  ('sezon_1decembrie', 'ro', '1 Decembrie', 11, 20, 12, 5),
  ('sezon_craciun', 'ro', 'Crăciun', 12, 6, 1, 7);

insert into public.category_library (lang, id, name, dict, season_id) values
  ('ro', 'sezon_martisor.floare-primavara', 'Floare de primăvară', 'blomma', 'sezon_martisor'),
  ('ro', 'sezon_martisor.martisor', 'Formă de mărțișor', null, 'sezon_martisor'),
  ('ro', 'sezon_martisor.cadou', 'Cadou de 8 Martie', null, 'sezon_martisor'),
  ('ro', 'sezon_martisor.pasare', 'Pasăre călătoare', 'fagel', 'sezon_martisor'),
  ('ro', 'sezon_martisor.culoare', 'Culoare de primăvară', 'farg', 'sezon_martisor'),
  ('ro', 'sezon_martisor.pom', 'Pom înflorit', 'trad', 'sezon_martisor'),
  ('ro', 'sezon_martisor.vreme', 'Vreme de primăvară', null, 'sezon_martisor'),
  ('ro', 'sezon_martisor.basm', 'Personaj de basm', null, 'sezon_martisor'),
  ('ro', 'sezon_paste.mancare', 'Mâncare de Paște', null, 'sezon_paste'),
  ('ro', 'sezon_paste.culoare-ou', 'Culoare de ou', 'farg', 'sezon_paste'),
  ('ro', 'sezon_paste.dulce', 'Dulce de Paște', null, 'sezon_paste'),
  ('ro', 'sezon_paste.gradina', 'Floare din grădină', 'blomma', 'sezon_paste'),
  ('ro', 'sezon_paste.ferma', 'Animal de la fermă', 'djur', 'sezon_paste'),
  ('ro', 'sezon_paste.biserica', 'Ceva din biserică', null, 'sezon_paste'),
  ('ro', 'sezon_paste.leguma', 'Legumă de primăvară', 'gronsak', 'sezon_paste'),
  ('ro', 'sezon_paste.oras', 'Oraș de vizitat', 'rumansk-ort', 'sezon_paste'),
  ('ro', 'sezon_1decembrie.judet', 'Județ de vizitat', 'judet', 'sezon_1decembrie'),
  ('ro', 'sezon_1decembrie.oras', 'Oraș românesc', 'rumansk-ort', 'sezon_1decembrie'),
  ('ro', 'sezon_1decembrie.rau', 'Râu sau lac românesc', 'vatten', 'sezon_1decembrie'),
  ('ro', 'sezon_1decembrie.personalitate', 'Personalitate istorică', null, 'sezon_1decembrie'),
  ('ro', 'sezon_1decembrie.mancare', 'Mâncare tradițională', null, 'sezon_1decembrie'),
  ('ro', 'sezon_1decembrie.munte', 'Munte din Carpați', null, 'sezon_1decembrie'),
  ('ro', 'sezon_1decembrie.simbol', 'Simbol național', null, 'sezon_1decembrie'),
  ('ro', 'sezon_1decembrie.dans', 'Dans popular', null, 'sezon_1decembrie'),
  ('ro', 'sezon_craciun.colind', 'Colind sau cântec de iarnă', null, 'sezon_craciun'),
  ('ro', 'sezon_craciun.cadou', 'Cadou sub brad', null, 'sezon_craciun'),
  ('ro', 'sezon_craciun.mancare', 'Mâncare de Crăciun', null, 'sezon_craciun'),
  ('ro', 'sezon_craciun.dulce', 'Dulce de sărbători', null, 'sezon_craciun'),
  ('ro', 'sezon_craciun.ornament', 'Ornament de brad', null, 'sezon_craciun'),
  ('ro', 'sezon_craciun.animal', 'Animal de iarnă', 'djur', 'sezon_craciun'),
  ('ro', 'sezon_craciun.bautura', 'Băutură caldă', 'dryck', 'sezon_craciun'),
  ('ro', 'sezon_craciun.haina', 'Haină de iarnă', 'klader', 'sezon_craciun');

-- True when the season's window contains the local calendar date of p_at in its country.
create or replace function bj.season_active(p_set text, p_at timestamptz) returns boolean
language sql stable
set search_path = ''
as $$
  select coalesce((
    select case when from_month * 100 + from_day <= to_month * 100 + to_day
                then d between from_month * 100 + from_day and to_month * 100 + to_day
                else d >= from_month * 100 + from_day or d <= to_month * 100 + to_day end
      from public.seasonal_sets s,
           lateral (select pg_catalog.date_part('month', l)::integer * 100
                           + pg_catalog.date_part('day', l)::integer as d
                      from (select bj.local_date(p_at, s.lang) as l) x) t
     where s.id = p_set), false)
$$;

call bj.lockdown();
