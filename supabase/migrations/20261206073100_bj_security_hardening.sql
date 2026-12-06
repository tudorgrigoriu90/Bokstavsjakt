-- BJ-316 · Security review: service-only RPCs (Supabase security advisor finding).
-- public.apply_entitlement_event(p) refuses every caller but service_role internally, yet
-- bj.lockdown() granted it to `authenticated` like every other public function, so the advisor
-- reported it as executable by signed-in users. Defence in depth: such functions are listed in
-- bj.service_rpcs, and bj.lockdown() now revokes them from PUBLIC/anon/authenticated and grants
-- them to service_role only, every time it runs (it is the last statement of every migration).

create table if not exists bj.service_rpcs (
  signature text primary key  -- regprocedure text, e.g. 'public.apply_entitlement_event(jsonb)'
);
revoke all on table bj.service_rpcs from public, anon, authenticated;

insert into bj.service_rpcs (signature) values ('public.apply_entitlement_event(jsonb)')
on conflict do nothing;

create or replace procedure bj.lockdown()
language plpgsql
set search_path = ''
as $$
declare
  t text;
  f regprocedure;
begin
  for t in select tablename from pg_catalog.pg_tables where schemaname = 'public' loop
    execute pg_catalog.format('alter table public.%I enable row level security', t);
    execute pg_catalog.format(
      'revoke insert, update, delete, truncate, references, trigger on table public.%I from anon, authenticated', t);
    execute pg_catalog.format('revoke all on table public.%I from anon', t);
  end loop;
  revoke execute on all routines in schema bj from public, anon;
  revoke execute on all routines in schema public from public, anon;
  grant execute on all functions in schema public to authenticated;
  -- Service-only RPCs (webhooks): a listed function that no longer exists is skipped.
  for f in select pg_catalog.to_regprocedure(s.signature) from bj.service_rpcs s
            where pg_catalog.to_regprocedure(s.signature) is not null loop
    execute pg_catalog.format('revoke execute on function %s from public, anon, authenticated', f);
    execute pg_catalog.format('grant execute on function %s to service_role', f);
  end loop;
end
$$;

call bj.lockdown();
