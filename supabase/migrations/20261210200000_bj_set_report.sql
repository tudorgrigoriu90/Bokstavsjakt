-- BJ-375 · Reports are saved at every tap (audit DB-1 / APP-8, owner decision 2026-12-10, OQ-88).
-- Before, a reviewer's reports only reached the server with "Klar" (submit_reviews), so taps made
-- before the review timer ran out were lost. set_report stores or removes one report at once;
-- close_category already counts every stored report. "Klar" only says the reviewer is done.

-------------------------------------------------------------------------------------------------
-- RPC: set_report({ roomId, roundId, categoryIndex, userId, reported }) → { ok: true }
-------------------------------------------------------------------------------------------------
create or replace function public.set_report(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_room public.rooms;
  v_round public.rounds;
  v_index integer;
  v_target uuid;
  v_reported boolean;
begin
  perform bj.check_payload(p, array['roomId', 'roundId', 'categoryIndex', 'userId', 'reported'],
                           array['roomId', 'roundId', 'categoryIndex', 'userId', 'reported']);
  v_index := bj.p_int(p, 'categoryIndex');
  v_target := bj.p_uuid(p, 'userId');
  if pg_catalog.jsonb_typeof(p -> 'reported') <> 'boolean' then
    perform bj.raise('invalid_payload', '{"badType": "reported"}');
  end if;
  v_reported := (p ->> 'reported')::boolean;
  perform bj.require_member(bj.p_uuid(p, 'roomId'), v_uid);
  v_room := bj.lock_room(bj.p_uuid(p, 'roomId'));
  -- A review timer that has run out closes the screen first (as in submit_reviews).
  perform bj.advance(v_room.id, false);

  select * into v_round from public.rounds
   where id = bj.p_uuid(p, 'roundId') and room_id = v_room.id;
  if v_round.id is null then
    perform bj.raise('wrong_state');
  end if;
  if v_index not between 0 and pg_catalog.jsonb_array_length(v_round.categories) - 1 then
    perform bj.raise('invalid_payload', '{"field": "categoryIndex"}');
  end if;
  if v_round.state = 'DONE' or (v_round.state = 'VALIDATING' and v_index < v_round.review_category_index) then
    return bj.committed_error('too_late');
  end if;
  if v_round.state <> 'VALIDATING' or v_index <> v_round.review_category_index
     or not v_uid = any (v_round.participants) then
    perform bj.raise('wrong_state');
  end if;
  -- Only reportable answers: not your own, not empty or auto-invalid (FR-041).
  if v_target = v_uid or not exists (
       select 1 from public.answers a
        where a.round_id = v_round.id and a.category_index = v_index and a.user_id = v_target
          and a.normalized <> '' and a.auto_invalid_reason is null) then
    perform bj.raise('invalid_payload', '{"field": "userId"}');
  end if;

  if v_reported then
    insert into public.answer_reports (round_id, category_index, answer_user_id, reporter_id, created_at)
    values (v_round.id, v_index, v_target, v_uid, bj.now())
    on conflict do nothing;
  else
    delete from public.answer_reports
     where round_id = v_round.id and category_index = v_index
       and answer_user_id = v_target and reporter_id = v_uid;
  end if;
  return '{"ok": true}';
end
$$;

-- PROTOCOL_VERSION of packages/protocol (15: set_report). Bump together.
create or replace function bj.protocol_version() returns integer
language sql immutable
set search_path = ''
as $$
  select 15
$$;

call bj.lockdown();
