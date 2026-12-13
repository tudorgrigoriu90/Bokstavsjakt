-- BJ-472 · PROTOCOL_VERSION of packages/protocol (23: get_daily returns startedAt and
-- secondsLeft while today's attempt is started and not played). Bump together with the package.
create or replace function bj.protocol_version() returns integer
language sql immutable
set search_path = ''
as $$
  select 23
$$;

call bj.lockdown();
