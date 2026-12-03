-- BJ-182 · Server-side validity and scoring (FR-052, PRD §6.7–6.8): each closed review screen
-- decides its answers (bj.decide_validity), the end of the round scores every category
-- (bj.score_category, 10 / 5 / 0, 15 with "Ensam kvar") and adds to the totals; snapshots in
-- ROUND_RESULTS and GAME_OVER carry the RoundResult of the round just played.

-- A review screen closes: validity and the counted reports of every answer in the category.
-- Eligible reviewers are the round's participants still in the room (game-core decideValidity).
create or replace function bj.close_category(p_round_id uuid, p_category integer) returns void
language sql
set search_path = ''
as $$
  with active as (
    select array(select rp.user_id::text from public.rounds rd
                   join public.room_players rp on rp.room_id = rd.room_id
                    and rp.user_id = any (rd.participants)
                  where rd.id = p_round_id and rp.left_at is null) as ids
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

-- The round ends: points per answer per category, then each player's total.
create or replace function bj.finish_round(p_round_id uuid) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_round public.rounds;
  v_settings jsonb;
  v_users uuid[];
  v_scored jsonb;
  c integer;
begin
  select * into v_round from public.rounds where id = p_round_id;
  select settings into v_settings from public.rooms where id = v_round.room_id;
  for c in 0 .. pg_catalog.jsonb_array_length(v_round.categories) - 1 loop
    v_users := array(select user_id from public.answers
                      where round_id = p_round_id and category_index = c order by user_id);
    v_scored := bj.score_category(
      (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                'text', a.text, 'valid', coalesce(a.is_valid, false)) order by a.user_id), '[]')
         from public.answers a where a.round_id = p_round_id and a.category_index = c),
      coalesce((v_settings ->> 'soleSurvivorBonus')::boolean, false),
      v_settings ->> 'language');
    update public.answers a
       set points = (v_scored -> 'points' ->> (pg_catalog.array_position(v_users, a.user_id) - 1))::integer
     where a.round_id = p_round_id and a.category_index = c;
  end loop;

  update public.room_players rp
     set score_total = rp.score_total + s.points
    from (select user_id, sum(points)::integer as points from public.answers
           where round_id = p_round_id group by user_id) s
   where rp.room_id = v_round.room_id and rp.user_id = s.user_id;

  update public.rounds set state = 'DONE', finished_at = bj.now(), review_category_index = null,
                           review_deadline_at = null
   where id = p_round_id;
end
$$;

-- RoundResult[] for ROUND_RESULTS / GAME_OVER: the round just played (the payload stays bounded
-- in big rooms; totals and shared ranks cover the whole game). Players present, best first;
-- rank is shared on equal totals, prevRank the rank before this round (null in round 1).
create or replace function bj.round_results(p_room_id uuid) returns jsonb
language sql stable
set search_path = ''
as $$
  with rd as (
    select rd.* from public.rounds rd join public.rooms r on r.id = rd.room_id
     where rd.room_id = p_room_id and rd.number = r.current_round and rd.state = 'DONE'
  ), pts as (
    select rp.user_id, rp.joined_at, rp.score_total as total,
           coalesce((select sum(a.points)::integer from public.answers a
                      where a.round_id = (select id from rd) and a.user_id = rp.user_id), 0) as points
      from public.room_players rp
     where rp.room_id = p_room_id and rp.left_at is null
  ), ranked as (
    select pts.*, rank() over (order by total desc) as rnk,
           rank() over (order by total - points desc) as prev
      from pts
  )
  select pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'roundNumber', rd.number,
      'letter', rd.letter,
      'players', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                     'userId', user_id, 'points', points, 'total', total, 'rank', rnk,
                     'prevRank', case when rd.number > 1 then prev end)
                   order by total desc, joined_at, user_id), '[]') from ranked),
      'categories', (
        select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                 'index', c.i - 1,
                 'name', c.cat ->> 'name',
                 'answers', (
                   select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                       'userId', a.user_id,
                       'text', a.display_text,
                       'valid', coalesce(a.is_valid, false),
                       'points', coalesce(a.points, 0),
                       'reason', case
                         when a.auto_invalid_reason is not null then a.auto_invalid_reason
                         when a.host_override = false then 'host'
                         when not coalesce(a.is_valid, false) then 'reported'
                       end,
                       'reports', a.report_count,
                       'hostOverride', a.host_override)
                     order by rp.joined_at, a.user_id), '[]')
                     from public.answers a
                     left join public.room_players rp on rp.room_id = p_room_id and rp.user_id = a.user_id
                    where a.round_id = rd.id and a.category_index = c.i - 1))
               order by c.i)
          from pg_catalog.jsonb_array_elements(rd.categories) with ordinality c (cat, i))))
    from rd
$$;

call bj.lockdown();
