-- BJ-160 · Public rooms and Snabbspel (FR-029), protocol 8.
-- * Behind the `publicRooms` flag (default off, D8): with the flag off nobody can list, quick-play
--   or take a seat in a public room (feature_disabled).
-- * Only players who confirmed they are 13+ (FR-005) can list or join public rooms (age_required).
--   The seat check is a trigger on room_players, so join_room, quick_play and every later path are
--   covered.
-- * Public rooms are phrases-only (free text is never allowed) and have no password.
-- * quick_play joins the fullest open public room with space in the requested language, or creates
--   a public room with the default settings.

alter table public.rooms add column is_public boolean not null default false;
create index rooms_public_open_idx on public.rooms (created_at)
  where is_public and state <> 'CLOSED';

-- Free text is never allowed in a public room (BJ-160 AC2).
create or replace function bj.free_chat_allowed(p_room_id uuid, p_host uuid) returns boolean
language sql stable
set search_path = ''
as $$
  select bj.free_text_chat_enabled()
     and bj.room_all_age_confirmed(p_room_id, p_host)
     and not coalesce((select is_public from public.rooms where id = p_room_id), false)
$$;

-- Public rooms: no password, and the chat stays on phrases (runs before rooms_chat_mode by name).
create or replace function bj.tg_rooms_public() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_public then
    if new.password_hash is not null then
      perform bj.invalid_setting('password');
    end if;
    if new.settings ->> 'chatMode' = 'free' then
      perform bj.invalid_setting('chatMode');
    end if;
  end if;
  return new;
end
$$;

create trigger rooms_aa_public before insert or update of settings, password_hash, is_public
  on public.rooms for each row execute function bj.tg_rooms_public();

-- Taking a seat in a public room needs the flag and a 13+ confirmation (BJ-160 AC1, AC2).
create or replace function bj.check_public_access(p_uid uuid) returns void
language plpgsql stable
set search_path = ''
as $$
begin
  if not bj.flag('publicRooms', false) then
    perform bj.raise('feature_disabled');
  end if;
  if not exists (select 1 from public.profiles where id = p_uid and age_confirmed) then
    perform bj.raise('age_required');
  end if;
end
$$;

create or replace function bj.tg_room_players_public() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (tg_op = 'INSERT' or (old.left_at is not null and new.left_at is null))
     and exists (select 1 from public.rooms where id = new.room_id and is_public) then
    perform bj.check_public_access(new.user_id);
  end if;
  return new;
end
$$;

create trigger room_players_public before insert or update of left_at on public.room_players
  for each row execute function bj.tg_room_players_public();

-- Open public rooms the caller could join now, fullest first.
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
   order by pc.present desc, r.created_at, r.id
$$;

-------------------------------------------------------------------------------------------------
-- RPC: list_public_rooms({ lang? }) → { rooms: { code, playerCount, maxPlayers, inGame, rounds,
--                                                categoryCount }[] } (at most 20)
-------------------------------------------------------------------------------------------------
create or replace function public.list_public_rooms(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_lang text;
begin
  perform bj.check_payload(p, array['lang']);
  v_lang := bj.p_lang(p);
  perform bj.ensure_profile_row(v_uid);
  perform bj.check_not_banned(v_uid);
  perform bj.check_public_access(v_uid);
  return pg_catalog.jsonb_build_object('rooms', coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'code', r.code, 'playerCount', r.present, 'maxPlayers', r.max_players,
             'inGame', r.in_game, 'rounds', r.rounds, 'categoryCount', r.category_count))
      from (select * from bj.public_rooms_for(v_uid, v_lang) limit 20) r), '[]'::jsonb));
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: quick_play({ lang? }) → RoomSnapshot
-------------------------------------------------------------------------------------------------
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

  select code into v_code from bj.public_rooms_for(v_uid, v_lang) limit 1;
  if v_code is not null then
    begin
      return bj.join_room_inner(v_uid, pg_catalog.jsonb_build_object('code', v_code));
    exception when sqlstate 'P0001' then
      -- Lost a race for the last seat: fall through and open a new room.
      get stacked diagnostics v_message = message_text, v_detail = pg_exception_detail;
      if v_message <> 'room_full' then
        return bj.committed_error(v_message, v_detail);
      end if;
    end;
  end if;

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
  perform bj.bump_usage('rooms_created');
  return bj.room_snapshot(v_room_id, v_uid);
end
$$;

-- PROTOCOL_VERSION of packages/protocol (8: public rooms and quick play). Bump together.
create or replace function bj.protocol_version() returns integer
language sql immutable
set search_path = ''
as $$
  select 8
$$;

call bj.lockdown();
