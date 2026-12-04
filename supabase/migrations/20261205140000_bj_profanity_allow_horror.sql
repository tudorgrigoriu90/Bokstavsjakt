-- OQ-41 · The sv term `horor` (pattern h+o+r+o+r+, mode word) also matched the harmless "horror" /
-- "horrorfilm". Both are now on the allow-list in packages/content/profanity/sv.json; this keeps
-- the SQL copy identical to data/profanity.json (checked by tests/profanity.test.ts).
update public.app_config
   set value = '["fittja", "fittjabor", "horror", "horrorfilm", "kukkola", "kukkolaforsen",
                 "scunthorpe", "snigger", "sniggered", "sniggering"]'
 where key = 'profanity_allow';

call bj.lockdown();
