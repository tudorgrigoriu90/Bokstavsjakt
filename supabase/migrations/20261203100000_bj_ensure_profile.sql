-- BJ-130 · ensure_profile: the anonymous user's profile row (FR-003). Stores nothing that
-- identifies the person (NFR-PRIV-1): only the nickname, avatar id and app settings they choose.

-- The caller's own Profile as docs/API.md §2 defines it.
create or replace function bj.profile_json(p_uid uuid) returns jsonb
language sql stable
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
      'userId', id,
      'nickname', nickname,
      'avatar', avatar,
      'ageConfirmed', age_confirmed,
      'showProBadge', show_pro_badge,
      'settings', settings)
    from public.profiles where id = p_uid
$$;

-------------------------------------------------------------------------------------------------
-- RPC: ensure_profile({}) → Profile. Idempotent: creates the row with defaults once.
-------------------------------------------------------------------------------------------------
create or replace function public.ensure_profile(p jsonb) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := bj.require_uid();
begin
  perform bj.check_payload(p, '{}');
  perform bj.ensure_profile_row(v_uid);
  return bj.profile_json(v_uid);
end
$$;

call bj.lockdown();
