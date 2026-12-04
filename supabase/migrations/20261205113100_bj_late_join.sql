-- BJ-154 · Late join (FR-026). join_room already seats a player who joins outside LOBBY as
-- `waiting`; they are not a participant (no answers, STOPP or review) of the running round. At
-- the next LETTER_REVEAL they are seated with 0 points, or with the lowest score of the players
-- already playing when the host chose lateJoinScore 'lowest'. A player who already took part in
-- this game (left and came back) keeps their score.
create or replace function bj.seat_waiting_players(p_room_id uuid) returns void
language sql
set search_path = ''
as $$
  update public.room_players rp
     set waiting = false,
         score_total = case
           when exists (select 1 from public.rounds rd
                         where rd.room_id = rp.room_id and rp.user_id = any (rd.participants))
             then rp.score_total
           when (select settings ->> 'lateJoinScore' from public.rooms where id = rp.room_id) = 'lowest'
             then coalesce((select min(o.score_total) from public.room_players o
                             where o.room_id = rp.room_id and o.left_at is null and not o.waiting), 0)
           else 0
         end
   where rp.room_id = p_room_id and rp.waiting and rp.left_at is null
$$;

call bj.lockdown();
