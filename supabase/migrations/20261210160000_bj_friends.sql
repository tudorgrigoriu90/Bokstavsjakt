-- BJ-223 · Friends list with room invites (FR-084, OQ-83).
-- * Anyone you shared a room with in the last 30 days can be asked to be friends. The other side
--   accepts or declines; either side can remove the friendship (or cancel their own request).
-- * A request both ways is a friendship at once. Friends plus open requests: at most 100.
-- * Friends invite each other to a room they sit in. An invite lives for an hour, until the friend
--   joins or dismisses it, or the room closes. A password still has to be typed.
-- * Blocks (either way) stop suggestions, requests and invites; a block ends the friendship. A
--   guest cannot invite someone the host has blocked. Muting changes nothing here.
-- * Rows reference profiles with on delete cascade, so "Radera mina data" removes them on both
--   sides; export_my_data lists them (`friends`, `roomInvites`).

create table public.friendships (
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null check (status in ('pending', 'accepted')),
  created_at timestamptz not null,
  accepted_at timestamptz,
  primary key (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);
-- One row per pair, whoever asked.
create unique index friendships_pair_key on public.friendships
  (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index friendships_addressee_idx on public.friendships (addressee_id);

create table public.room_invites (
  room_id uuid not null references public.rooms (id) on delete cascade,
  from_id uuid not null references public.profiles (id) on delete cascade,
  to_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null,
  primary key (room_id, from_id, to_id)
);
create index room_invites_to_idx on public.room_invites (to_id, created_at);
create index room_invites_from_idx on public.room_invites (from_id);

alter table public.friendships enable row level security;
alter table public.room_invites enable row level security;

-------------------------------------------------------------------------------------------------
-- Helpers
-------------------------------------------------------------------------------------------------
create or replace function bj.blocked_either(p_a uuid, p_b uuid) returns boolean
language sql stable
set search_path = ''
as $$
  select exists (select 1 from public.blocks
                  where kind = 'block'
                    and ((user_id = p_a and blocked_user_id = p_b)
                      or (user_id = p_b and blocked_user_id = p_a)))
$$;

-- Last time the two sat in the same room (seat taken within the last 30 days), or null.
create or replace function bj.last_played_together(p_a uuid, p_b uuid) returns timestamptz
language sql stable
set search_path = ''
as $$
  select max(greatest(x.joined_at, y.joined_at))
    from public.room_players x
    join public.room_players y on y.room_id = x.room_id and y.user_id = p_b
   where x.user_id = p_a and greatest(x.joined_at, y.joined_at) > bj.now() - interval '30 days'
$$;

create or replace function bj.friendship(p_a uuid, p_b uuid) returns public.friendships
language sql stable
set search_path = ''
as $$
  select * from public.friendships
   where (requester_id = p_a and addressee_id = p_b) or (requester_id = p_b and addressee_id = p_a)
$$;

create or replace function bj.are_friends(p_a uuid, p_b uuid) returns boolean
language sql stable
set search_path = ''
as $$
  select coalesce((bj.friendship(p_a, p_b)).status = 'accepted', false)
$$;

create or replace function bj.person_json(p_uid uuid) returns jsonb
language sql stable
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object('userId', id, 'nickname', nickname, 'avatar', avatar)
    from public.profiles where id = p_uid
$$;

-- A block ends the friendship and drops pending invites both ways.
create or replace function bj.tg_blocks_friends() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.kind = 'block' then
    delete from public.friendships
     where (requester_id = new.user_id and addressee_id = new.blocked_user_id)
        or (requester_id = new.blocked_user_id and addressee_id = new.user_id);
    delete from public.room_invites
     where (from_id = new.user_id and to_id = new.blocked_user_id)
        or (from_id = new.blocked_user_id and to_id = new.user_id);
  end if;
  return null;
end
$$;
create trigger blocks_friends after insert or update of kind on public.blocks
  for each row execute function bj.tg_blocks_friends();

-------------------------------------------------------------------------------------------------
-- RPC: get_friends({}) → { friends, incoming, outgoing, suggestions }
-------------------------------------------------------------------------------------------------
create or replace function public.get_friends(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
begin
  perform bj.check_payload(p, '{}');
  return pg_catalog.jsonb_build_object(
    'friends', coalesce((
      select pg_catalog.jsonb_agg(bj.person_json(o.id)
               || pg_catalog.jsonb_build_object('since', bj.iso(f.accepted_at))
               order by pr.nickname, o.id)
        from public.friendships f
        cross join lateral (select case when f.requester_id = v_uid then f.addressee_id
                                        else f.requester_id end as id) o
        join public.profiles pr on pr.id = o.id
       where v_uid in (f.requester_id, f.addressee_id) and f.status = 'accepted'), '[]'),
    'incoming', coalesce((
      select pg_catalog.jsonb_agg(bj.person_json(f.requester_id)
               || pg_catalog.jsonb_build_object('createdAt', bj.iso(f.created_at))
               order by f.created_at desc, f.requester_id)
        from public.friendships f
       where f.addressee_id = v_uid and f.status = 'pending'), '[]'),
    'outgoing', coalesce((
      select pg_catalog.jsonb_agg(bj.person_json(f.addressee_id)
               || pg_catalog.jsonb_build_object('createdAt', bj.iso(f.created_at))
               order by f.created_at desc, f.addressee_id)
        from public.friendships f
       where f.requester_id = v_uid and f.status = 'pending'), '[]'),
    'suggestions', coalesce((
      select pg_catalog.jsonb_agg(bj.person_json(s.id)
               || pg_catalog.jsonb_build_object('lastPlayedAt', bj.iso(s.at))
               order by s.at desc, s.id)
        from (select y.user_id as id, max(greatest(x.joined_at, y.joined_at)) as at
                from public.room_players x
                join public.room_players y on y.room_id = x.room_id and y.user_id <> v_uid
               where x.user_id = v_uid
                 and greatest(x.joined_at, y.joined_at) > bj.now() - interval '30 days'
                 and (bj.friendship(v_uid, y.user_id)).status is null
                 and not bj.blocked_either(v_uid, y.user_id)
               group by y.user_id
               order by 2 desc, 1
               limit 20) s), '[]'));
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: send_friend_request({ userId }) → { status: 'pending' | 'accepted' }
-------------------------------------------------------------------------------------------------
create or replace function public.send_friend_request(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_other uuid;
  v_f public.friendships;
begin
  perform bj.check_payload(p, array['userId'], array['userId']);
  v_other := bj.p_uuid(p, 'userId');
  if v_other = v_uid or not exists (select 1 from public.profiles where id = v_other) then
    perform bj.raise('invalid_payload', '{"field": "userId"}');
  end if;
  perform bj.check_not_banned(v_uid);

  v_f := bj.friendship(v_uid, v_other);
  if v_f.status = 'accepted' or (v_f.status = 'pending' and v_f.requester_id = v_uid) then
    return pg_catalog.jsonb_build_object('status', v_f.status);
  end if;
  if bj.blocked_either(v_uid, v_other) then
    perform bj.raise('friend_not_allowed');
  end if;
  if v_f.status = 'pending' then -- they asked me first: that is a yes both ways
    update public.friendships set status = 'accepted', accepted_at = bj.now()
     where requester_id = v_other and addressee_id = v_uid;
    return '{"status": "accepted"}';
  end if;
  if bj.last_played_together(v_uid, v_other) is null then
    perform bj.raise('friend_not_allowed');
  end if;
  if (select count(*) from public.friendships
       where v_uid in (requester_id, addressee_id)) >= 100 then
    perform bj.raise('friend_limit');
  end if;
  perform bj.ensure_profile_row(v_uid);
  insert into public.friendships (requester_id, addressee_id, status, created_at)
  values (v_uid, v_other, 'pending', bj.now());
  return '{"status": "pending"}';
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: respond_friend_request({ userId, accept }) → { ok: true }
-------------------------------------------------------------------------------------------------
create or replace function public.respond_friend_request(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_other uuid;
  v_accept boolean;
begin
  perform bj.check_payload(p, array['userId', 'accept'], array['userId', 'accept']);
  v_other := bj.p_uuid(p, 'userId');
  if pg_catalog.jsonb_typeof(p -> 'accept') <> 'boolean' then
    perform bj.raise('invalid_payload', '{"field": "accept"}');
  end if;
  v_accept := (p ->> 'accept')::boolean;
  if not exists (select 1 from public.friendships
                  where requester_id = v_other and addressee_id = v_uid and status = 'pending') then
    perform bj.raise('invalid_payload', '{"field": "userId"}');
  end if;
  if v_accept then
    update public.friendships set status = 'accepted', accepted_at = bj.now()
     where requester_id = v_other and addressee_id = v_uid;
  else
    delete from public.friendships where requester_id = v_other and addressee_id = v_uid;
  end if;
  return '{"ok": true}';
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: remove_friend({ userId }) → { ok: true }: ends a friendship or cancels my own request.
-------------------------------------------------------------------------------------------------
create or replace function public.remove_friend(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_other uuid;
begin
  perform bj.check_payload(p, array['userId'], array['userId']);
  v_other := bj.p_uuid(p, 'userId');
  delete from public.friendships
   where (requester_id = v_uid and addressee_id = v_other)
      or (requester_id = v_other and addressee_id = v_uid and status = 'accepted');
  delete from public.room_invites
   where (from_id = v_uid and to_id = v_other) or (from_id = v_other and to_id = v_uid);
  return '{"ok": true}';
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: invite_friend({ roomId, userId }) → { ok: true }
-------------------------------------------------------------------------------------------------
create or replace function bj.invite_friend(p_uid uuid, p_room uuid, p_friend uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_host uuid;
begin
  select host_id into v_host from public.rooms where id = p_room and state <> 'CLOSED';
  if not found then
    perform bj.raise('room_not_found');
  end if;
  if not exists (select 1 from public.room_players
                  where room_id = p_room and user_id = p_uid and left_at is null) then
    perform bj.raise('not_member');
  end if;
  if not bj.are_friends(p_uid, p_friend) or bj.blocked_either(p_uid, p_friend)
     or exists (select 1 from public.blocks
                 where user_id = v_host and blocked_user_id = p_friend and kind = 'block') then
    perform bj.raise('friend_not_allowed');
  end if;
  delete from public.room_invites where created_at < bj.now() - interval '1 day';
  insert into public.room_invites (room_id, from_id, to_id, created_at)
  values (p_room, p_uid, p_friend, bj.now())
  on conflict (room_id, from_id, to_id) do update set created_at = excluded.created_at;
end
$$;

create or replace function public.invite_friend(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
begin
  perform bj.check_payload(p, array['roomId', 'userId'], array['roomId', 'userId']);
  perform bj.check_not_banned(v_uid);
  perform bj.invite_friend(v_uid, bj.p_uuid(p, 'roomId'), bj.p_uuid(p, 'userId'));
  return '{"ok": true}';
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: get_room_invites({}) → { invites: { roomId, code, userId, nickname, avatar, createdAt }[] }
-------------------------------------------------------------------------------------------------
create or replace function public.get_room_invites(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
begin
  perform bj.check_payload(p, '{}');
  return pg_catalog.jsonb_build_object('invites', coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('roomId', r.id, 'code', r.code)
             || bj.person_json(i.from_id)
             || pg_catalog.jsonb_build_object('createdAt', bj.iso(i.created_at))
             order by i.created_at desc, i.from_id)
      from public.room_invites i
      join public.rooms r on r.id = i.room_id
     where i.to_id = v_uid
       and i.created_at > bj.now() - interval '1 hour'
       and r.state <> 'CLOSED'
       and bj.are_friends(v_uid, i.from_id)
       and not bj.blocked_either(v_uid, i.from_id)
       and not exists (select 1 from public.room_players
                        where room_id = r.id and user_id = v_uid and left_at is null)), '[]'));
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: dismiss_room_invite({ roomId, userId }) → { ok: true }
-------------------------------------------------------------------------------------------------
create or replace function public.dismiss_room_invite(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
begin
  perform bj.check_payload(p, array['roomId', 'userId'], array['roomId', 'userId']);
  delete from public.room_invites
   where room_id = bj.p_uuid(p, 'roomId') and from_id = bj.p_uuid(p, 'userId') and to_id = v_uid;
  return '{"ok": true}';
end
$$;

-------------------------------------------------------------------------------------------------
-- Export (BJ-252 … BJ-344) plus friends and room invites (BJ-223).
-------------------------------------------------------------------------------------------------
create or replace function public.export_my_data(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_today date := bj.stockholm_date(bj.now());
begin
  perform bj.check_payload(p, '{}');
  return pg_catalog.jsonb_build_object(
    'exportedAt', bj.iso(bj.now()),
    'profile', coalesce(bj.profile_json(v_uid), '{}'::jsonb)
      || coalesce((select pg_catalog.jsonb_build_object(
                     'chatMutedUntil', bj.iso(chat_muted_until),
                     'bannedUntil', bj.iso(banned_until),
                     'banReason', ban_reason)
                     from public.profiles where id = v_uid), '{}'::jsonb),
    'stats', public.get_my_stats('{}'),
    'extendedStats', bj.extended_stats_json(v_uid),
    'categorySets', coalesce((
      select pg_catalog.jsonb_agg(bj.category_set_json(s) order by s.created_at, s.id)
        from public.category_sets s where s.owner_id = v_uid), '[]'),
    'entitlements', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'productId', product_id, 'active', active, 'source', source,
               'expiresAt', bj.iso(expires_at), 'updatedAt', bj.iso(updated_at))
               order by product_id)
        from public.entitlements where user_id = v_uid), '[]'),
    'entitlementLog', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'productId', product_id, 'eventType', event_type, 'active', active,
               'expiresAt', bj.iso(expires_at), 'createdAt', bj.iso(created_at))
               order by created_at, id)
        from public.entitlement_log where user_id = v_uid), '[]'),
    'blocks', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'userId', blocked_user_id, 'kind', kind, 'createdAt', bj.iso(created_at))
               order by created_at, blocked_user_id)
        from public.blocks where user_id = v_uid), '[]'),
    'reportsAuthored', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'targetId', target_id, 'roomId', room_id, 'reason', reason,
               'snapshot', snapshot #>> '{}', 'status', status,
               'createdAt', bj.iso(created_at)) order by created_at, id)
        from public.moderation_reports where reporter_id = v_uid), '[]'),
    'dailyAnswers', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'lang', da.lang,
               'date', pg_catalog.to_char(da.date, 'YYYY-MM-DD'),
               'answers', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                                     'text', a ->> 'text', 'valid', a ->> 'norm' is not null)
                                     order by o), '[]')
                             from pg_catalog.jsonb_array_elements(da.answers)
                                  with ordinality x (a, o)),
               'result', bj.daily_result(da.date, v_uid, da.lang),
               'submittedAt', bj.iso(da.submitted_at)) order by da.date, da.lang)
        from public.daily_answers da
       where da.user_id = v_uid and da.date >= v_today - 7), '[]'),
    'coPlayers', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'userId', co_player_id, 'lastPlayedAt', bj.iso(last_played_at))
               order by last_played_at desc, co_player_id)
        from public.co_players where user_id = v_uid), '[]'),
    'activeMonths', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.to_char(month, 'YYYY-MM') order by month)
        from public.usage_active_users where user_id = v_uid), '[]'),
    'leagues', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'lang', lang, 'tier', bj.league_tier_name(tier)) order by lang)
        from public.league_members where user_id = v_uid), '[]'),
    'leagueHistory', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'lang', lang, 'season', pg_catalog.to_char(season, 'YYYY-MM'),
               'tier', bj.league_tier_name(tier), 'points', points, 'rank', rank,
               'outcome', outcome) order by season, lang)
        from public.league_history where user_id = v_uid), '[]'),
    'privateLeagues', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'name', l.name, 'code', l.code, 'lang', l.lang,
               'createdByMe', l.created_by = v_uid, 'joinedAt', bj.iso(m.joined_at))
               order by m.joined_at, l.id)
        from public.private_league_members m
        join public.private_leagues l on l.id = m.league_id
       where m.user_id = v_uid), '[]'),
    'streakShields', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'lang', lang, 'date', pg_catalog.to_char(date, 'YYYY-MM-DD')) order by date, lang)
        from public.daily_streak_shields where user_id = v_uid), '[]'),
    'friends', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'userId', case when requester_id = v_uid then addressee_id else requester_id end,
               'status', status, 'requestedByMe', requester_id = v_uid,
               'createdAt', bj.iso(created_at)) order by created_at, requester_id, addressee_id)
        from public.friendships where v_uid in (requester_id, addressee_id)), '[]'),
    'roomInvites', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'roomId', room_id, 'fromUserId', from_id, 'toUserId', to_id,
               'createdAt', bj.iso(created_at)) order by created_at, room_id, from_id, to_id)
        from public.room_invites where v_uid in (from_id, to_id)), '[]'));
end
$$;

-- PROTOCOL_VERSION of packages/protocol (13: friends and room invites). Bump together.
create or replace function bj.protocol_version() returns integer
language sql immutable
set search_path = ''
as $$
  select 13
$$;

call bj.lockdown();
