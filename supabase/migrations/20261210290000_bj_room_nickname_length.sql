-- BJ-387 (audit CORE-5) · A room nickname with its "#2" suffix always fits the protocol: at most
-- 20 code points (16 + "#2"…"#50"), protocol 17. char_length counts code points, like
-- RoomNicknameSchema in packages/protocol.

alter table public.room_players
  add constraint room_players_nickname_length check (char_length(nickname) between 1 and 20);

-- PROTOCOL_VERSION of packages/protocol (17: room nickname length). Bump together.
create or replace function bj.protocol_version() returns integer
language sql immutable
set search_path = ''
as $$
  select 17
$$;

call bj.lockdown();
