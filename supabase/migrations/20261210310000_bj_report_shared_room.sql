-- BJ-389 (audit SEC-2) · Player reports need a shared room: three throwaway accounts that never
-- played with someone cannot mute them.
-- * report_player records whether reporter and target shared a room in the last 7 days (seated
--   then, or since); a given roomId must be such a room (invalid_payload {field: roomId}).
-- * Only those reports count towards auto-mute (limits.autoMuteReporters) and are flagged for
--   review by it; the others stay open for the admin like any report.

alter table public.moderation_reports add column shared_room boolean not null default false;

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
  v_shared boolean;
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

  -- BJ-389: a report counts towards auto-mute only when reporter and target shared a room in the
  -- last 7 days; a room id must be such a room.
  v_shared := exists (
    select 1 from public.room_players me
      join public.room_players them on them.room_id = me.room_id and them.user_id = v_target
     where me.user_id = v_uid and (v_room is null or me.room_id = v_room)
       and coalesce(me.left_at, bj.now()) > bj.now() - interval '7 days'
       and coalesce(them.left_at, bj.now()) > bj.now() - interval '7 days');
  if v_room is not null and not v_shared then
    perform bj.raise('invalid_payload', '{"field": "roomId"}');
  end if;

  perform bj.ensure_profile_row(v_uid);
  perform 1 from public.profiles where id = v_uid for update; -- serialise this reporter's calls
  perform bj.rate_limit_check(v_uid, 'report', '', bj.config_int('limits', 'reportsPerDay', 20),
                              interval '24 hours');
  perform bj.rate_limit_record(v_uid, 'report');
  insert into public.moderation_reports (reporter_id, target_id, room_id, reason, snapshot,
                                         created_at, shared_room)
  values (v_uid, v_target, v_room, v_reason, pg_catalog.to_jsonb(v_snapshot), bj.now(), v_shared);
  return '{"ok": true}';
end
$$;

create or replace function bj.auto_mute_after_report() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_since timestamptz := bj.now() - interval '24 hours';
begin
  if not new.shared_room or (
       select count(distinct reporter_id) from public.moderation_reports
        where target_id = new.target_id and created_at > v_since and status <> 'dismissed'
          and shared_room)
     < bj.config_int('limits', 'autoMuteReporters', 3) then
    return null;
  end if;
  update public.profiles
     set chat_muted_until = bj.now() + interval '24 hours'
   where id = new.target_id
     and (chat_muted_until is null or chat_muted_until <= bj.now());
  update public.moderation_reports
     set status = 'pending_review'
   where target_id = new.target_id and created_at > v_since and status = 'open' and shared_room;
  return null;
end
$$;

call bj.lockdown();
