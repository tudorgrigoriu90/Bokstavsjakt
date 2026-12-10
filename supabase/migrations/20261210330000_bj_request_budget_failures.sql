-- BJ-391 · The request budget cannot be bypassed (audit SEC-1).
-- 1. PostgREST also runs RPCs for GET requests, inside a read-only transaction, which the budget
--    skipped (it only counts requests that may write). The pre-request hook now refuses RPC calls
--    made with GET (invalid_payload { field: "method" }); only get_app_config stays readable.
-- 2. The budget counters are rows in the request's own transaction, so a call that failed rolled
--    its count back: failing calls were free. Sequences are not transactional, so every counted
--    request now also bumps a count-min sketch of sequences (2 rows × 256 counters, hashed by
--    user). A pg_cron job marks the counters every minute; above `requestsPerMinuteSketch` (300,
--    a little above the 240 total budget to absorb hash collisions) since the last mark the
--    request is rate_limited { action: "requests" }. With no mark in the last 3 minutes (the
--    scheduler is down) the sketch is skipped rather than locking everyone out; the monitoring
--    job reports a stopped scheduler.

do $$
begin
  for r in 0..1 loop
    for c in 0..255 loop
      execute pg_catalog.format('create sequence if not exists bj.req_sketch_%s_%s', r, c);
    end loop;
  end loop;
end
$$;

create table bj.request_sketch_marks (
  seq text primary key,
  value bigint not null,
  marked_at timestamptz not null
);

update public.app_config
   set value = value || '{"requestsPerMinuteSketch": 300}'::jsonb
 where key = 'limits' and not value ? 'requestsPerMinuteSketch';

-- Records every sketch counter's current value; a request counts what came after the last mark.
create or replace function bj.mark_request_sketch() returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  n integer;
begin
  insert into bj.request_sketch_marks (seq, value, marked_at)
  select s.sequencename, coalesce(s.last_value, 0), bj.now()
    from pg_catalog.pg_sequences s
   where s.schemaname = 'bj' and s.sequencename like 'req\_sketch\_%'
  on conflict (seq) do update set value = excluded.value, marked_at = excluded.marked_at;
  get diagnostics n = row_count;
  return n;
end
$$;

-- Counts one request of p_uid in the sketch; the estimate of its requests since the last mark,
-- or null when there is no recent mark.
create or replace function bj.sketch_take(p_uid uuid) returns bigint
language plpgsql security definer
set search_path = ''
as $$
declare
  v_seq text;
  v_mark bj.request_sketch_marks;
  v_est bigint;
  v_n bigint;
begin
  for r in 0..1 loop
    v_seq := pg_catalog.format('req_sketch_%s_%s', r,
      ((pg_catalog.hashtext(p_uid::text || ':' || r) % 256) + 256) % 256);
    v_n := pg_catalog.nextval(('bj.' || v_seq)::regclass);
    select * into v_mark from bj.request_sketch_marks m where m.seq = v_seq;
    if v_mark.seq is null or v_mark.marked_at < bj.now() - interval '3 minutes' then
      return null;
    end if;
    v_est := least(coalesce(v_est, v_n - v_mark.value), v_n - v_mark.value);
  end loop;
  return v_est;
end
$$;

create or replace function bj.pre_request() returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_app integer[];
  v jsonb;
  v_path text := coalesce(pg_catalog.current_setting('request.path', true), '');
  v_uid uuid;
  v_rpc text;
  v_limits jsonb;
  v_own jsonb;
begin
  if v_path = '/rpc/get_app_config' then
    return;
  end if;
  -- Minimum supported version (BJ-304).
  v_app := bj.semver(nullif(pg_catalog.current_setting('request.headers', true), '')::jsonb
                     ->> 'x-app-version');
  if v_app is not null then
    v := bj.app_versions();
    if v_app < bj.semver(v ->> 'minVersion') then
      perform bj.raise('update_required',
                       pg_catalog.jsonb_build_object('minVersion', v ->> 'minVersion'));
    end if;
  end if;
  -- RPCs only by POST (BJ-391): a GET runs read-only and would not be counted.
  if v_path like '/rpc/%'
     and pg_catalog.upper(coalesce(pg_catalog.current_setting('request.method', true), '')) in ('GET', 'HEAD') then
    perform bj.raise('invalid_payload', '{"field": "method"}');
  end if;

  -- Request budget (BJ-345): signed-in users only, and only requests that may write.
  v_uid := auth.uid();
  if v_uid is null or pg_catalog.current_setting('transaction_read_only') = 'on'
     or coalesce(nullif(pg_catalog.current_setting('request.jwt.claims', true), '')::jsonb
                 ->> 'role', '') <> 'authenticated' then
    return;
  end if;
  v_rpc := case when v_path like '/rpc/%' then pg_catalog.substr(v_path, 6) else 'rest' end;
  v_limits := coalesce((select value from public.app_config where key = 'limits'), '{}');

  -- Failing calls too (BJ-391): the sketch survives the request's rollback.
  if bj.sketch_take(v_uid) > coalesce((v_limits ->> 'requestsPerMinuteSketch')::integer, 300) then
    perform bj.raise('rate_limited', '{"action": "requests"}');
  end if;

  v_own := v_limits -> 'rpcLimits' -> v_rpc;
  if pg_catalog.jsonb_typeof(v_own) = 'array'
     and not bj.budget_take(v_uid, 'own:' || v_rpc, (v_own ->> 0)::integer, (v_own ->> 1)::integer) then
    perform bj.raise('rate_limited', pg_catalog.jsonb_build_object('action', v_rpc));
  end if;
  if not bj.budget_take(v_uid, 'rpc:' || v_rpc,
                        coalesce((v_limits ->> 'requestsPerMinute')::integer, 60), 60)
     or not bj.budget_take(v_uid, 'all',
                           coalesce((v_limits ->> 'requestsPerMinuteTotal')::integer, 240), 60) then
    perform bj.raise('rate_limited', '{"action": "requests"}');
  end if;
end
$$;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('bj-request-sketch-mark', '* * * * *', 'select bj.mark_request_sketch()');
  end if;
end
$$;

call bj.lockdown();
grant execute on function bj.pre_request() to authenticated, service_role;
