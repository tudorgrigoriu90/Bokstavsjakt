-- BJ-221 · send_chat / send_reaction (FR-080–FR-083, NFR-SEC-5, LEG-3, BJ-312 room cap).
-- Messages are ephemeral: they are only broadcast (`chat` / `reaction` events at the room's
-- current version) and never stored. rate_limit_events gets one row per accepted event (user,
-- action, room id; no text) for the limits below and is pruned by retention.
-- * per user: 1 chat per limits.chatIntervalSeconds (2 s); 1 reaction per the same interval
--   → rate_limited { action: "chat" | "reaction" }
-- * per room: chat + reaction events together ≤ 1 per second
--   (limits.socialEventsPerSecondPerRoom) → rate_limited { action: "room" }
-- Order of checks: payload, membership (not_member), state (ANSWERING or CLOSED → wrong_state),
-- mode off (chat_off), global mute (chat_muted, chat only), free text allowed (phrases_only),
-- rate limits. Rejected calls do not count toward the limits.

create index rate_limit_events_room_idx on public.rate_limit_events (scope, created_at)
  where action in ('chat', 'reaction');

-- Shared checks of both RPCs (membership, state, mode off); returns the room.
create or replace function bj.social_preflight(p_uid uuid, p_room_id uuid)
returns public.rooms
language plpgsql
set search_path = ''
as $$
declare
  v_room public.rooms;
begin
  select * into v_room from public.rooms where id = p_room_id;
  if not found or not exists (select 1 from public.room_players
                               where room_id = p_room_id and user_id = p_uid and left_at is null)
  then
    perform bj.raise('not_member');
  end if;
  if v_room.state in ('ANSWERING', 'CLOSED') then
    perform bj.raise('wrong_state');
  end if;
  if v_room.settings ->> 'chatMode' = 'off' then
    perform bj.raise('chat_off');
  end if;
  return v_room;
end
$$;

-- Rate limits for an accepted event; records it. Serialised per room so the cap holds.
create or replace function bj.social_rate_limit(p_uid uuid, p_room_id uuid, p_action text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_interval interval := pg_catalog.make_interval(
    secs => bj.config_int('limits', 'chatIntervalSeconds', 2));
  v_room_cap integer := bj.config_int('limits', 'socialEventsPerSecondPerRoom', 1);
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('social:' || p_room_id::text, 0));
  if exists (select 1 from public.rate_limit_events
              where user_id = p_uid and action = p_action and created_at > bj.now() - v_interval) then
    perform bj.raise('rate_limited', pg_catalog.jsonb_build_object('action', p_action));
  end if;
  if (select count(*) from public.rate_limit_events
       where scope = p_room_id::text and action in ('chat', 'reaction')
         and created_at > bj.now() - interval '1 second') >= v_room_cap then
    perform bj.raise('rate_limited', '{"action": "room"}');
  end if;
  perform bj.rate_limit_record(p_uid, p_action, p_room_id::text);
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: send_chat({ roomId, text? , phraseId? }) (exactly one) → { ok: true }
-- text: 1–120 characters, not only spaces; profanity is masked '****' (room language), not an
-- error. phraseId: one of app_config.quick_phrases. Free text needs chatMode 'free', the
-- freeTextChat flag and the sender's 13+ confirmation, otherwise phrases_only.
-------------------------------------------------------------------------------------------------
create or replace function public.send_chat(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_room public.rooms;
  v_text text;
  v_phrase text;
begin
  perform bj.check_payload(p, array['roomId', 'text', 'phraseId'], array['roomId']);
  v_text := bj.p_text(p, 'text');
  v_phrase := bj.p_text(p, 'phraseId');
  if (v_text is null) = (v_phrase is null) then
    perform bj.raise('invalid_payload', '{"reason": "exactly one of text and phraseId"}');
  end if;
  if v_text is not null and (pg_catalog.char_length(v_text) > 120
                             or pg_catalog.btrim(v_text) = '') then
    perform bj.raise('invalid_payload', '{"field": "text"}');
  end if;
  if v_phrase is not null and not bj.config_has('quick_phrases', v_phrase) then
    perform bj.raise('invalid_payload', '{"field": "phraseId"}');
  end if;

  v_room := bj.social_preflight(v_uid, bj.p_uuid(p, 'roomId'));
  if exists (select 1 from public.profiles where id = v_uid and chat_muted_until > bj.now()) then
    perform bj.raise('chat_muted');
  end if;
  if v_text is not null and (
       v_room.settings ->> 'chatMode' <> 'free'
       or not bj.free_text_chat_enabled()
       or not exists (select 1 from public.profiles where id = v_uid and age_confirmed)) then
    perform bj.raise('phrases_only');
  end if;
  perform bj.social_rate_limit(v_uid, v_room.id, 'chat');

  perform bj.broadcast(v_room.id, 'chat', pg_catalog.jsonb_build_object(
    'userId', v_uid,
    'text', bj.mask_profanity(v_text, coalesce(v_room.settings ->> 'language', 'sv')),
    'phraseId', v_phrase,
    'sentAt', bj.iso(bj.now())));
  return '{"ok": true}';
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: send_reaction({ roomId, emoji }) → { ok: true }. emoji: one of app_config.reaction_emoji.
-- Reactions are a fixed set, so a chat mute does not stop them; chatMode 'off' does.
-------------------------------------------------------------------------------------------------
create or replace function public.send_reaction(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_room public.rooms;
  v_emoji text;
begin
  perform bj.check_payload(p, array['roomId', 'emoji'], array['roomId', 'emoji']);
  v_emoji := bj.p_text(p, 'emoji');
  if not bj.config_has('reaction_emoji', v_emoji) then
    perform bj.raise('invalid_payload', '{"field": "emoji"}');
  end if;
  v_room := bj.social_preflight(v_uid, bj.p_uuid(p, 'roomId'));
  perform bj.social_rate_limit(v_uid, v_room.id, 'reaction');
  perform bj.broadcast(v_room.id, 'reaction',
                       pg_catalog.jsonb_build_object('userId', v_uid, 'emoji', v_emoji));
  return '{"ok": true}';
end
$$;

call bj.lockdown();
