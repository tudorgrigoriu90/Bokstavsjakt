-- BJ-180 · get_review: the answers of one category, grouped for the review screen (FR-040,
-- PRD §6.6). Only from VALIDATING on; never the unmasked text.

-- ReviewGroup[] for one category of a round. Authors in submission order; empty answers are left
-- out; groups (bj.group_normalized: same form, or edit distance 1 from 6 letters) are built per
-- automatic verdict, so a struck-through answer never shares a card with a reportable one.
-- Groups are ordered by their first author. knownWord: any member's form is in the category's
-- dictionary. Profane cards carry the key '****#<n>' instead of their form.
create or replace function bj.review_groups(p_round_id uuid, p_category integer) returns jsonb
language plpgsql stable
set search_path = ''
as $$
declare
  v_lang text;
  v_dict text;
  v_users uuid[];
  v_forms text[];
  v_display text[];
  v_class text[];
  v_kind text;
  v_idx integer[];
  v_members integer[];
  v_groups jsonb := '[]';
  g jsonb;
begin
  select r.settings ->> 'language', rd.categories -> p_category ->> 'dict'
    into v_lang, v_dict
    from public.rounds rd join public.rooms r on r.id = rd.room_id
   where rd.id = p_round_id;

  select coalesce(pg_catalog.array_agg(a.user_id order by s.received_at, a.user_id), '{}'),
         coalesce(pg_catalog.array_agg(a.normalized order by s.received_at, a.user_id), '{}'),
         coalesce(pg_catalog.array_agg(a.display_text order by s.received_at, a.user_id), '{}'),
         coalesce(pg_catalog.array_agg(coalesce(a.auto_invalid_reason, 'ok')
                                       order by s.received_at, a.user_id), '{}')
    into v_users, v_forms, v_display, v_class
    from public.answers a
    join public.round_submissions s on s.round_id = a.round_id and s.user_id = a.user_id
   where a.round_id = p_round_id and a.category_index = p_category and a.normalized <> '';

  foreach v_kind in array array['ok', 'profanity', 'wrong_letter'] loop
    v_idx := array(select i from pg_catalog.generate_subscripts(v_class, 1) i
                    where v_class[i] = v_kind order by i);
    for g in select pg_catalog.jsonb_array_elements(
               bj.group_normalized(array(select v_forms[i] from pg_catalog.unnest(v_idx) i))) loop
      v_members := array(select v_idx[m::integer + 1]
                           from pg_catalog.jsonb_array_elements_text(g -> 'members') m);
      v_groups := v_groups || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
        'first', v_members[1],
        -- A profane form would leak through the key: those cards get an opaque unique key.
        'key', case when v_kind = 'profanity' then '****#' || v_members[1] else g ->> 'key' end,
        'display', v_display[v_members[1]],
        'userIds', pg_catalog.to_jsonb(array(select v_users[i] from pg_catalog.unnest(v_members) i)),
        'knownWord', v_dict is not null and exists (
          select 1 from public.dictionary_entries d, pg_catalog.unnest(v_members) i
           where d.lang = v_lang and d.dict = v_dict and d.normalized = v_forms[i]),
        'autoInvalid', case when v_kind = 'ok' then null else v_kind end));
    end loop;
  end loop;

  return coalesce((select pg_catalog.jsonb_agg(e - 'first' order by (e ->> 'first')::integer)
                     from pg_catalog.jsonb_array_elements(v_groups) e), '[]');
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: get_review({ roomId, roundId, categoryIndex }) → { categoryIndex, groups }
-------------------------------------------------------------------------------------------------
create or replace function public.get_review(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_round public.rounds;
  v_index integer;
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
  return pg_catalog.jsonb_build_object('categoryIndex', v_index,
                                       'groups', bj.review_groups(v_round.id, v_index));
end
$$;

call bj.lockdown();
