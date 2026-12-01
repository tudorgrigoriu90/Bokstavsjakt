-- Shim: Supabase Realtime's `realtime.messages` table and `realtime.send()` (ADR-0006).
-- On Supabase, realtime.send() inserts into realtime.messages and the Realtime server fans the
-- row out to subscribers authorised by the RLS policies on that table. Here the rows simply stay
-- in the table, so tests can count and inspect every broadcast (NFR-PERF-4).
create schema if not exists realtime;

create table if not exists realtime.messages (
  id bigint generated always as identity primary key,
  topic text not null,
  extension text not null default 'broadcast',
  event text,
  payload jsonb,
  private boolean not null default true,
  inserted_at timestamptz not null default clock_timestamp()
);

alter table realtime.messages enable row level security;

-- realtime.topic() returns the topic of the channel being authorised (Supabase sets it while
-- checking the RLS policies of a subscription). Tests set it with set_config('realtime.topic', …).
create or replace function realtime.topic() returns text
language sql stable
as $$
  select nullif(current_setting('realtime.topic', true), '')
$$;

create or replace function realtime.send(payload jsonb, event text, topic text, private boolean default true)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into realtime.messages (payload, event, topic, private, extension)
  values (payload, event, topic, private, 'broadcast');
end
$$;

grant usage on schema realtime to anon, authenticated, service_role;
grant select on realtime.messages to authenticated;
grant execute on function realtime.topic() to anon, authenticated, service_role;
revoke execute on function realtime.send(jsonb, text, text, boolean) from public, anon, authenticated;
