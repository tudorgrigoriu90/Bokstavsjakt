-- BJ-343 · Private friend and office leagues (Kubi Club, ADR 0009).
-- * A Club member creates a league (name 2–24 characters, profanity-checked) and shares its
--   6-character invite code (the room-code alphabet). Anyone may join with the code; creating
--   needs Club (club_required).
-- * Members see a weekly table: daily challenge points of the league's country, Monday–Sunday in
--   its time zone (frozen scores, so a day counts within the hour after it ends).
-- * Blocks and moderation: a player who blocked, or was blocked by, any member cannot join
--   (blocked). Banned players can neither create nor join. A block made later hides that member
--   from the blocker's table.
-- * Limits: 50 members per league (league_full), 10 leagues per player (league_limit). The last
--   member to leave, or to delete their account, deletes the league.

create table public.private_leagues (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  name text not null check (char_length(name) between 2 and 24),
  lang text not null references public.languages (code),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.private_league_members (
  league_id uuid not null references public.private_leagues (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (league_id, user_id)
);
create index private_league_members_user_idx on public.private_league_members (user_id);

-- The last member out deletes the league.
create or replace function bj.tg_private_league_empty() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.private_leagues l
   where l.id = old.league_id
     and not exists (select 1 from public.private_league_members m where m.league_id = l.id);
  return null;
end
$$;

create trigger private_league_members_empty after delete on public.private_league_members
  for each row execute function bj.tg_private_league_empty();

-- Monday of the current week in country p_lang.
create or replace function bj.league_week(p_at timestamptz, p_lang text) returns date
language sql stable
set search_path = ''
as $$
  select pg_catalog.date_trunc('week', bj.local_date(p_at, p_lang))::date
$$;

-- PrivateLeague JSON of league p_id as seen by p_viewer (members they blocked are hidden).
create or replace function bj.private_league_json(p_id uuid, p_viewer uuid) returns jsonb
language sql stable
set search_path = ''
as $$
  with l as (select * from public.private_leagues where id = p_id),
       w as (select bj.league_week(bj.now(), l.lang) as week, l.lang from l),
       pts as (
         select m.user_id, m.joined_at,
                (select coalesce(sum(da.score), 0)::integer from public.daily_answers da
                  where da.user_id = m.user_id and da.lang = w.lang
                    and da.date >= w.week and da.date < w.week + 7) as points
           from public.private_league_members m, w
          where m.league_id = p_id
            and not exists (select 1 from public.blocks b
                             where b.user_id = p_viewer and b.blocked_user_id = m.user_id
                               and b.kind = 'block')),
       ranked as (
         select user_id, points,
                (pg_catalog.row_number() over (order by points desc, joined_at, user_id))::integer
                  as rank
           from pts)
  select pg_catalog.jsonb_build_object(
    'id', l.id, 'code', l.code, 'name', l.name, 'lang', l.lang,
    'week', pg_catalog.to_char(w.week, 'YYYY-MM-DD'),
    'table', coalesce((select pg_catalog.jsonb_agg(bj.leaderboard_row(r.user_id, r.points, r.rank)
                                                   order by r.rank)
                         from ranked r), '[]'))
    from l, w
$$;

create or replace function bj.check_league_slots(p_uid uuid) returns void
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.private_league_members where user_id = p_uid) >= 10 then
    perform bj.raise('league_limit');
  end if;
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: create_private_league({ name, lang? }) → PrivateLeague
-------------------------------------------------------------------------------------------------
create or replace function public.create_private_league(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_name text;
  v_lang text;
  v_id uuid;
begin
  perform bj.check_payload(p, array['name', 'lang'], array['name']);
  v_name := pg_catalog.btrim(bj.p_text(p, 'name'));
  v_lang := bj.p_lang(p);
  perform bj.check_not_banned(v_uid);
  if not bj.has_club(v_uid) then
    perform bj.raise('club_required');
  end if;
  if pg_catalog.char_length(v_name) not between 2 and 24 then
    perform bj.raise('invalid_payload', '{"badType": "name"}');
  end if;
  if bj.contains_profanity(v_name) then
    perform bj.raise('profanity');
  end if;
  perform bj.check_league_slots(v_uid);
  loop
    begin
      insert into public.private_leagues (code, name, lang, created_by, created_at)
      values (bj.generate_room_code(), v_name, v_lang, v_uid, bj.now())
      returning id into v_id;
      exit;
    exception when unique_violation then
      -- A rare code collision: draw again.
    end;
  end loop;
  insert into public.private_league_members (league_id, user_id, joined_at)
  values (v_id, v_uid, bj.now());
  return bj.private_league_json(v_id, v_uid);
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: join_private_league({ code }) → PrivateLeague (idempotent)
-------------------------------------------------------------------------------------------------
create or replace function public.join_private_league(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_league public.private_leagues;
begin
  perform bj.check_payload(p, array['code'], array['code']);
  perform bj.check_not_banned(v_uid);
  select * into v_league from public.private_leagues
   where code = pg_catalog.upper(pg_catalog.btrim(bj.p_text(p, 'code')))
   for update;
  if v_league.id is null then
    perform bj.raise('league_not_found');
  end if;
  if exists (select 1 from public.private_league_members
              where league_id = v_league.id and user_id = v_uid) then
    return bj.private_league_json(v_league.id, v_uid);
  end if;
  if exists (select 1 from public.private_league_members m
               join public.blocks b
                 on b.kind = 'block'
                and ((b.user_id = m.user_id and b.blocked_user_id = v_uid)
                     or (b.user_id = v_uid and b.blocked_user_id = m.user_id))
              where m.league_id = v_league.id) then
    perform bj.raise('blocked');
  end if;
  if (select count(*) from public.private_league_members where league_id = v_league.id) >= 50 then
    perform bj.raise('league_full');
  end if;
  perform bj.check_league_slots(v_uid);
  insert into public.private_league_members (league_id, user_id, joined_at)
  values (v_league.id, v_uid, bj.now());
  return bj.private_league_json(v_league.id, v_uid);
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: leave_private_league({ leagueId }) → { ok: true }
-------------------------------------------------------------------------------------------------
create or replace function public.leave_private_league(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
begin
  perform bj.check_payload(p, array['leagueId'], array['leagueId']);
  delete from public.private_league_members
   where league_id = bj.p_uuid(p, 'leagueId') and user_id = v_uid;
  if not found then
    perform bj.raise('not_member');
  end if;
  return '{"ok": true}';
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: get_private_leagues({}) → { leagues: PrivateLeague[] } (oldest membership first)
-------------------------------------------------------------------------------------------------
create or replace function public.get_private_leagues(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
begin
  perform bj.check_payload(p, '{}');
  return pg_catalog.jsonb_build_object('leagues', coalesce((
    select pg_catalog.jsonb_agg(bj.private_league_json(m.league_id, v_uid)
                                order by m.joined_at, m.league_id)
      from public.private_league_members m where m.user_id = v_uid), '[]'));
end
$$;

-- Export (BJ-252, BJ-317, BJ-272, BJ-361) plus the leagues (BJ-342) and private leagues (BJ-343).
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
       where m.user_id = v_uid), '[]'));
end
$$;

-- PROTOCOL_VERSION of packages/protocol (11: private leagues). Bump together.
create or replace function bj.protocol_version() returns integer
language sql immutable
set search_path = ''
as $$
  select 11
$$;

call bj.lockdown();
