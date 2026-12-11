# ADR 0006: SQL tests on plain Postgres 16 with `auth`, `realtime` and `cron` shims

- **Status:** Accepted
- **Date:** 2026-12-01
- **Story:** BJ-103
- **Requirements:** NFR-MAINT-2, PRD §12.4, PRD §13, OQ-3

## Context

All server logic is SQL (ADR-0001), so SQL needs 100 % meaningful tests: RLS allowed and denied,
every RPC, state transitions, and scoring parity with `game-core` through the shared JSON test
vectors. The Supabase local stack needs Docker, which is not available in the build container. CI
(GitHub Actions) can run a `postgres:16` service container.

## Decision

- SQL tests run with **Jest against a real Postgres 16** (`PGHOST`/`PGUSER`/`PGPASSWORD`). Each
  test file creates a throw-away database, so files run in parallel without collisions.
- `supabase/tests` provides **shims** for the Supabase-specific pieces the migrations use:
  - `auth`: `auth.users`, `auth.uid()` and `auth.role()` reading `request.jwt.claims`, and the
    `anon`, `authenticated` and `service_role` roles. Tests switch identity with `set local role`
    and `set_config('request.jwt.claims', …)`.
  - `realtime`: `realtime.messages` and a `realtime.send()` that records calls in a table, so tests
    can assert broadcasts (count, topic, payload).
  - `cron`: a `cron.schedule()` that records jobs; tests call the job function directly.
- The migrations themselves are applied unchanged; the shims are created first, only in tests.
- A **smoke test against the real project** runs by hand before each release (as built, BJ-407:
  no CI workflow): after the migrations, call `get_app_config`, `ensure_profile` and
  `create_room` with a test user and check `bj.protocol_version()` and `cron.job`
  (`docs/RELEASE.md` row 4). `supabase/tests/client-game.test.ts` (BJ-403) also plays a full
  game through the app's own realtime client against the shims.

## Consequences

- Fast, Docker-free tests that exercise real Postgres semantics (RLS, transactions, `pgcrypto`).
- Shims can drift from Supabase's real behaviour (for example the `realtime.send` signature); the
  manual release smoke test is the guard, and the shims follow the Supabase documentation closely.
- Only extensions available on both sides may be used (for example `pgcrypto`); anything
  Supabase-only needs a shim and a note here.

## Alternatives

| Option                                 | Why not chosen                                                                |
| -------------------------------------- | ----------------------------------------------------------------------------- |
| Supabase CLI local stack (Docker)      | No Docker in the build container; heavy in CI.                                |
| pgTAP                                  | Needs the extension installed; Jest keeps one runner and one coverage report. |
| Test against the hosted project only   | Slow, shared state, needs secrets for every run, risks production data.       |
| Postgres compiled to WASM (in-process) | No `pgcrypto`; roles and RLS behaviour differ from server Postgres.           |
