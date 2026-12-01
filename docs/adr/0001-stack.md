# ADR 0001: Stack — Expo + Expo Router client, Supabase with Postgres RPCs, one monorepo

- **Status:** Accepted
- **Date:** 2026-12-01
- **Story:** BJ-103
- **Requirements:** NFR-MAINT-3, NFR-MAINT-4, NFR-COST-1, NFR-SEC-1, NFR-SEC-2, FR-140, FR-141, FR-142, OQ-20

## Context

Bokstavsjakt is a real-time party game for Android first, iOS-ready and with a web join in v2
(PRD §7.15). It must run at ≈ $0/month (§16), keep the server authoritative for letters, deadlines,
scoring and entitlements (NFR-SEC-2) and avoid always-on server processes. The builders are a
small team (Director + Claude Code), so fewer moving parts beat flexibility. The PRD fixes the
stack in §12.1; this ADR records it so it is not re-litigated.

## Decision

1. **Client:** Expo (React Native) + TypeScript `strict`, **Expo SDK 58** (or the latest stable SDK
   at build time if 58 is not yet stable, OQ-20) with **Expo Router** (file-based routes in
   `app/app/`). Animations use `react-native-reanimated` (bundled with Expo). Fonts (Rubik, Nunito
   Sans, OFL) are bundled, never fetched at runtime. Android `minSdkVersion` is the Expo SDK
   default (NFR-COMP-1).
2. **Backend:** one **Supabase** project — Postgres, anonymous Auth, Realtime (Broadcast +
   Presence), Edge Functions (Deno) and `pg_cron` (environments in ADR-0004).
3. **Server logic is RPC-first:** every state transition, validation decision and score is a
   `security definer` Postgres function called through `supabase.rpc` (shape in ADR-0007, contract
   in `docs/API.md`). Edge Functions only where HTTP is needed (the purchase webhook, ADR-0003).
   Rooms advance on client request (`advance_room`) plus a `pg_cron` sweep every minute, so no
   process needs to stay up.
4. **Monorepo** with npm workspaces: `packages/game-core` (pure rules, 100 % coverage, JSON test
   vectors shared with SQL), `packages/protocol` (zod schemas for `docs/API.md`),
   `packages/content`, `supabase/`, `pipeline/`, `app/`, plus `docs/` and `web/`. One
   `npm run verify` gate for everything (PRD §14.4).

## Consequences

- One language (TypeScript) on the client and in tooling; SQL on the server. Game rules exist twice
  (TS and plpgsql) and are kept identical by the shared test vectors (PRD §12.4).
- Transactions, RLS and validation live in one place (Postgres); the client never writes tables
  directly (NFR-SEC-1).
- Free-tier limits of Supabase apply (database size, realtime connections and messages, project
  pausing). Mitigated by the message budget (`docs/CAPACITY.md`), the 24 h retention job and the
  pause runbook (`docs/runbooks/supabase-restore.md`).
- Moving off Supabase later means porting the RPCs to any Postgres plus a realtime layer; the
  client depends only on `packages/protocol` and a thin RPC wrapper, which keeps that possible.

## Alternatives

| Option                                           | Why not chosen                                                                       |
| ------------------------------------------------ | ------------------------------------------------------------------------------------ |
| Flutter                                          | A second language (Dart) and no code sharing with the TypeScript rule vectors.       |
| Native Kotlin + Swift                            | Two codebases for a small team; iOS would be a rewrite.                              |
| Firebase (Firestore + Cloud Functions)           | Functions need a paid plan; no SQL transactions or RLS for scoring.                  |
| Own Node/WebSocket server (any PaaS)             | An always-on process costs money or sleeps on free tiers; we would run the ops.      |
| Edge Functions for all game logic                | Extra network hop, cold starts and no transaction around the read-check-write cycle. |
| Polyrepo (separate app / server / content repos) | Contract and test-vector drift across repos; one story would span several pushes.    |
