-- BJ-350: PostgREST calls bj.pre_request() before every API request, as the request's role.
-- Only `authenticated` could execute it, so every request made with the secret key (role
-- service_role: the usage and health jobs, the RevenueCat webhook) failed with 42501 / HTTP 403.
-- bj.lockdown() never revokes from service_role, so this grant survives later migrations.
grant execute on function bj.pre_request() to service_role;
