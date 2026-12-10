-- BJ-378 · Typo tolerance limited to swaps and Å/Ä/Ö (audit CORE-1, owner decision 2026-12-10,
-- OQ-89). An OSA distance of 1 merged different correct answers ("Island" / "Irland", "Lärare" /
-- "Läkare"). Now only one pair of adjacent letters swapped, or one Å/Ä/Ö typed as A/O, counts as
-- the same answer; both forms still need ≥ 6 code points. Mirrors packages/game-core match.ts.

create or replace function bj.tolerated_typo(p_a text, p_b text) returns boolean
language plpgsql immutable
set search_path = ''
as $$
declare
  s text[] := coalesce(pg_catalog.string_to_array(p_a, null), '{}');
  t text[] := coalesce(pg_catalog.string_to_array(p_b, null), '{}');
  n integer := coalesce(pg_catalog.array_length(s, 1), 0);
  diff integer[] := '{}';
  i integer;
  x text;
  y text;
begin
  if n <> coalesce(pg_catalog.array_length(t, 1), 0) then
    return false;
  end if;
  for i in 1..n loop
    if s[i] <> t[i] then
      diff := diff || i;
      if pg_catalog.cardinality(diff) > 2 then
        return false;
      end if;
    end if;
  end loop;
  if pg_catalog.cardinality(diff) = 1 then
    x := s[diff[1]];
    y := t[diff[1]];
    return (x, y) in (('å', 'a'), ('ä', 'a'), ('ö', 'o'), ('a', 'å'), ('a', 'ä'), ('o', 'ö'));
  end if;
  return pg_catalog.cardinality(diff) = 2 and diff[2] = diff[1] + 1
     and s[diff[1]] = t[diff[2]] and s[diff[2]] = t[diff[1]];
end
$$;

create or replace function bj.same_normalized(p_a text, p_b text) returns boolean
language sql immutable
set search_path = ''
as $$
  select case
    when p_a = '' or p_b = '' then false
    when p_a = p_b then true
    else least(pg_catalog.char_length(p_a), pg_catalog.char_length(p_b)) >= 6
         and bj.tolerated_typo(p_a, p_b)
  end
$$;

drop function if exists bj.osa_distance(text, text);

call bj.lockdown();
