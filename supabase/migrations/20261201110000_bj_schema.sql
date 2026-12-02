-- BJ-115 · The data model (PRD §12.2 plus the bookkeeping docs/API.md needs), Row Level Security
-- deny-by-default on every table, read policies only where a client needs them, and the shared
-- internal helpers every RPC uses. All writes go through `security definer` RPCs.

-------------------------------------------------------------------------------------------------
-- Tables
-------------------------------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null default 'Spelare' check (char_length(nickname) between 2 and 16),
  avatar text not null default 'a01' check (char_length(avatar) between 1 and 40),
  age_confirmed boolean not null default false,
  show_pro_badge boolean not null default true,
  settings jsonb not null default '{}' check (jsonb_typeof(settings) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  banned_until timestamptz,
  ban_reason text,
  chat_muted_until timestamptz
);

-- Room codes: 6 chars from A–Z + 2–9 without 0/O/1/I/L (FR-021).
create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null check (code ~ '^[A-HJKMNP-Z2-9]{6}$'),
  -- No FK: the host is always a member (kept by the RPCs); deleting a user transfers the crown.
  host_id uuid not null,
  state text not null default 'LOBBY' check (state in ('LOBBY', 'LETTER_REVEAL', 'ANSWERING',
    'COLLECTING', 'VALIDATING', 'ROUND_RESULTS', 'GAME_OVER', 'CLOSED')),
  state_version integer not null default 1 check (state_version >= 1),
  settings jsonb not null check (jsonb_typeof(settings) = 'object'),
  password_hash text,
  max_players integer not null check (max_players between 2 and 50),
  current_round integer not null default 0 check (current_round >= 0),
  used_letters text[] not null default '{}',
  deadline_at timestamptz,
  created_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now(),
  game_ended_at timestamptz,
  closed_at timestamptz
);
-- Codes are unique among open rooms only, so they can be reused after a room closes.
create unique index rooms_open_code_key on public.rooms (code) where state <> 'CLOSED';
create index rooms_state_deadline_idx on public.rooms (state, deadline_at) where state <> 'CLOSED';

create table public.room_players (
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  nickname text not null, -- display name in this room, with a "#2" suffix if taken (FR-002)
  avatar text not null,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  left_reason text check (left_reason in ('left', 'kicked', 'timeout')),
  last_seen_at timestamptz not null default now(),
  is_connected boolean not null default true,
  score_total integer not null default 0,
  kicked_until timestamptz,
  -- Late joiners wait for the next LETTER_REVEAL (FR-026).
  waiting boolean not null default false,
  primary key (room_id, user_id)
);
create index room_players_user_idx on public.room_players (user_id);

create table public.rounds (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  number integer not null check (number between 1 and 20),
  letter text not null,
  categories jsonb not null check (jsonb_typeof(categories) = 'array'),
  -- Players taking part in this round (eligible reviewers are the ones of them still present).
  participants uuid[] not null default '{}',
  state text not null default 'LETTER_REVEAL' check (state in ('LETTER_REVEAL', 'ANSWERING',
    'COLLECTING', 'VALIDATING', 'DONE')),
  started_at timestamptz,
  deadline_at timestamptz,
  stopped_by uuid,
  grace_until timestamptz,
  review_category_index integer,
  review_deadline_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  unique (room_id, number)
);

