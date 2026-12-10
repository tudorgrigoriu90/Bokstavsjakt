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
- End every migration with `call bj.lockdown();`: it re-enables RLS on every public table,
  strips write grants from `anon`/`authenticated`, revokes `bj.*` functions from PUBLIC/anon and
  grants every `public` function (all of them are RPCs) to `authenticated` only (Postgres and
  Supabase grant new functions to PUBLIC/anon by default, which per-schema defaults cannot undo).
- Every table in `public` has RLS enabled and no write grants for `anon`/`authenticated`; reads
  are granted per table and column only where a policy needs them. All writes go through RPCs.
- Public RPCs are `public.<name>(p jsonb) returns jsonb`, `security definer`, `set search_path = ''`,
  executable by `authenticated` only.
- All time logic uses `bj.now()`, never `now()`, so tests can move time.

## Test helper API (`tests/helpers/testdb.ts`)

```ts
const db = await openTestDb();            // fresh database copied from the run's template
afterAll(() => db.close());               // drops it

const uid = await db.createUser({ nickname: 'Alva' }); // auth.users + profiles row
await db.grant(uid, 'pro', 'pack_jul');   // active entitlements (default: 'pro')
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

## Shared internal helpers (`bj.*`, reuse them in new RPCs)

| Helper                                                                                                                                                                                                                | Purpose                                                                                                                                                                                                        |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bj.now()`                                                                                                                                                                                                            | Server time (test clock aware). Never use `now()` in logic.                                                                                                                                                    |
| `bj.raise(code, detail jsonb?)`                                                                                                                                                                                       | Raise an API.md §5 error code.                                                                                                                                                                                 |
| `bj.require_uid()`                                                                                                                                                                                                    | `auth.uid()` or `not_authenticated`.                                                                                                                                                                           |
| `bj.check_payload(p, allowed[], required[])`                                                                                                                                                                          | Strict keys (`invalid_payload`).                                                                                                                                                                               |
| `bj.p_text / p_uuid / p_int / p_bool / p_text_array(p, key)`                                                                                                                                                          | Typed payload getters (`invalid_payload` on wrong type).                                                                                                                                                       |
| `bj.config_int(key, field, default)`                                                                                                                                                                                  | Read `app_config` (e.g. `limits`).                                                                                                                                                                             |
| `bj.rate_limit_check(uid, action, scope, max, window)` / `_record`                                                                                                                                                    | Sliding-window rate limits (`rate_limited`).                                                                                                                                                                   |
| `bj.idempotent_get(uid, rpc, key)` / `bj.idempotent_put(…, response)`                                                                                                                                                 | Stored responses for idempotency keys.                                                                                                                                                                         |
| `bj.ensure_profile_row(uid)`, `bj.check_not_banned(uid)`                                                                                                                                                              | Profile with defaults; `banned`.                                                                                                                                                                               |
| `bj.profile_json(uid)`, `bj.sanitize_nickname(text)`, `bj.config_has(key, value)`                                                                                                                                     | docs/API.md `Profile`; nickname rules (null = invalid); membership in an `app_config` id list (`avatars`, `quick_phrases`, `reaction_emoji`).                                                                  |
| `bj.has_pro(uid)`, `bj.owned_packs(uid)`, `bj.has_pack(uid, pack)`, `bj.has_all_packs(uid)`                                                                                                                           | Entitlements (`pro`, `pack_<id>`, `all_packs`).                                                                                                                                                                |
| `bj.contains_profanity(text)`, `bj.mask_profanity(text)`                                                                                                                                                              | sv+en profanity matcher (BJ-230, same vectors as content); `bj.is_profane(text, lang)`, `bj.mask_profanity(text, lang)` for other markets.                                                                     |
| `bj.is_room_member(room)`, `bj.round_answers_visible(round)`                                                                                                                                                          | RLS policy helpers (executable by `authenticated`).                                                                                                                                                            |
| `bj.normalize`, `bj.sanitize_answer`, `bj.is_same_answer`, `bj.starts_with_letter`, `bj.auto_invalid_reason`, `bj.group_duplicates`, `bj.decide_validity`, `bj.score_category`, `bj.rank_players`, `bj.validate_pool` | Game rules, identical to `packages/game-core` (pinned by the shared vectors in `tests/rules.test.ts`).                                                                                                         |
| `bj.committed_error(code, detail?)`                                                                                                                                                                                   | Return an API error _without_ rolling back (sets PostgREST `response.status` 400; body `{code, message, details, hint}`), for failures that must leave rate-limit rows. `TestDb.rpc` treats it like PostgREST. |
| `bj.lock_room(room)`, `bj.require_member(room, uid)`, `bj.is_stale(p, room)`                                                                                                                                          | Row lock (`room_not_found`), membership (`not_member`), `expectedVersion` check.                                                                                                                               |
| `bj.broadcast(room, type, payload)`, `bj.publish_state(room)`, `bj.publish_version(room)`                                                                                                                             | Realtime envelope on `room:<id>`; version bump + `state_changed`; version bump only.                                                                                                                           |
| `bj.room_snapshot(room, uid)`, `bj.room_public_snapshot(room)`, `bj.player_view(room, uid)`                                                                                                                           | API.md shapes.                                                                                                                                                                                                 |
| `call bj.lockdown()`                                                                                                                                                                                                  | Privilege baseline; last statement of every migration.                                                                                                                                                         |

## Edge Functions (`functions/`)

Deno functions stay thin: `functions/<name>/index.ts` only wires `Deno.env`, `fetch` and
`Deno.serve`; the logic lives in `functions/_shared/*.ts`, which is runtime-neutral and covered
100 % by Jest (`tests/revenuecat.test.ts`). Deploy the RevenueCat webhook with
`supabase functions deploy revenuecat-webhook --no-verify-jwt` and set
`supabase secrets set REVENUECAT_WEBHOOK_SECRET=…` (the same value as RevenueCat's Authorization
header). Sandbox (test) purchases are ignored unless `REVENUECAT_ALLOW_SANDBOX=true` (closed testing only;
never in production, BJ-393).
