-- BJ-231 (server) · Report a player (FR-091, NFR-SEC-5). Reports land in
-- public.moderation_reports (BJ-115), which clients can neither read nor write; review happens in
-- the admin views (BJ-234). Snapshots are kept 90 days (retention job, BJ-310).

-------------------------------------------------------------------------------------------------
-- RPC: report_player({ targetId, roomId?, reason, snapshot? }) → { ok: true }
-- reason: nickname | chat | answers | behaviour | other. snapshot: text of at most 2000
-- characters (what the reporter saw), stored as a jsonb string. Yourself or an unknown user →
-- invalid_payload { field: "targetId" }. More than limits.reportsPerDay (20) reports in a sliding
-- 24 h → rate_limited { action: "report" }.
-------------------------------------------------------------------------------------------------
create or replace function public.report_player(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_target uuid;
  v_room uuid;
  v_reason text;
  v_snapshot text;
begin
  perform bj.check_payload(p, array['targetId', 'roomId', 'reason', 'snapshot'],
                           array['targetId', 'reason']);
  v_target := bj.p_uuid(p, 'targetId');
  v_room := bj.p_uuid(p, 'roomId');
  v_reason := bj.p_text(p, 'reason');
  v_snapshot := bj.p_text(p, 'snapshot');
  if v_target = v_uid or not exists (select 1 from public.profiles where id = v_target) then
    perform bj.raise('invalid_payload', '{"field": "targetId"}');
  end if;
  if v_reason not in ('nickname', 'chat', 'answers', 'behaviour', 'other') then
    perform bj.raise('invalid_payload', '{"field": "reason"}');
  end if;
  if pg_catalog.char_length(v_snapshot) > 2000 then
    perform bj.raise('invalid_payload', '{"field": "snapshot"}');
  end if;

  perform bj.ensure_profile_row(v_uid);
  perform 1 from public.profiles where id = v_uid for update; -- serialise this reporter's calls
  perform bj.rate_limit_check(v_uid, 'report', '', bj.config_int('limits', 'reportsPerDay', 20),
                              interval '24 hours');
  perform bj.rate_limit_record(v_uid, 'report');
  insert into public.moderation_reports (reporter_id, target_id, room_id, reason, snapshot,
                                         created_at)
  values (v_uid, v_target, v_room, v_reason, pg_catalog.to_jsonb(v_snapshot), bj.now());
  return '{"ok": true}';
end
$$;

call bj.lockdown();