-- One submission per player per round (FR-033), with its idempotency key (NFR-REL-1).
create table public.round_submissions (
  round_id uuid not null references public.rounds (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  idempotency_key text not null,
  filled_count integer not null default 0,
  received_at timestamptz not null default now(),
  primary key (round_id, user_id)
);

create table public.answers (
  round_id uuid not null references public.rounds (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  category_index integer not null check (category_index between 0 and 14),
  text text not null,                 -- sanitised original (never readable by other clients)
  display_text text not null,         -- what others see: profanity masked as ****
  normalized text not null,
  auto_invalid_reason text check (auto_invalid_reason in ('empty', 'wrong_letter', 'profanity')),
  is_valid boolean,
  points integer,
  report_count integer not null default 0,
  host_override boolean,
  primary key (round_id, user_id, category_index)
);

create table public.answer_reports (
  round_id uuid not null references public.rounds (id) on delete cascade,
  category_index integer not null,
  answer_user_id uuid not null references public.profiles (id) on delete cascade,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (round_id, category_index, answer_user_id, reporter_id)
);

-- "Klar" per reviewer per category screen (FR-041).
create table public.review_done (
  round_id uuid not null references public.rounds (id) on delete cascade,
  category_index integer not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (round_id, category_index, user_id)
);

-- Paid category packs (FR-063); a library category id "<packId>.<slug>" belongs to pack <packId>.
create table public.packs (
  id text primary key check (id ~ '^[a-z0-9_]+$'),
  name text not null,
  created_at timestamptz not null default now()
);

create table public.category_sets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 30),
  categories jsonb not null check (jsonb_typeof(categories) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index category_sets_owner_name_key on public.category_sets (owner_id, lower(name));

create table public.daily_challenges (
  date date primary key,
  letter text not null,
  categories jsonb not null check (jsonb_typeof(categories) = 'array'),
  finalized_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.daily_answers (
  date date not null references public.daily_challenges (date) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  answers jsonb not null check (jsonb_typeof(answers) = 'array'),
  score integer,
  result jsonb,
  idempotency_key text not null,
  submitted_at timestamptz not null default now(),
  primary key (date, user_id)
);

create table public.daily_stats (
  date date not null references public.daily_challenges (date) on delete cascade,
  category_index integer not null,
  normalized text not null,
  count integer not null default 0,
  primary key (date, category_index, normalized)
);

create table public.entitlements (
  user_id uuid not null references public.profiles (id) on delete cascade,
  product_id text not null, -- 'pro', 'pack_<id>', 'all_packs'
  active boolean not null default false,
  source text not null default 'revenuecat',
  expires_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create table public.entitlement_log (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  product_id text not null,
  event_id text unique, -- store/webhook event id: events are idempotent (BJ-260)
  event_type text not null,
  active boolean not null,
  payload jsonb,
  created_at timestamptz not null default now()
);

create table public.moderation_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles (id) on delete set null,
  target_id uuid not null references public.profiles (id) on delete cascade,
  room_id uuid,
  reason text not null check (reason in ('nickname', 'chat', 'answers', 'behaviour', 'other')),
  snapshot jsonb,
  status text not null default 'open' check (status in ('open', 'pending_review', 'resolved',
    'dismissed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index moderation_reports_target_idx on public.moderation_reports (target_id, created_at);
create index moderation_reports_reporter_idx on public.moderation_reports (reporter_id, created_at);

create table public.blocks (
  user_id uuid not null references public.profiles (id) on delete cascade,
  blocked_user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('mute', 'block')),
  created_at timestamptz not null default now(),
  primary key (user_id, blocked_user_id),
  check (user_id <> blocked_user_id)
);

create table public.usage_daily (
  date date primary key,
  rooms_created integer not null default 0,
  games_started integer not null default 0,
  rounds_completed integer not null default 0,
  realtime_messages bigint not null default 0,
  active_users integer not null default 0,
  db_size_bytes bigint,
  extra jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table public.app_config (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- Dictionaries for "✓ Känt ord" and the daily challenge (filled by the content pipeline, BJ-211).
create table public.dictionary_entries (
  lang text not null,
  dict text not null,
  normalized text not null,
  primary key (lang, dict, normalized)
);

-- Profanity terms (filled and matched properly by BJ-230); lower-case.
create table public.profanity_terms (
  term text primary key check (term = lower(term) and char_length(term) >= 2)
);

-- Non-Swedish diacritic folding for normalisation (PRD §6.5); å/ä/ö are never listed (BJ-116).
create table public.language_folds (
  lang text not null,
  src text not null,
  dst text not null,
  primary key (lang, src)
);

-- Rate-limit bookkeeping (NFR-SEC-4/5): one row per counted event, pruned by retention jobs.
create table public.rate_limit_events (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  action text not null,
  scope text not null default '',
  created_at timestamptz not null default now()
);
create index rate_limit_events_lookup_idx on public.rate_limit_events (user_id, action, scope, created_at);

-- Stored responses of idempotent calls (NFR-REL-1/3), keyed per user, RPC and client key.
create table public.idempotency_keys (
  user_id uuid not null,
  rpc text not null,
  key text not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, rpc, key)
);

-------------------------------------------------------------------------------------------------
-- Seed configuration
-------------------------------------------------------------------------------------------------

insert into public.app_config (key, value) values
  ('versions', '{"minVersion": "1.0.0", "recommendedVersion": "1.0.0"}'),
  ('flags', '{"freeTextChat": true, "publicRooms": false}'),
  -- OQ-10: joins 30/h; NFR-SEC-4: 5 wrong passwords per 10 min per room; NFR-SEC-5 the rest.
  ('limits', '{"roomCreatePerHour": 10, "joinPerHour": 30, "passwordFailures": 5,
               "passwordFailureWindowSeconds": 600, "reportsPerDay": 20, "chatIntervalSeconds": 2}')
on conflict (key) do nothing;

-------------------------------------------------------------------------------------------------
-- Shared internal helpers (schema bj). DB-B and later migrations reuse these.
-------------------------------------------------------------------------------------------------

-- Raises an API error: error.message is the docs/API.md §5 code, detail optional JSON.
create or replace function bj.raise(p_code text, p_detail jsonb default null) returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception using message = p_code, errcode = 'P0001',
    detail = coalesce(p_detail::text, '');
end
$$;

-- The caller's user id, or `not_authenticated`.
create or replace function bj.require_uid() returns uuid
language plpgsql stable
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    perform bj.raise('not_authenticated');
  end if;
  return v_uid;
end
$$;

-- Strict payload check (NFR-SEC-9): p must be an object, have only `p_allowed` keys and every
-- `p_required` key (non-null).
create or replace function bj.check_payload(p jsonb, p_allowed text[], p_required text[] default '{}')
returns void
language plpgsql immutable
set search_path = ''
as $$
declare
  v_key text;
begin
  if p is null or pg_catalog.jsonb_typeof(p) <> 'object' then
    perform bj.raise('invalid_payload', '{"reason": "payload must be an object"}');
  end if;
  for v_key in select pg_catalog.jsonb_object_keys(p) loop
    if not v_key = any (p_allowed) then
      perform bj.raise('invalid_payload', pg_catalog.jsonb_build_object('unknownKey', v_key));
    end if;
  end loop;
  foreach v_key in array p_required loop
    if not p ? v_key or pg_catalog.jsonb_typeof(p -> v_key) = 'null' then
      perform bj.raise('invalid_payload', pg_catalog.jsonb_build_object('missingKey', v_key));
    end if;
  end loop;
end
$$;

-- Typed payload getters: null when absent or JSON null, `invalid_payload` on a wrong type.
create or replace function bj.p_text(p jsonb, p_key text) returns text
language plpgsql immutable
set search_path = ''
as $$
begin
  if p -> p_key is null or pg_catalog.jsonb_typeof(p -> p_key) = 'null' then
    return null;
  end if;
  if pg_catalog.jsonb_typeof(p -> p_key) <> 'string' then
    perform bj.raise('invalid_payload', pg_catalog.jsonb_build_object('badType', p_key));
  end if;
  return p ->> p_key;
end
$$;

create or replace function bj.p_uuid(p jsonb, p_key text) returns uuid
language plpgsql immutable
set search_path = ''
as $$
declare
  v text := bj.p_text(p, p_key);
begin
  if v is null then
    return null;
  end if;
  if v !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    perform bj.raise('invalid_payload', pg_catalog.jsonb_build_object('badType', p_key));
  end if;
  return v::uuid;
end
$$;

create or replace function bj.p_int(p jsonb, p_key text) returns integer
language plpgsql immutable
set search_path = ''
as $$
declare
  v numeric;
begin
  if p -> p_key is null or pg_catalog.jsonb_typeof(p -> p_key) = 'null' then
    return null;
  end if;
  if pg_catalog.jsonb_typeof(p -> p_key) <> 'number' then
    perform bj.raise('invalid_payload', pg_catalog.jsonb_build_object('badType', p_key));
  end if;
  v := (p ->> p_key)::numeric;
  if v <> pg_catalog.trunc(v) or v not between -2147483648 and 2147483647 then
    perform bj.raise('invalid_payload', pg_catalog.jsonb_build_object('badType', p_key));
  end if;
  return v::integer;
end
$$;

create or replace function bj.p_bool(p jsonb, p_key text) returns boolean
language plpgsql immutable
set search_path = ''
as $$
begin
  if p -> p_key is null or pg_catalog.jsonb_typeof(p -> p_key) = 'null' then
    return null;
  end if;
  if pg_catalog.jsonb_typeof(p -> p_key) <> 'boolean' then
    perform bj.raise('invalid_payload', pg_catalog.jsonb_build_object('badType', p_key));
  end if;
  return (p -> p_key)::boolean;
end
$$;

-- An array of strings (e.g. answers), `invalid_payload` for anything else.
create or replace function bj.p_text_array(p jsonb, p_key text) returns text[]
language plpgsql immutable
set search_path = ''
as $$
begin
  if p -> p_key is null or pg_catalog.jsonb_typeof(p -> p_key) = 'null' then
    return null;
  end if;
  if pg_catalog.jsonb_typeof(p -> p_key) <> 'array' or exists (
    select 1 from pg_catalog.jsonb_array_elements(p -> p_key) e
     where pg_catalog.jsonb_typeof(e) <> 'string'
  ) then
    perform bj.raise('invalid_payload', pg_catalog.jsonb_build_object('badType', p_key));
  end if;
  return array(select pg_catalog.jsonb_array_elements_text(p -> p_key));
end
$$;

-- Configuration value from app_config (`p_key`), optionally one field of it, with a default.
create or replace function bj.config_int(p_key text, p_field text, p_default integer) returns integer
language sql stable
set search_path = ''
as $$
  select coalesce((select (value ->> p_field)::integer from public.app_config where key = p_key),
                  p_default)
$$;

-- Counts `p_action` events of a user in a window; raises `rate_limited` at `p_max`.
create or replace function bj.rate_limit_check(
  p_uid uuid, p_action text, p_scope text, p_max integer, p_window interval
) returns void
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.rate_limit_events
       where user_id = p_uid and action = p_action and scope = p_scope
         and created_at > bj.now() - p_window) >= p_max then
    perform bj.raise('rate_limited', pg_catalog.jsonb_build_object('action', p_action));
  end if;
end
$$;

create or replace function bj.rate_limit_record(p_uid uuid, p_action text, p_scope text default '')
returns void
language sql
set search_path = ''
as $$
  insert into public.rate_limit_events (user_id, action, scope, created_at)
  values (p_uid, p_action, p_scope, bj.now())
$$;

-- Stored response of an idempotent call, or null the first time.
create or replace function bj.idempotent_get(p_uid uuid, p_rpc text, p_key text) returns jsonb
language sql stable
set search_path = ''
as $$
  select response from public.idempotency_keys where user_id = p_uid and rpc = p_rpc and key = p_key
$$;

create or replace function bj.idempotent_put(p_uid uuid, p_rpc text, p_key text, p_response jsonb)
returns jsonb
language sql
set search_path = ''
as $$
  insert into public.idempotency_keys (user_id, rpc, key, response, created_at)
  values (p_uid, p_rpc, p_key, p_response, bj.now())
  on conflict (user_id, rpc, key) do nothing;
  select p_response
$$;

-- The caller's profile row, created with defaults if the client has not called ensure_profile.
create or replace function bj.ensure_profile_row(p_uid uuid) returns public.profiles
language plpgsql
set search_path = ''
as $$
declare
  v public.profiles;
begin
  insert into public.profiles (id) values (p_uid) on conflict (id) do nothing;
  select * into v from public.profiles where id = p_uid;
  return v;
end
$$;

-- `banned` when the user is banned (FR-094).
create or replace function bj.check_not_banned(p_uid uuid) returns void
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.profiles where id = p_uid and banned_until > bj.now()) then
    perform bj.raise('banned');
  end if;
end
$$;

-- Entitlements (BJ-260 adds the webhook that writes them).
create or replace function bj.has_pro(p_uid uuid) returns boolean
language sql stable
set search_path = ''
as $$
  select exists (
    select 1 from public.entitlements
     where user_id = p_uid and product_id = 'pro' and active
       and (expires_at is null or expires_at > bj.now())
  )
$$;

-- Pack ids the user owns; 'all_packs' means every pack in public.packs.
create or replace function bj.owned_packs(p_uid uuid) returns text[]
language sql stable
set search_path = ''
as $$
  with active as (
    select product_id from public.entitlements
     where user_id = p_uid and active and (expires_at is null or expires_at > bj.now())
  )
  select coalesce(array_agg(distinct id order by id), '{}') from (
    select pg_catalog.substr(product_id, 6) as id from active where product_id like 'pack\_%'
    union all
    select p.id from public.packs p where exists (select 1 from active where product_id = 'all_packs')
  ) s
$$;

-- Profanity (minimal stubs backed by public.profanity_terms; BJ-230 replaces the matching).
create or replace function bj.contains_profanity(p_text text) returns boolean
language sql stable
set search_path = ''
as $$
  select exists (
    select 1 from public.profanity_terms t
     where pg_catalog.strpos(pg_catalog.lower(coalesce(p_text, '')), t.term) > 0
  )
$$;

create or replace function bj.mask_profanity(p_text text) returns text
language plpgsql stable
set search_path = ''
as $$
declare
  v text := p_text;
  v_term text;
begin
  for v_term in
    select term from public.profanity_terms
     where pg_catalog.strpos(pg_catalog.lower(coalesce(p_text, '')), term) > 0
     order by char_length(term) desc
  loop
    v := pg_catalog.regexp_replace(v, pg_catalog.regexp_replace(v_term, '([^[:alnum:]])', '\\\1', 'g'),
                                   '****', 'gi');
  end loop;
  return v;
end
$$;

-- RLS helpers (security definer so policies don't recurse through room_players' own policy).
create or replace function bj.is_room_member(p_room_id uuid) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.room_players
     where room_id = p_room_id and user_id = auth.uid() and left_at is null
  )
$$;

-- Others' answers become readable only once the round is in VALIDATING (NFR-SEC-3).
create or replace function bj.round_answers_visible(p_round_id uuid) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.rounds r
     where r.id = p_round_id and r.state in ('VALIDATING', 'DONE') and bj.is_room_member(r.room_id)
  )
$$;

-------------------------------------------------------------------------------------------------
-- Row Level Security: enabled on every table, no write grants for the API roles.
-------------------------------------------------------------------------------------------------

-- Called at the end of every migration. Postgres grants EXECUTE on new functions to PUBLIC and
-- Supabase additionally grants everything in `public` to anon/authenticated, and per-schema
-- default privileges cannot revoke those. So after each migration we re-assert the baseline:
-- RLS on every table, no write privileges and no anon reads, internal functions only for
-- explicitly granted roles, and every public function (= RPC) for authenticated only.
create or replace procedure bj.lockdown()
language plpgsql
set search_path = ''
as $$
declare
  t text;
begin
  for t in select tablename from pg_catalog.pg_tables where schemaname = 'public' loop
    execute pg_catalog.format('alter table public.%I enable row level security', t);
    execute pg_catalog.format(
      'revoke insert, update, delete, truncate, references, trigger on table public.%I from anon, authenticated', t);
    execute pg_catalog.format('revoke all on table public.%I from anon', t);
  end loop;
  revoke execute on all routines in schema bj from public, anon;
  revoke execute on all routines in schema public from public, anon;
  grant execute on all functions in schema public to authenticated;
end
$$;

do $$
declare
  t text;
begin
  -- Start from no grants at all on the new tables; reads are granted per table below.
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end
$$;

grant usage on schema bj to authenticated;
grant execute on function bj.is_room_member(uuid) to authenticated;
grant execute on function bj.round_answers_visible(uuid) to authenticated;

-- A user reads their own profile; co-members' nickname/avatar come from room_players.
grant select on public.profiles to authenticated;
create policy profiles_select_own on public.profiles for select to authenticated
  using (id = (select auth.uid()));

-- Members read their room, without the password hash.
grant select (id, code, host_id, state, state_version, settings, max_players, current_round,
  used_letters, deadline_at, created_at, last_activity_at, game_ended_at, closed_at)
  on public.rooms to authenticated;
create policy rooms_select_member on public.rooms for select to authenticated
  using (bj.is_room_member(id));

grant select on public.room_players to authenticated;
create policy room_players_select_member on public.room_players for select to authenticated
  using (bj.is_room_member(room_id));

grant select on public.rounds to authenticated;
create policy rounds_select_member on public.rounds for select to authenticated
  using (bj.is_room_member(room_id));

-- Own answers always; others' from VALIDATING on, and never the unmasked text.
grant select (round_id, user_id, category_index, display_text, auto_invalid_reason, is_valid,
  points, report_count, host_override) on public.answers to authenticated;
create policy answers_select on public.answers for select to authenticated
  using (user_id = (select auth.uid()) or bj.round_answers_visible(round_id));

grant select on public.entitlements to authenticated;
create policy entitlements_select_own on public.entitlements for select to authenticated
  using (user_id = (select auth.uid()));

grant select on public.blocks to authenticated;
create policy blocks_select_own on public.blocks for select to authenticated
  using (user_id = (select auth.uid()));

grant select on public.category_sets to authenticated;
create policy category_sets_select_own on public.category_sets for select to authenticated
  using (owner_id = (select auth.uid()));

call bj.lockdown();
