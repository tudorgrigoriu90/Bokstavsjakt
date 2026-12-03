-- BJ-232 (server) · Mute / block (FR-092). Rows live in public.blocks (BJ-115); clients read only
-- their own rows (blocks_select_own) and write through these RPCs. join_room already refuses a
-- user the host blocked (`blocked`); hiding muted/blocked users' chat happens in the app.

-------------------------------------------------------------------------------------------------
-- RPC: set_block({ userId, kind: 'mute' | 'block' | null }) → { ok: true }
-- null removes the row (idempotent). Yourself or an unknown user → invalid_payload { field }.
-------------------------------------------------------------------------------------------------
create or replace function public.set_block(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
  v_target uuid;
  v_kind text;
begin
  perform bj.check_payload(p, array['userId', 'kind'], array['userId']);
  if not p ? 'kind' then -- required, but null is a value here (it removes the row)
    perform bj.raise('invalid_payload', '{"missingKey": "kind"}');
  end if;
  v_target := bj.p_uuid(p, 'userId');
  v_kind := bj.p_text(p, 'kind');
  if v_kind is not null and v_kind not in ('mute', 'block') then
    perform bj.raise('invalid_payload', '{"field": "kind"}');
  end if;
  if v_target = v_uid
     or not exists (select 1 from public.profiles where id = v_target) then
    perform bj.raise('invalid_payload', '{"field": "userId"}');
  end if;

  if v_kind is null then
    delete from public.blocks where user_id = v_uid and blocked_user_id = v_target;
  else
    perform bj.ensure_profile_row(v_uid);
    insert into public.blocks (user_id, blocked_user_id, kind, created_at)
    values (v_uid, v_target, v_kind, bj.now())
    on conflict (user_id, blocked_user_id) do update set kind = excluded.kind;
  end if;
  return '{"ok": true}';
end
$$;

-------------------------------------------------------------------------------------------------
-- RPC: list_blocks({}) → { blocks: { userId, nickname, kind }[] } (newest first)
-------------------------------------------------------------------------------------------------
create or replace function public.list_blocks(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
begin
  perform bj.check_payload(p, '{}');
  return pg_catalog.jsonb_build_object('blocks', coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
             'userId', b.blocked_user_id, 'nickname', pr.nickname, 'kind', b.kind)
             order by b.created_at desc, b.blocked_user_id)
      from public.blocks b
      join public.profiles pr on pr.id = b.blocked_user_id
     where b.user_id = v_uid), '[]'));
end
$$;

call bj.lockdown();
