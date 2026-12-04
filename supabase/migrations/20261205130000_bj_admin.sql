-- BJ-234 (server) · Admin review (FR-094, LEG-3). Everything lives in schema `admin`, which the
-- API never exposes and on which anon/authenticated have no usage: the Director works in the
-- Supabase SQL editor (postgres) or with the service role (docs/runbooks/moderation.md).
-- Why not public.admin_*: every public function must be a `(p jsonb)` RPC callable by
-- authenticated (bj.lockdown re-grants after each migration, schema.test enforces it); a separate
-- schema keeps admin code unreachable from the app by construction (OQ-47).

create schema admin;
revoke all on schema admin from public, anon, authenticated;
grant usage on schema admin to service_role;

-- Audit log of moderation actions (bans, unbans, lifted mutes). Deleted with the account.
create table admin.actions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  action text not null check (action in ('ban', 'unban', 'unmute')),
  until timestamptz,
  reason text,
  report_id uuid,
  created_at timestamptz not null default now()
);
create index actions_user_idx on admin.actions (user_id, created_at);

-------------------------------------------------------------------------------------------------
-- Views
-------------------------------------------------------------------------------------------------
-- Open and pending reports, oldest first when ordered by created_at, with the context needed to
-- decide: nicknames, how many distinct reporters in 24 h and reports in total about the target,
-- and the target's current mute/ban.
create view admin.open_reports as
select r.id, r.created_at, r.status, r.reason, r.snapshot, r.room_id,
       r.target_id, t.nickname as target_nickname,
       r.reporter_id, rp.nickname as reporter_nickname,
       (select count(distinct x.reporter_id)::integer from public.moderation_reports x
         where x.target_id = r.target_id and x.created_at > bj.now() - interval '24 hours'
           and x.status <> 'dismissed') as target_reporters_24h,
       (select count(*)::integer from public.moderation_reports x
         where x.target_id = r.target_id) as target_reports_total,
       t.chat_muted_until as target_chat_muted_until,
       t.banned_until as target_banned_until
  from public.moderation_reports r
  join public.profiles t on t.id = r.target_id
  left join public.profiles rp on rp.id = r.reporter_id
 where r.status in ('open', 'pending_review');

-- One row per user: account age, current ban/mute, report counts and the action log.
create view admin.user_history as
select p.id as user_id, p.nickname, p.created_at, p.banned_until, p.ban_reason,
       p.chat_muted_until,
       (select count(*)::integer from public.moderation_reports x where x.target_id = p.id)
         as reports_received,
       (select count(*)::integer from public.moderation_reports x
         where x.target_id = p.id and x.status in ('open', 'pending_review')) as reports_open,
       (select count(*)::integer from public.moderation_reports x where x.reporter_id = p.id)
         as reports_made,
       coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                  'action', a.action, 'until', a.until, 'reason', a.reason,
                  'reportId', a.report_id, 'at', a.created_at) order by a.id)
                   from admin.actions a where a.user_id = p.id), '[]') as actions
  from public.profiles p;

-------------------------------------------------------------------------------------------------
-- admin.ban_user(uid, until, reason) → { userId, bannedUntil }
-- Sets profiles.banned_until/ban_reason and logs 'ban' ('unban' when until is not in the future).
-- `'infinity'` bans permanently; `now()` lifts a ban. create_room / join_room answer `banned`.
-------------------------------------------------------------------------------------------------
create function admin.ban_user(p_uid uuid, p_until timestamptz, p_reason text) returns jsonb
language plpgsql
set search_path = ''
as $$
begin
  if p_until is null or coalesce(pg_catalog.btrim(p_reason), '') = '' then
    perform bj.raise('invalid_payload', '{"reason": "until and reason are required"}');
  end if;
  update public.profiles set banned_until = p_until, ban_reason = p_reason where id = p_uid;
  if not found then
    perform bj.raise('invalid_payload', '{"reason": "unknown user"}');
  end if;
  insert into admin.actions (user_id, action, until, reason, created_at)
  values (p_uid, case when p_until > bj.now() then 'ban' else 'unban' end, p_until, p_reason,
          bj.now());
  return pg_catalog.jsonb_build_object('userId', p_uid, 'bannedUntil', bj.iso(p_until));
end
$$;

-------------------------------------------------------------------------------------------------
-- admin.resolve_report(id, status, lift_mute default false) → { id, status }
-- status 'resolved' (action taken) or 'dismissed' (no action). lift_mute = true also clears the
-- target's chat_muted_until (e.g. an auto-mute whose reports were all dismissed) and logs 'unmute'.
-------------------------------------------------------------------------------------------------
create function admin.resolve_report(p_id uuid, p_status text, p_lift_mute boolean default false)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_target uuid;
begin
  if p_status is null or p_status not in ('resolved', 'dismissed') then
    perform bj.raise('invalid_payload', '{"reason": "status must be resolved or dismissed"}');
  end if;
  update public.moderation_reports set status = p_status, resolved_at = bj.now()
   where id = p_id
  returning target_id into v_target;
  if v_target is null then
    perform bj.raise('invalid_payload', '{"reason": "unknown report"}');
  end if;
  if p_lift_mute then
    update public.profiles set chat_muted_until = null where id = v_target;
    insert into admin.actions (user_id, action, reason, report_id, created_at)
    values (v_target, 'unmute', p_status, p_id, bj.now());
  end if;
  return pg_catalog.jsonb_build_object('id', p_id, 'status', p_status);
end
$$;

revoke all on all tables in schema admin from public, anon, authenticated;
revoke all on all functions in schema admin from public, anon, authenticated;
grant select on all tables in schema admin to service_role;
grant execute on all functions in schema admin to service_role;
-- The service role needs to reach what the views and functions touch (it bypasses RLS).
grant select, update on public.profiles, public.moderation_reports to service_role;
grant insert on admin.actions to service_role;
grant usage on schema bj to service_role;
grant execute on function bj.now(), bj.raise(text, jsonb), bj.iso(timestamptz) to service_role;

call bj.lockdown();
