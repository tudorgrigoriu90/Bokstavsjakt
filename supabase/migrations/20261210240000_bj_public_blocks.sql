-- BJ-381 (audit REV-6) · Public rooms respect blocks against every seated player (FR-092).
-- * public_rooms_for (list_public_rooms, quick_play) skips a room where anyone seated blocked the
--   caller or was blocked by them, not only the host.
-- * Taking a seat in a public room (join_room by code, quick_play, rejoin) raises `blocked` in the
--   same case; the check lives in the room_players trigger so every path is covered.

create or replace function bj.blocked_with_seated(p_room_id uuid, p_uid uuid) returns boolean
language sql stable
set search_path = ''
as $$
  select exists (
    select 1 from public.room_players rp
      join public.blocks b
        on b.kind = 'block'
       and (b.user_id = rp.user_id and b.blocked_user_id = p_uid
            or b.user_id = p_uid and b.blocked_user_id = rp.user_id)
     where rp.room_id = p_room_id and rp.left_at is null and rp.user_id <> p_uid)
$$;

create or replace function bj.tg_room_players_public() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (tg_op = 'INSERT' or (old.left_at is not null and new.left_at is null))
     and exists (select 1 from public.rooms where id = new.room_id and is_public) then
    perform bj.check_public_access(new.user_id);
    if bj.blocked_with_seated(new.room_id, new.user_id) then
      perform bj.raise('blocked');
    end if;
  end if;
  return new;
end
$$;

create or replace function bj.public_rooms_for(p_uid uuid, p_lang text)
returns table (id uuid, code text, present integer, max_players integer, in_game boolean,
               rounds integer, category_count integer, created_at timestamptz)
language sql stable
set search_path = ''
as $$
  select r.id, r.code, pc.present, r.max_players, r.state <> 'LOBBY',
         (r.settings ->> 'rounds')::integer,
         pg_catalog.jsonb_array_length(r.settings -> 'categories'),
         r.created_at
    from public.rooms r
    cross join lateral (
      select count(*)::integer as present from public.room_players rp
       where rp.room_id = r.id and rp.left_at is null) pc
   where r.is_public
     and r.state not in ('CLOSED', 'GAME_OVER')
     and r.settings ->> 'language' = p_lang
     and pc.present < r.max_players
     and not exists (select 1 from public.room_players me
                      where me.room_id = r.id and me.user_id = p_uid
                        and me.kicked_until > bj.now())
     and not exists (select 1 from public.blocks b
                      where (b.user_id = r.host_id and b.blocked_user_id = p_uid
                             or b.user_id = p_uid and b.blocked_user_id = r.host_id)
                        and b.kind = 'block')
     and not bj.blocked_with_seated(r.id, p_uid)
   order by pc.present desc, r.created_at, r.id
$$;

call bj.lockdown();
