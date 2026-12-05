-- BJ-184 (server) · host_override (FR-043, PRD §6.6): with the room setting `hostOverride` the
-- host approves (valid: true) or rejects (false) another player's answer during VALIDATING, or
-- clears the override (null). bj.decide_validity already ranks the override above reports and
-- below automatic invalidity (OQ-30); round results already carry `hostOverride` and reason
-- 'host' (BJ-182), which the app shows as "Värden godkände / underkände".
-- * Any category of the round may be overridden while it is VALIDATING. A category whose screen
--   has already closed is decided again at once (bj.close_category), so get_review's `outcome`
--   (BJ-336) and the final score follow the override.
-- * Errors, in order: invalid_payload (keys; `valid` is required but may be null),
--   not_member, wrong_state (unknown round, not VALIDATING), override_disabled, not_host,
--   invalid_payload { field: "categoryIndex" | "userId" }.
-- * The host's own answer, an empty answer and an automatically invalid one cannot be
--   overridden (invalid_payload { field: "userId" }; OQ-30, OQ-57).
-- * No broadcast: the decision shows in the round results (message budget unchanged).

create or replace function public.host_override(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_room public.rooms;
  v_round public.rounds;
  v_index integer;
  v_target uuid;
  v_valid boolean;
begin
  perform bj.check_payload(p, array['roomId', 'roundId', 'categoryIndex', 'userId', 'valid'],
                           array['roomId', 'roundId', 'categoryIndex', 'userId']);
  if not p ? 'valid' then -- required, but null is a value here (it clears the override)
    perform bj.raise('invalid_payload', '{"missingKey": "valid"}');
  end if;
  if pg_catalog.jsonb_typeof(p -> 'valid') not in ('boolean', 'null') then
    perform bj.raise('invalid_payload', '{"badType": "valid"}');
  end if;
  v_valid := (p ->> 'valid')::boolean;
  v_index := bj.p_int(p, 'categoryIndex');
  v_target := bj.p_uuid(p, 'userId');
  perform bj.require_member(bj.p_uuid(p, 'roomId'), v_uid);
  v_room := bj.lock_room(bj.p_uuid(p, 'roomId'));
  -- A review timer that has run out closes its screen first (as in submit_reviews).
  perform bj.advance(v_room.id, false);
  select * into v_room from public.rooms where id = v_room.id;

  select * into v_round from public.rounds
   where id = bj.p_uuid(p, 'roundId') and room_id = v_room.id;
  if v_round.id is null or v_round.state <> 'VALIDATING' then
    perform bj.raise('wrong_state');
  end if;
  if not coalesce((v_room.settings ->> 'hostOverride')::boolean, false) then
    perform bj.raise('override_disabled');
  end if;
  if v_room.host_id <> v_uid then
    perform bj.raise('not_host');
  end if;
  if v_index not between 0 and pg_catalog.jsonb_array_length(v_round.categories) - 1 then
    perform bj.raise('invalid_payload', '{"field": "categoryIndex"}');
  end if;
  if v_target = v_uid or not exists (
       select 1 from public.answers a
        where a.round_id = v_round.id and a.category_index = v_index and a.user_id = v_target
          and a.normalized <> '' and a.auto_invalid_reason is null) then
    perform bj.raise('invalid_payload', '{"field": "userId"}');
  end if;

  update public.answers set host_override = v_valid
   where round_id = v_round.id and category_index = v_index and user_id = v_target;
  if v_index < v_round.review_category_index then
    perform bj.close_category(v_round.id, v_index);
  end if;
  return '{"ok": true}';
end
$$;

call bj.lockdown();
