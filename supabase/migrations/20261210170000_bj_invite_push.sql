-- BJ-241 · Room invite push from a friend (FR-101, ADR 0010, OQ-84).
-- * Opt-in: the app calls set_push_token only after the player turns "Inbjudningar från vänner"
--   on in Settings and the OS grants permission. Turning it off deletes the token (and anything
--   still queued for them). Players who never opt in have no row (NFR-PRIV-1). The token cascades
--   with the profile, so "Radera mina data" removes it; the export lists it (`pushToken`).
-- * A token is one device: registering it moves it to the account that registered it last.
-- * invite_friend queues one push in push_outbox when the friend opted in, at most one per friend
--   per 10 minutes (rate_limit_events 'invite_push', scope = friend). Blocks: invite_friend already
--   refuses across a block, and a block drops anything still queued between the two.
-- * The push-sender Edge Function (service role) claims the queue with claim_push_outbox and sends
--   through the Expo push service; drop_push_token forgets tokens Expo calls unregistered. Queued
--   pushes older than 15 minutes are dropped: a late room invite is useless.
-- * When pg_net and pg_cron exist, a job pokes the sender every minute while the queue is not
--   empty. Its URL is app_config 'pushSender' {"url": …}; without it nothing is sent.

create table public.push_tokens (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  token text not null unique check (token ~ '^(Exponent|Expo)PushToken\[[A-Za-z0-9_-]{1,200}\]$'),
  lang text not null,
  created_at timestamptz not null,
  updated_at timestamptz not null
);

create table public.push_outbox (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  from_id uuid references public.profiles (id) on delete cascade,
  payload jsonb not null check (pg_catalog.jsonb_typeof(payload) = 'object'),
  created_at timestamptz not null
);
create index push_outbox_user_idx on public.push_outbox (user_id);
create index push_outbox_from_idx on public.push_outbox (from_id);

alter table public.push_tokens enable row level security;
alter table public.push_outbox enable row level security;

-------------------------------------------------------------------------------------------------
-- RPC: set_push_token({ token: string | null, lang? }) → { ok: true }
-------------------------------------------------------------------------------------------------
create or replace function public.set_push_token(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_token text;
  v_lang text;
begin
  perform bj.check_payload(p, array['token', 'lang'], '{}');
  if not p ? 'token' then -- required, but null is a value here (it opts out)
    perform bj.raise('invalid_payload', '{"missingKey": "token"}');
  end if;
  if pg_catalog.jsonb_typeof(p -> 'token') = 'null' then
    delete from public.push_tokens where user_id = v_uid;
    delete from public.push_outbox where user_id = v_uid;
    return '{"ok": true}';
  end if;
  v_token := bj.p_text(p, 'token');
  if v_token is null or v_token !~ '^(Exponent|Expo)PushToken\[[A-Za-z0-9_-]{1,200}\]$' then
    perform bj.raise('invalid_payload', '{"field": "token"}');
  end if;
  v_lang := coalesce(bj.p_text(p, 'lang'), 'sv');
  if v_lang not in ('sv', 'en', 'ro') then -- the app language the push is written in
    perform bj.raise('invalid_payload', '{"field": "lang"}');
  end if;
  perform bj.ensure_profile_row(v_uid);
  delete from public.push_tokens where token = v_token and user_id <> v_uid;
  insert into public.push_tokens (user_id, token, lang, created_at, updated_at)
  values (v_uid, v_token, v_lang, bj.now(), bj.now())
  on conflict (user_id) do update
    set token = excluded.token, lang = excluded.lang, updated_at = excluded.updated_at;
  return '{"ok": true}';
end
$$;

-- Queues a room-invite push to a friend who opted in, at most one per friend per 10 minutes.
create or replace function bj.queue_invite_push(p_uid uuid, p_room uuid, p_friend uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.push_tokens where user_id = p_friend) then
    return;
  end if;
  if exists (select 1 from public.rate_limit_events
              where user_id = p_uid and action = 'invite_push' and scope = p_friend::text
                and created_at > bj.now() - interval '10 minutes') then
    return;
  end if;
  perform bj.rate_limit_record(p_uid, 'invite_push', p_friend::text);
  insert into public.push_outbox (user_id, from_id, payload, created_at)
  select p_friend, p_uid,
         pg_catalog.jsonb_build_object('kind', 'room_invite', 'code', r.code,
                                       'fromNickname', pr.nickname),
         bj.now()
    from public.rooms r, public.profiles pr
   where r.id = p_room and pr.id = p_uid;
end
$$;

-- invite_friend (BJ-223) now queues a push.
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
  perform bj.queue_invite_push(p_uid, p_room, p_friend);
end
$$;

-- A block also drops queued pushes between the two (BJ-223 trigger function).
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
    delete from public.push_outbox
     where (from_id = new.user_id and user_id = new.blocked_user_id)
        or (from_id = new.blocked_user_id and user_id = new.user_id);
  end if;
  return null;
end
$$;
-------------------------------------------------------------------------------------------------
-- Service-only RPCs for the push-sender Edge Function.
-- claim_push_outbox({}) → { messages: { id, token, lang, payload }[] } (removed from the queue)
-- drop_push_token({ token }) → { ok: true }
-------------------------------------------------------------------------------------------------
create or replace function public.claim_push_outbox(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_out jsonb;
begin
  delete from public.push_outbox where created_at < bj.now() - interval '15 minutes';
  with claimed as (
    delete from public.push_outbox o
     where o.id in (select id from public.push_outbox order by id limit 500
                    for update skip locked)
    returning o.id, o.user_id, o.payload
  )
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
           'id', c.id, 'token', t.token, 'lang', t.lang, 'payload', c.payload) order by c.id), '[]')
    into v_out
    from claimed c
    join public.push_tokens t on t.user_id = c.user_id;
  return pg_catalog.jsonb_build_object('messages', v_out);
end
$$;

create or replace function public.drop_push_token(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
begin
  perform bj.check_payload(p, array['token'], array['token']);
  delete from public.push_tokens where token = bj.p_text(p, 'token');
  return '{"ok": true}';
end
$$;

insert into bj.service_rpcs (signature)
values ('public.claim_push_outbox(jsonb)'), ('public.drop_push_token(jsonb)')
on conflict do nothing;

-- Pokes the sender every minute while the queue is not empty (pg_net and app_config 'pushSender').
do $$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
  if exists (select 1 from pg_catalog.pg_namespace where nspname = 'cron')
     and exists (select 1 from pg_catalog.pg_namespace where nspname = 'net') then
    perform cron.schedule('bj-push-kick', '* * * * *', $job$
      select net.http_post(url := c.value ->> 'url', body := '{}'::jsonb)
        from public.app_config c
       where c.key = 'pushSender' and c.value ? 'url'
         and exists (select 1 from public.push_outbox)
    $job$);
  end if;
end
$$;

-- Export (BJ-252 … BJ-223) plus the push token (BJ-241).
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
        from public.room_invites where v_uid in (from_id, to_id)), '[]'),
    'pushToken', (
      select pg_catalog.jsonb_build_object('token', token, 'lang', lang,
               'updatedAt', bj.iso(updated_at))
        from public.push_tokens where user_id = v_uid));
end
$$;

-- PROTOCOL_VERSION of packages/protocol (14: invite pushes). Bump together.
create or replace function bj.protocol_version() returns integer
language sql immutable
set search_path = ''
as $$
  select 14
$$;

call bj.lockdown();
