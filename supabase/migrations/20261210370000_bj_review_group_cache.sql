-- BJ-401 · Review groups are computed once per category: stored when the category opens (the
-- round enters VALIDATING or moves to the next category), read by get_review. Grouping skips
-- pairs of different lengths up front (the typo rule only accepts equal lengths).

create table public.review_group_cache (
  round_id uuid not null references public.rounds (id) on delete cascade,
  category_index integer not null,
  groups jsonb not null,
  created_at timestamptz not null default now(),
  primary key (round_id, category_index)
);
alter table public.review_group_cache enable row level security;
revoke all on public.review_group_cache from anon, authenticated;

create or replace function bj.group_normalized(p_forms text[]) returns jsonb
language plpgsql immutable
set search_path = ''
as $$
declare
  n integer := coalesce(pg_catalog.array_length(p_forms, 1), 0);
  parent integer[] := array(select g from pg_catalog.generate_series(1, n) g);
  len integer[] := array(select pg_catalog.char_length(f) from pg_catalog.unnest(p_forms) f);
  i integer;
  j integer;
  ri integer;
  rj integer;
  result jsonb := '[]';
  members jsonb;
begin
  for i in 1..n loop
    for j in i + 1..n loop
      -- Different lengths never match (equal forms or a same-length typo), so skip them cheaply.
      if len[i] = len[j] and bj.same_normalized(p_forms[i], p_forms[j]) then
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

-- The stored groups of a category, computed (and stored) on first use for rounds from before.
create or replace function bj.cached_review_groups(p_round_id uuid, p_category integer) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v jsonb;
begin
  select groups into v from public.review_group_cache
   where round_id = p_round_id and category_index = p_category;
  if v is null then
    v := bj.review_groups(p_round_id, p_category);
    insert into public.review_group_cache (round_id, category_index, groups)
    values (p_round_id, p_category, v)
    on conflict (round_id, category_index) do nothing;
  end if;
  return v;
end
$$;

create or replace function bj.tg_rounds_review_open() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform bj.cached_review_groups(new.id, new.review_category_index);
  return null;
end
$$;

create trigger rounds_review_open
  after update of state, review_category_index on public.rounds
  for each row
  when (new.state = 'VALIDATING' and new.review_category_index is not null
        and (old.state is distinct from new.state
             or old.review_category_index is distinct from new.review_category_index))
  execute function bj.tg_rounds_review_open();

-- A deleted answer (account deletion) drops the stored copy, so no display text outlives it.
create or replace function bj.tg_answers_drop_review_cache() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.review_group_cache
   where round_id = old.round_id and category_index = old.category_index;
  return null;
end
$$;

create trigger answers_drop_review_cache
  after delete on public.answers
  for each row execute function bj.tg_answers_drop_review_cache();

create or replace function public.get_review(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_round public.rounds;
  v_index integer;
  v_groups jsonb;
begin
  perform bj.check_payload(p, array['roomId', 'roundId', 'categoryIndex'],
                           array['roomId', 'roundId', 'categoryIndex']);
  v_index := bj.p_int(p, 'categoryIndex');
  perform bj.require_member(bj.p_uuid(p, 'roomId'), v_uid);
  select * into v_round from public.rounds
   where id = bj.p_uuid(p, 'roundId') and room_id = bj.p_uuid(p, 'roomId');
  if v_round.id is null then
    perform bj.raise('wrong_state');
  end if;
  if v_index not between 0 and pg_catalog.jsonb_array_length(v_round.categories) - 1 then
    perform bj.raise('invalid_payload', '{"field": "categoryIndex"}');
  end if;
  if v_round.state not in ('VALIDATING', 'DONE') then
    perform bj.raise('answers_hidden');
  end if;
  v_groups := bj.cached_review_groups(v_round.id, v_index);
  if v_round.state = 'DONE' or v_index < v_round.review_category_index then
    v_groups := bj.review_outcomes(v_round.id, v_index, v_groups);
  else
    v_groups := coalesce((select pg_catalog.jsonb_agg(g || '{"outcome": null}' order by o)
                            from pg_catalog.jsonb_array_elements(v_groups) with ordinality x (g, o)),
                         '[]');
  end if;
  return pg_catalog.jsonb_build_object('categoryIndex', v_index, 'groups', v_groups);
end
$$;

call bj.lockdown();
