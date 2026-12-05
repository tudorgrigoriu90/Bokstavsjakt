-- BJ-336 · get_review carries the outcome of a closed category (OQ-51, BJ-183 AC4 outcome flash).
-- Protocol 2: every ReviewGroup has `outcome`, null while the category's review screen is open
-- and `{ valid, reports }` once it has closed (bj.close_category has decided its answers). No new
-- broadcast: the client already learns that a screen closed from `state_changed`
-- (reviewCategoryIndex moves on) and then asks get_review again.
-- A group is valid only when every member's answer is valid (they can differ: a player's own
-- report never counts against their answer); `reports` is the highest member count.
-- Also redefines bj.room_public_snapshot (BJ-130, shared) only to report protocolVersion 2.

create or replace function bj.review_outcomes(p_round_id uuid, p_category integer, p_groups jsonb)
returns jsonb
language sql stable
set search_path = ''
as $$
  select coalesce(pg_catalog.jsonb_agg(g || pg_catalog.jsonb_build_object('outcome', (
           select case when pg_catalog.count(*) > 0 and pg_catalog.count(a.is_valid) = pg_catalog.count(*)
                       then pg_catalog.jsonb_build_object(
                              'valid', pg_catalog.bool_and(a.is_valid),
                              'reports', coalesce(pg_catalog.max(a.report_count), 0)) end
             from public.answers a
            where a.round_id = p_round_id and a.category_index = p_category
              and a.user_id in (select u::uuid from pg_catalog.jsonb_array_elements_text(g -> 'userIds') u)))
           order by o), '[]')
    from pg_catalog.jsonb_array_elements(p_groups) with ordinality x (g, o)
$$;

-------------------------------------------------------------------------------------------------
-- RPC: get_review({ roomId, roundId, categoryIndex }) → { categoryIndex, groups } (protocol 2)
-------------------------------------------------------------------------------------------------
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
  v_groups := bj.review_groups(v_round.id, v_index);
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

-- Unchanged from 20261202100000_bj_create_room.sql except protocolVersion 2.
create or replace function bj.room_public_snapshot(p_room_id uuid) returns jsonb
language sql stable
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
      'protocolVersion', 2,
      'serverNow', bj.iso(bj.now()),
      'room', pg_catalog.jsonb_build_object(
        'id', r.id,
        'code', r.code,
        'hostId', r.host_id,
        'state', r.state,
        'stateVersion', r.state_version,
        'settings', r.settings,
        'hasPassword', r.password_hash is not null,
        'currentRound', r.current_round,
        'totalRounds', (r.settings ->> 'rounds')::integer,
        'deadlineAt', bj.iso(r.deadline_at),
        'hostIsPro', bj.has_pro(r.host_id)),
      'players', bj.player_views(r.id),
      'round', bj.round_view(r.id),
      'results', case when r.state in ('ROUND_RESULTS', 'GAME_OVER') then bj.round_results(r.id) end)
    from public.rooms r where r.id = p_room_id
$$;

call bj.lockdown();
