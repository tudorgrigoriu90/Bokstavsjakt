-- BJ-304 follow-up · The schema seeded minVersion 1.0.0 while app.json ships 0.1.0, so every
-- pre-release build (dev, web, closed testing) got `update_required` and could not play.
-- Lower the seeded floor to the version in app.json. Only the untouched seed is changed: a value
-- an operator already set stays as it is. Raise it again at release (docs/runbooks).
update public.app_config
   set value = '{"minVersion": "0.1.0", "recommendedVersion": "0.1.0"}'::jsonb
 where key = 'versions'
   and value = '{"minVersion": "1.0.0", "recommendedVersion": "1.0.0"}'::jsonb;

call bj.lockdown();
