-- BJ-372 · Owner decision 2026-12-10 (OQ-76): a host keeps the role for 90 s without a heartbeat
-- (was 30 s), so a short call or a message in another app does not cost the host role. The same
-- window decides `isConnected`. The functions read the stored value; their 30 s fallback applies
-- only if the key is missing.
update public.app_config
   set value = pg_catalog.jsonb_set(value, '{hostTimeoutSeconds}', '90')
 where key = 'room_timing';
