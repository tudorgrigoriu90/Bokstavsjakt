-- BJ-415 · Owner decision 2026-12-11: during the day the daily leaderboard is an intermediate
-- one (live totals and ranks, final = false); at midnight it becomes the final list. A player's
-- own result shows the intermediate total and rank too. Only the points per answer (which
-- answers are rare) stay hidden until the day is final, so a second account still learns
-- nothing about single answers (BJ-405).

create or replace function bj.daily_result(p_date date, p_uid uuid, p_lang text default 'sv')
returns jsonb
language plpgsql stable
set search_path = ''
as $$
declare
  v_c public.daily_challenges;
  v_a public.daily_answers;
  v_r jsonb;
begin
  select * into v_c from public.daily_challenges where lang = p_lang and date = p_date;
  select * into v_a from public.daily_answers
   where lang = p_lang and date = p_date and user_id = p_uid;
  if v_a.user_id is null then
    return null;
  end if;
  if v_c.finalized_at is not null and v_a.result is not null then
    return v_a.result || pg_catalog.jsonb_build_object(
      'streak', bj.daily_streak(p_uid, p_lang), 'final', true);
  end if;
  v_r := bj.daily_scored(p_date, p_uid, p_lang);
  if v_c.finalized_at is not null then
    return v_r || '{"final": true}';
  end if;
  -- Intermediate: total and rank as they stand now; which answers are rare stays hidden.
  return v_r || pg_catalog.jsonb_build_object(
    'answers', coalesce((select pg_catalog.jsonb_agg(e || '{"points": 0}' order by o)
                           from pg_catalog.jsonb_array_elements(v_r -> 'answers')
                                with ordinality x (e, o)), '[]'),
    'final', false);
end
$$;

create or replace function public.get_daily_leaderboard(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_date date;
  v_lang text;
  v_board jsonb;
begin
  perform bj.check_payload(p, array['date', 'lang'], array['date']);
  v_date := bj.p_date(p, 'date');
  v_lang := bj.p_lang(p);

  with b as materialized (select * from bj.daily_board(v_date, v_lang))
  select pg_catalog.jsonb_build_object(
    'top', coalesce((
      select pg_catalog.jsonb_agg(bj.leaderboard_row(t.user_id, t.points, t.rank)
                                  order by t.rank, t.submitted_at, t.user_id)
        from (select * from b order by rank, submitted_at, user_id limit 100) t), '[]'),
    'me', (select bj.leaderboard_row(b.user_id, b.points, b.rank) from b where b.user_id = v_uid),
    'friends', coalesce((
      select pg_catalog.jsonb_agg(bj.leaderboard_row(b.user_id, b.points, b.rank)
                                  order by b.rank, b.submitted_at, b.user_id)
        from b
       where bj.friends_opted_in(v_uid)
         and (b.user_id = v_uid
              or (bj.friends_opted_in(b.user_id)
                  and exists (select 1 from public.co_players cp
                               where cp.user_id = v_uid and cp.co_player_id = b.user_id
                                 and cp.last_played_at > bj.now() - interval '30 days')))), '[]'))
    into v_board;
  return v_board || pg_catalog.jsonb_build_object('final', exists (
    select 1 from public.daily_challenges
     where lang = v_lang and date = v_date and finalized_at is not null));
end
$$;

call bj.lockdown();
