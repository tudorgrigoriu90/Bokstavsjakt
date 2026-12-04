-- BJ-220 (server) · Chat modes off / phrases (default) / free (FR-080, FR-081). The mode itself,
-- its default and the 13+ rule come from BJ-150/BJ-135; this adds AC 4: free text is off while
-- the `flags.freeTextChat` kill switch (BJ-331) is off.
-- * bj.free_chat_allowed (create or replace of the BJ-135 helper) also requires the flag, so
--   choosing 'free' fails with invalid_settings { field: "chatMode" } and send_chat refuses free
--   text (phrases_only, BJ-221).
-- * Switching the flag off drops every open 'free' room to 'phrases' with one state_changed
--   (trigger on app_config), the same way an unconfirmed player joining does.

create or replace function bj.free_text_chat_enabled() returns boolean
language sql stable
set search_path = ''
as $$
  select coalesce((select (value ->> 'freeTextChat')::boolean from public.app_config
                    where key = 'flags'), true)
$$;

create or replace function bj.free_chat_allowed(p_room_id uuid, p_host uuid) returns boolean
language sql stable
set search_path = ''
as $$
  select bj.free_text_chat_enabled() and bj.room_all_age_confirmed(p_room_id, p_host)
$$;

create or replace function bj.tg_app_config_flags() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_room uuid;
begin
  if new.key = 'flags' and not bj.free_text_chat_enabled() then
    for v_room in
      select id from public.rooms where state <> 'CLOSED' and settings ->> 'chatMode' = 'free'
       order by id
    loop
      perform bj.enforce_chat_mode(v_room);
    end loop;
  end if;
  return null;
end
$$;

create trigger app_config_flags after insert or update on public.app_config
  for each row execute function bj.tg_app_config_flags();

call bj.lockdown();
