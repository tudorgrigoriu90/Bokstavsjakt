# `supabase/` · backend (migrations, RPCs, RLS, SQL tests)

The whole server is Postgres: tables with Row Level Security, `security definer` RPCs in `public`
and internal helpers in schema `bj`. The client ↔ server contract is [`docs/API.md`](../docs/API.md);
this folder implements it exactly.

## Layout

| Path                    | What                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------ |
| `migrations/*.sql`      | `<YYYYMMDDHHMMSS>_<name>.sql` (Supabase CLI convention), applied in name order.      |
| `tests/shims/*.sql`     | What Supabase provides but plain Postgres lacks (roles, `auth`, `realtime`, `cron`). |
| `tests/helpers/*.ts`    | Migration runner, database lifecycle and the `TestDb` API (100 % covered).           |
| `tests/global-setup.ts` | Builds one migrated template database per Jest run.                                  |
| `tests/**/*.test.ts`    | SQL tests through Jest + `pg`. Each file copies the template into its own database.  |

## Running the tests

```bash
service postgresql start      # if `pg_isready -h localhost` fails
npm test -w supabase          # or `npm run verify` from the repo root
```

The suite reads `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD` (defaults `localhost:5432`,
`postgres`/`postgres`). CI provides a Postgres 16 service container with the same values.

## Shims (ADR-0006)

There is no Docker or Supabase CLI in the build container, so the tests run on plain Postgres 16.
The shims are applied **before** the migrations, only in tests:

- `00_roles.sql`: roles `anon`, `authenticated`, `service_role` (bypasses RLS) and Supabase's
  default privileges in `public` (everything granted to the API roles). The migrations revoke
  those defaults explicitly, so the tests start from the same place as production.
- `01_auth.sql`: `auth.users (id, is_anonymous, created_at)`, `auth.uid()` and `auth.role()`
  reading `request.jwt.claims` exactly like Supabase.
- `02_realtime.sql`: `realtime.messages`, `realtime.topic()` (reads the `realtime.topic` setting)
  and `realtime.send(payload, event, topic, private)`, which stores every broadcast so tests can
  count them (message budget, NFR-PERF-4).
- `03_cron.sql`: `cron.job`, `cron.schedule(name, schedule, command)` (upsert by name) and
  `cron.unschedule(name)`. Tests call scheduled commands directly with a controlled clock.

## Rules for migrations (they must also run unchanged on Supabase)

- Never edit a migration once it is on `main`; add a new one (`create or replace` for functions).
- Qualify everything: functions use `set search_path = ''`. Extensions live in schema
  `extensions` (Supabase's layout), e.g. `extensions.gen_random_bytes(…)`, `extensions.crypt(…)`.
- `pg_cron` exists on Supabase but not in plain Postgres: migrations only create the extension
  when `pg_available_extensions` lists it and then call `cron.schedule` (the shim in tests).
- Every table in `public` has RLS enabled and no write grants for `anon`/`authenticated`; reads
  are granted per table and column only where a policy needs them. All writes go through RPCs.
- Public RPCs are `public.<name>(p jsonb) returns jsonb`, `security definer`, `set search_path = ''`,
  executable by `authenticated` only.
- All time logic uses `bj.now()`, never `now()`, so tests can move time.

## Test helper API (`tests/helpers/testdb.ts`)

```ts
const db = await openTestDb();            // fresh database copied from the run's template
afterAll(() => db.close());               // drops it

const uid = await db.createUser();        // auth.users row (+ profile once BJ-115 is in)
await db.rpc(uid, 'create_room', { settings });          // public.create_room(p) as uid
const err = await db.rpcError(uid, 'join_room', { code }); // { code, detail, sqlState }
await db.asUser(uid, (q) => q('select * from rooms'));   // role authenticated + JWT claims
await db.asAnon((q) => q('…'));  await db.asService((q) => q('…'));
await db.sql('select …', [params]);       // superuser, bypasses RLS (arrange / inspect)
await db.admin(async (q) => { … });       // several superuser statements in one transaction

db.clock.set('2026-12-01T10:00:00Z');     // bj.now() is frozen at this time
db.clock.advance(3.1);                     // seconds
db.clock.reset();                          // back to real time

await db.broadcasts('room:<id>');          // captured realtime.send calls, in order
await db.clearBroadcasts();
```

Every public SQL function must be called by some test (`tests/harness.test.ts` fails otherwise),
and every documented error code of an RPC has a test.
