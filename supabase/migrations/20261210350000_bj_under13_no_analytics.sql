-- BJ-399 (audit OPS-16, LEG-2) · No telemetry for players under 13. The app already ignores the
-- consent without the 13+ confirmation; the stored setting now cannot say otherwise either: a
-- profile without age_confirmed always has settings.analyticsConsent = false (it gates analytics
-- and crash reporting), also when the confirmation is withdrawn later.

create or replace function bj.tg_profiles_minor_consent() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not new.age_confirmed and (new.settings -> 'analyticsConsent') = 'true'::jsonb then
    new.settings := new.settings || '{"analyticsConsent": false}'::jsonb;
  end if;
  return new;
end
$$;

create trigger profiles_minor_consent
  before insert or update of settings, age_confirmed on public.profiles
  for each row execute function bj.tg_profiles_minor_consent();

update public.profiles
   set settings = settings || '{"analyticsConsent": false}'::jsonb
 where not age_confirmed and (settings -> 'analyticsConsent') = 'true'::jsonb;

call bj.lockdown();
