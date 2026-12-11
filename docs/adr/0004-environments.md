# ADR 0004: Environments — local Postgres, one production Supabase project, feature flags in `app_config`

- **Status:** Accepted
- **Date:** 2026-12-01
- **Story:** BJ-103
- **Requirements:** PRD §12.5, PRD §14.11, NFR-COST-1, NFR-REL-6, D6, OQ-17

## Context

The Supabase free plan allows only a few free projects per account (verify at build time), and
the Director's other app may already use one. Paid branching or a paid staging project breaks the
$0 invariant. Risky features (free-text chat, public rooms) must be switchable without a release
(§14.11).

## Decision

- **local:** plain Postgres 16 with schema shims for SQL tests (ADR-0006); the app runs against a
  fake RPC layer in unit tests.
- **prod:** **one** free Supabase project. Migrations are applied in file-name order from
  `supabase/migrations` by an operator: the SQL editor or the Supabase management API (as built,
  BJ-407: there is no migration workflow in `.github/workflows`, because it would need the database
  password or an access token as a CI secret).
- **No staging project by default.** Pre-release checks run in prod behind **`app_config` feature
  flags** (the `flags` jsonb returned by `get_app_config`), in rooms created by tester accounts.
  A second free project is used as `staging` **only if** the Director confirms a free project slot
  is available; then the same migrations are applied there first.
- Minimum and recommended app versions also live in `app_config` (NFR-REL-6).

## Consequences

- $0 and one set of secrets to manage.
- Testing in prod needs care: tester rooms are ordinary rooms and expire after 24 h like any other
  (NFR-SCALE-4). Migrations must be backwards-compatible with the released app (expand, then
  contract), because there is no staging buffer.
- Flags are read on app start and on reconnect, so switching a feature off takes effect within one
  session, not instantly.
- Reversible: adding a staging project later only adds a second target for the same migrations.

## Alternatives

| Option                                   | Why not chosen                                                                   |
| ---------------------------------------- | -------------------------------------------------------------------------------- |
| Second free Supabase project for staging | Kept as an option; may exceed the free project limit (the Director's other app). |
| Supabase branching                       | Paid feature; breaks the $0 invariant.                                           |
| Self-hosted Supabase for staging         | Needs a server we would pay for and operate.                                     |
| A third-party feature-flag service       | Another processor and account for what one jsonb column does.                    |
