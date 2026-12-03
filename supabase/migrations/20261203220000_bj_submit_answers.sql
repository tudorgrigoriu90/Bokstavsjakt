-- BJ-172 · submit_answers: one request per player per round (FR-033) with an idempotency key
-- (NFR-REL-1), accepted until the round deadline + 3 s grace. Answers are sanitised, normalised
-- and auto-judged here; others can read them (display_text only) from VALIDATING on (RLS
-- answers_select, NFR-SEC-3).

-- OQ-42: whether the stopper's submitted answers meet the STOPP rule they claimed
-- (null = no STOPP, or the stopper has not submitted). Recorded only, no penalty.
alter table public.rounds add column stop_claim_ok boolean;

-- 'empty' | 'profanity' | 'wrong_letter' | null for one sanitised answer. Profanity before the
-- letter check, so a profane answer is always flagged as such.
create or replace function bj.answer_reason(p_text text, p_letter text, p_lang text) returns text
language sql stable
set search_path = ''
as $$
  select case
    when bj.normalize(p_text, p_lang) = '' then 'empty'
    when bj.is_profane(p_text, p_lang) then 'profanity'
    else bj.auto_invalid_reason(p_text, p_letter, p_lang)
  end
$$;

-- The stored submission of a player for a round, or null.
create or replace function bj.previous_submission(p_round_id uuid, p_uid uuid)
returns public.round_submissions
language sql stable
set search_path = ''
as $$
  select * from public.round_submissions where round_id = p_round_id and user_id = p_uid
$$;

-- Answer for a request when a submission exists: the same key is the retry of the accepted
-- request; another key is refused (one submission per round).
create or replace function bj.submission_result(p_round_id uuid, p_uid uuid, p_key uuid) returns jsonb
language sql stable
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object('accepted', s.idempotency_key = p_key::text,
                                       'receivedAt', bj.iso(s.received_at))
    from public.round_submissions s
   where s.round_id = p_round_id and s.user_id = p_uid
$$;

-------------------------------------------------------------------------------------------------
-- RPC: submit_answers({ roomId, roundId, answers, idempotencyKey }) → { accepted, receivedAt }
-------------------------------------------------------------------------------------------------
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
  v_lang text;
  v_total integer;
  v_filled integer;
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

  if bj.previous_submission(v_round.id, v_uid) is not null then
    return bj.submission_result(v_round.id, v_uid, v_key);
  end if;
  if not v_uid = any (v_round.participants) then
    perform bj.raise('wrong_state');
  end if;
  if bj.now() > coalesce(v_round.grace_until, v_round.deadline_at + pg_catalog.make_interval(
       secs => bj.config_int('room_timing', 'graceSeconds', 3))) then
    perform bj.raise('too_late');
  end if;
  v_total := pg_catalog.jsonb_array_length(v_round.categories);
  if coalesce(pg_catalog.array_length(v_answers, 1), 0) > v_total then
    perform bj.raise('invalid_payload', '{"field": "answers"}');
  end if;

  select r.settings ->> 'language' into v_lang from public.rooms r where r.id = v_room_id;
  -- The submission row first: a racing duplicate waits on its key and then sees it.
  insert into public.round_submissions (round_id, user_id, idempotency_key, received_at)
  values (v_round.id, v_uid, v_key::text, bj.now())
  on conflict do nothing;
  if not found then
    return bj.submission_result(v_round.id, v_uid, v_key);
  end if;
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
