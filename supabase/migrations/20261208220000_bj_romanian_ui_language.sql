-- BJ-351 · Română as a UI language: profiles.settings.uiLanguage accepts 'ro' (protocol 5).
-- Rooms stay Swedish (OQ-38); this only lets the app's menu language sync between devices.
-- bj.check_profile_settings is unchanged from 20261203120000_bj_update_profile.sql except 'ro'.

create or replace function bj.check_profile_settings(s jsonb) returns void
language plpgsql immutable
set search_path = ''
as $$
declare
  v_key text;
  v jsonb;
  v_ok boolean;
begin
  if pg_catalog.jsonb_typeof(s) <> 'object' then
    perform bj.raise('invalid_payload', '{"badType": "settings"}');
  end if;
  for v_key, v in select * from pg_catalog.jsonb_each(s) loop
    if v_key not in ('uiLanguage', 'sound', 'music', 'haptics', 'analyticsConsent', 'chatDefault',
                     'reminderTime') then
      perform bj.raise('invalid_payload',
        pg_catalog.jsonb_build_object('unknownKey', 'settings.' || v_key));
    end if;
    v_ok := pg_catalog.jsonb_typeof(v) = 'null' or case v_key
      when 'uiLanguage' then bj.json_str_in(v, array['sv', 'en', 'ro'])
      when 'chatDefault' then bj.json_str_in(v, array['off', 'phrases', 'free'])
      when 'reminderTime' then pg_catalog.jsonb_typeof(v) = 'string'
                               and (v #>> '{}') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      else pg_catalog.jsonb_typeof(v) = 'boolean'
    end;
    if not v_ok then
      perform bj.raise('invalid_payload',
        pg_catalog.jsonb_build_object('badType', 'settings.' || v_key));
    end if;
  end loop;
end
$$;

-- PROTOCOL_VERSION of packages/protocol (5: uiLanguage 'ro'). Bump together with the package.
create or replace function bj.protocol_version() returns integer
language sql immutable
set search_path = ''
as $$
  select 5
$$;

call bj.lockdown();
