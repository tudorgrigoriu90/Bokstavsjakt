-- BJ-376 · Answer updates until the grace ends (audit APP-2 / APP-4 / A6).
-- Before, the first submission of a round was final, so the early send when the app goes to the
-- background (BJ-366, OQ-79) locked the sheet. Now a submission with a new idempotency key replaces
-- the earlier one while the round is still ANSWERING or COLLECTING and within the grace; the same
-- key stays a no-op. The grace check adds `room_timing.submitSlackSeconds` (default 1) of slack for
-- latency, but only while the round has not moved on to VALIDATING.

update public.app_config
   set value = value || '{"submitSlackSeconds": 1}'::jsonb
 where key = 'room_timing';

create or replace function public.submit_answers(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_room_id uuid;
  v_key uuid;
  v_answers text[];
  v_round public.rounds;
  v_prev public.round_submissions;
  v_lang text;
  v_total integer;
  v_filled integer;
  v_closes timestamptz;
begin
  perform bj.check_payload(p, array['roomId', 'roundId', 'answers', 'idempotencyKey'],
                           array['roomId', 'roundId', 'answers', 'idempotencyKey']);
  v_room_id := bj.p_uuid(p, 'roomId');
  v_key := bj.p_uuid(p, 'idempotencyKey');
  v_answers := bj.p_text_array(p, 'answers');
  if exists (select 1 from pg_catalog.unnest(v_answers) a where pg_catalog.char_length(a) > 40) then
    perform bj.raise('invalid_payload', '{"field": "answers"}');
  end if;
  perform bj.require_member(v_room_id, v_uid);

  -- FOR SHARE: submissions run side by side but never interleave with a state change of the
  -- round (STOPP, end of COLLECTING), which updates the row.
  select * into v_round from public.rounds
   where id = bj.p_uuid(p, 'roundId') and room_id = v_room_id
   for share;
  if v_round.id is null or v_round.started_at is null then
    perform bj.raise('wrong_state');
  end if;

  v_prev := bj.previous_submission(v_round.id, v_uid);
  if v_prev.idempotency_key = v_key::text then
    return bj.submission_result(v_round.id, v_uid, v_key);
  end if;
  if not v_uid = any (v_round.participants) then
    perform bj.raise('wrong_state');
  end if;
  v_closes := coalesce(v_round.grace_until, v_round.deadline_at + pg_catalog.make_interval(
       secs => bj.config_int('room_timing', 'graceSeconds', 3)))
    + pg_catalog.make_interval(secs => bj.config_int('room_timing', 'submitSlackSeconds', 1));
  if v_round.state not in ('ANSWERING', 'COLLECTING') or bj.now() > v_closes then
    if v_prev.round_id is not null then
      return bj.submission_result(v_round.id, v_uid, v_key);
    end if;
    perform bj.raise('too_late');
  end if;
  v_total := pg_catalog.jsonb_array_length(v_round.categories);
  if coalesce(pg_catalog.array_length(v_answers, 1), 0) > v_total then
    perform bj.raise('invalid_payload', '{"field": "answers"}');
  end if;

  select r.settings ->> 'language' into v_lang from public.rooms r where r.id = v_room_id;
  -- The submission row first: it locks the player's sheet, so racing submissions run one after
  -- the other and the last one wins.
  insert into public.round_submissions (round_id, user_id, idempotency_key, received_at)
  values (v_round.id, v_uid, v_key::text, bj.now())
  on conflict (round_id, user_id) do update
    set idempotency_key = excluded.idempotency_key, received_at = excluded.received_at,
        filled_count = 0;
  delete from public.answers where round_id = v_round.id and user_id = v_uid;
  insert into public.answers (round_id, user_id, category_index, text, display_text, normalized,
                              auto_invalid_reason)
  select v_round.id, v_uid, i - 1, t, coalesce(bj.mask_profanity(t, v_lang), ''),
         bj.normalize(t, v_lang), bj.answer_reason(t, v_round.letter, v_lang)
    from pg_catalog.generate_series(1, v_total) i,
         lateral (select bj.sanitize_answer(v_answers[i]) as t) s;

  select count(*) into v_filled from public.answers
   where round_id = v_round.id and user_id = v_uid and normalized <> '';
  update public.round_submissions set filled_count = v_filled
   where round_id = v_round.id and user_id = v_uid;

  if v_round.stopped_by = v_uid then
    update public.rounds
       set stop_claim_ok = bj.can_press_stop(
             (select settings ->> 'stopRule' from public.rooms where id = v_room_id), v_filled, v_total)
     where id = v_round.id;
  end if;
  return pg_catalog.jsonb_build_object('accepted', true, 'receivedAt', bj.iso(bj.now()));
end
$$;

call bj.lockdown();
