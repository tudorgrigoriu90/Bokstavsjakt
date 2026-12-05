-- Shim: the database roles every Supabase project has (ADR-0006).
-- Roles are cluster-wide, so this tolerates a parallel run having created them already.
do $$
declare
  r text;
begin
  foreach r in array array['anon', 'authenticated', 'service_role', 'authenticator'] loop
    begin
      execute format('create role %I nologin', r);
    exception
      when duplicate_object or unique_violation then null;
    end;
  end loop;
end
$$;

-- service_role bypasses RLS on Supabase.
alter role service_role bypassrls;

grant usage on schema public to anon, authenticated, service_role;

-- Supabase grants everything in `public` to the API roles by default. We replicate that so the
-- migrations' explicit revokes are tested against the same starting point as production.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
