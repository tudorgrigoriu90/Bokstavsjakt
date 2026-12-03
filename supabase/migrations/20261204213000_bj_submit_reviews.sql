-- BJ-181 · submit_reviews: one "Klar" per player per category screen with that player's reports
-- (FR-041, PRD §6.6). review_progress is coalesced to 10 % milestones (docs/API.md §4, BJ-312,
-- NFR-PERF-4); the screen closes when every eligible reviewer is done (or by timer / host, BJ-170).

-- True when doneCount is a review_progress milestone: ceil(k × eligible / 10) for some k = 1…10,
-- or the final count. At most 10 broadcasts per category whatever the room size.
create or replace function bj.is_progress_milestone(p_done integer, p_eligible integer)
returns boolean
language sql immutable
set search_path = ''
as $$
  select p_done > 0 and (p_done >= p_eligible or exists (
    select 1 from pg_catalog.generate_series(1, 10) k
     where (k * p_eligible + 9) / 10 = p_done))
$$;

-------------------------------------------------------------------------------------------------
-- RPC: submit_reviews({ roomId, roundId, categoryIndex, reportedUserIds }) → { doneCount, eligible }
-------------------------------------------------------------------------------------------------
create or replace function public.submit_reviews(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_room public.rooms;
  v_round public.rounds;
  v_index integer;
  v_reported uuid[];
  v_done integer;
  v_eligible integer;
  v_new boolean;
begin
  perform bj.check_payload(p, array['roomId', 'roundId', 'categoryIndex', 'reportedUserIds'],
                           array['roomId', 'roundId', 'categoryIndex', 'reportedUserIds']);
  v_index := bj.p_int(p, 'categoryIndex');
  begin
    v_reported := bj.p_text_array(p, 'reportedUserIds')::uuid[];
  exception when invalid_text_representation then
    perform bj.raise('invalid_payload', '{"badType": "reportedUserIds"}');
  end;
  if pg_catalog.cardinality(v_reported) > 49 then
    perform bj.raise('invalid_payload', '{"field": "reportedUserIds"}');
  end if;
  perform bj.require_member(bj.p_uuid(p, 'roomId'), v_uid);
  v_room := bj.lock_room(bj.p_uuid(p, 'roomId'));
  -- A review timer that has run out closes the screen first.
  perform bj.advance(v_room.id, false);

  select * into v_round from public.rounds
   where id = bj.p_uuid(p, 'roundId') and room_id = v_room.id;
  if v_round.id is null then
    perform bj.raise('wrong_state');
  end if;
  if v_index not between 0 and pg_catalog.jsonb_array_length(v_round.categories) - 1 then
    perform bj.raise('invalid_payload', '{"field": "categoryIndex"}');
  end if;
  -- Committed, so a screen the timer just closed stays closed (and broadcast) for everyone.
  if v_round.state = 'DONE' or (v_round.state = 'VALIDATING' and v_index < v_round.review_category_index) then
    return bj.committed_error('too_late');
  end if;
  if v_round.state <> 'VALIDATING' or v_index <> v_round.review_category_index
     or not v_uid = any (v_round.participants) then
    perform bj.raise('wrong_state');
  end if;

  insert into public.review_done (round_id, category_index, user_id, created_at)
  values (v_round.id, v_index, v_uid, bj.now())
  on conflict do nothing;
  v_new := found;
  if v_new then
    -- Only reportable answers count: not your own, not empty or auto-invalid (FR-041).
    insert into public.answer_reports (round_id, category_index, answer_user_id, reporter_id, created_at)
    select v_round.id, v_index, a.user_id, v_uid, bj.now()
      from public.answers a
     where a.round_id = v_round.id and a.category_index = v_index and a.user_id = any (v_reported)
       and a.user_id <> v_uid and a.auto_invalid_reason is null
    on conflict do nothing;
  end if;

  v_done := bj.review_done_count(v_round.id, v_index);
  v_eligible := bj.eligible_reviewers(v_round.id);
  if v_new and bj.is_progress_milestone(v_done, v_eligible) then
    perform bj.broadcast(v_room.id, 'review_progress', pg_catalog.jsonb_build_object(
      'categoryIndex', v_index, 'doneCount', v_done, 'eligible', v_eligible));
  end if;
  if v_done >= v_eligible then
    perform bj.advance(v_room.id, false);
  end if;
  return pg_catalog.jsonb_build_object('doneCount', v_done, 'eligible', v_eligible);
end
$$;

call bj.lockdown();
