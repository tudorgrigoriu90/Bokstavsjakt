-- BJ-382 (audit REV-5) · Snabbspel cannot be captured by a host who never starts.
-- * quick_play skips rooms the caller left in the last 10 minutes and lobbies created more than
--   3 minutes ago (a game in progress is still offered); full rooms were already skipped.
-- * Losing the last seat (room_full, or a block that appeared meanwhile) tries the next room
--   (up to 5) before a new one is opened.
-- * Opening a room counts against the room-creation limit (roomCreatePerHour) like create_room.
-- list_public_rooms is unchanged: the list shows every open room the caller may join.

create or replace function public.quick_play(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_lang text;
  v_profile public.profiles;
  v_code text;
  v_room_id uuid;
  v_settings jsonb;
  v_attempt integer := 0;
  v_message text;
  v_detail text;
begin
  perform bj.check_payload(p, array['lang']);
  v_lang := bj.p_lang(p);
  v_profile := bj.ensure_profile_row(v_uid);
  perform bj.check_not_banned(v_uid);
  perform bj.check_public_access(v_uid);
  -- Counts against the join budget (30 / hour, OQ-10).
  perform bj.rate_limit_check(v_uid, 'join_room', '', bj.config_int('limits', 'joinPerHour', 30),
                              interval '1 hour');
  perform bj.rate_limit_record(v_uid, 'join_room');

  -- Already seated in an open public room: back to it.
  select r.id into v_room_id
    from public.room_players rp join public.rooms r on r.id = rp.room_id
   where rp.user_id = v_uid and rp.left_at is null and r.is_public
     and r.state not in ('CLOSED', 'GAME_OVER') and r.settings ->> 'language' = v_lang
   order by rp.joined_at desc limit 1;
  if found then
    return bj.room_snapshot(v_room_id, v_uid);
  end if;

  -- BJ-382: skip rooms I left in the last 10 minutes and lobbies waiting more than 3 minutes
  -- (a host who never starts); a lost race for the last seat tries the next room.
  for v_code in
    select f.code from bj.public_rooms_for(v_uid, v_lang) f
     where (f.in_game or f.created_at > bj.now() - interval '3 minutes')
       and not exists (select 1 from public.room_players me
                        where me.room_id = f.id and me.user_id = v_uid
                          and me.left_at > bj.now() - interval '10 minutes')
     limit 5
  loop
    begin
      return bj.join_room_inner(v_uid, pg_catalog.jsonb_build_object('code', v_code));
    exception when sqlstate 'P0001' then
      get stacked diagnostics v_message = message_text, v_detail = pg_exception_detail;
      if v_message not in ('room_full', 'blocked') then
        return bj.committed_error(v_message, v_detail);
      end if;
    end;
  end loop;

  -- Opening a room counts against the room-creation limit like create_room.
  perform bj.rate_limit_check(v_uid, 'create_room', '',
    bj.config_int('limits', 'roomCreatePerHour', 10), interval '1 hour');
  v_settings := bj.default_settings(v_lang);
  loop
    v_attempt := v_attempt + 1;
    begin
      insert into public.rooms (code, host_id, settings, max_players, is_public, created_at,
                                last_activity_at)
      values (bj.generate_room_code(), v_uid, v_settings, (v_settings ->> 'maxPlayers')::integer,
              true, bj.now(), bj.now())
      returning id into v_room_id;
      exit;
    exception when unique_violation then
      if v_attempt >= 10 then
        raise;
      end if;
    end;
  end loop;
  insert into public.room_players (room_id, user_id, nickname, avatar, joined_at, last_seen_at)
  values (v_room_id, v_uid, v_profile.nickname, v_profile.avatar, bj.now(), bj.now());
  perform bj.rate_limit_record(v_uid, 'create_room');
  perform bj.bump_usage('rooms_created');
  return bj.room_snapshot(v_room_id, v_uid);
end
$$;

call bj.lockdown();
