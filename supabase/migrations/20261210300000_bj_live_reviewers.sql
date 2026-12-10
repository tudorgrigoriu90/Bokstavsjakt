-- BJ-388 (audit DB-2) · Only connected players count as reviewers: a participant still seated but
-- not seen within room_timing.hostTimeoutSeconds (90 s, OQ-76) neither blocks the early close of
-- a review screen nor ties the vote. Eligibility, the done count and the decision use the same set.

-- The round's participants who are seated and were seen recently.
create or replace function bj.live_reviewer_ids(p_round_id uuid) returns uuid[]
language sql stable
set search_path = ''
as $$
  select array(
    select rp.user_id from public.rounds rd
      join public.room_players rp on rp.room_id = rd.room_id and rp.user_id = any (rd.participants)
     where rd.id = p_round_id and rp.left_at is null
       and rp.last_seen_at >= bj.now() - pg_catalog.make_interval(
             secs => bj.config_int('room_timing', 'hostTimeoutSeconds', 90)))
$$;

create or replace function bj.eligible_reviewers(p_round_id uuid) returns integer
language sql stable
set search_path = ''
as $$
  select pg_catalog.cardinality(bj.live_reviewer_ids(p_round_id))
$$;

create or replace function bj.review_done_count(p_round_id uuid, p_category integer) returns integer
language sql stable
set search_path = ''
as $$
  select count(*)::integer from public.review_done d
   where d.round_id = p_round_id and d.category_index = p_category
     and d.user_id = any (bj.live_reviewer_ids(p_round_id))
$$;

create or replace function bj.close_category(p_round_id uuid, p_category integer) returns void
language sql
set search_path = ''
as $$
  with active as (
    select array(select x::text from pg_catalog.unnest(bj.live_reviewer_ids(p_round_id)) x) as ids
  ), decided as (
    select a.user_id, bj.decide_validity(
             a.user_id::text, (select ids from active),
             array(select r.reporter_id::text from public.answer_reports r
                    where r.round_id = a.round_id and r.category_index = a.category_index
                      and r.answer_user_id = a.user_id),
             a.auto_invalid_reason, a.host_override) as d
      from public.answers a
     where a.round_id = p_round_id and a.category_index = p_category
  )
  update public.answers a
     set is_valid = (decided.d ->> 'valid')::boolean,
         report_count = (decided.d ->> 'reports')::integer
    from decided
   where a.round_id = p_round_id and a.category_index = p_category and a.user_id = decided.user_id
$$;

call bj.lockdown();
