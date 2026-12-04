-- BJ-233 · Auto chat-mute (FR-093). When a user has reports from at least
-- limits.autoMuteReporters (3) distinct reporters within a sliding 24 h (dismissed reports do not
-- count), their chat is muted globally for 24 h (profiles.chat_muted_until, enforced by send_chat
-- with `chat_muted`) and those reports move from 'open' to 'pending_review' for the admin
-- (BJ-234). A running mute is neither extended nor shortened; once it has run out, a new wave of
-- reports mutes again. An admin lifts it with admin_resolve_report (BJ-234).

create or replace function bj.auto_mute_after_report() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_since timestamptz := bj.now() - interval '24 hours';
begin
  if (select count(distinct reporter_id) from public.moderation_reports
       where target_id = new.target_id and created_at > v_since and status <> 'dismissed')
     < bj.config_int('limits', 'autoMuteReporters', 3) then
    return null;
  end if;
  update public.profiles
     set chat_muted_until = bj.now() + interval '24 hours'
   where id = new.target_id
     and (chat_muted_until is null or chat_muted_until <= bj.now());
  update public.moderation_reports
     set status = 'pending_review'
   where target_id = new.target_id and created_at > v_since and status = 'open';
  return null;
end
$$;

create trigger moderation_reports_auto_mute
after insert on public.moderation_reports
for each row execute function bj.auto_mute_after_report();

call bj.lockdown();
