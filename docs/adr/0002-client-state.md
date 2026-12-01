# ADR 0002: Client game state in Zustand stores, plus React hooks

- **Status:** Accepted
- **Date:** 2026-12-01
- **Story:** BJ-103
- **Requirements:** NFR-MAINT-2, NFR-MAINT-5, NFR-REL-2, NFR-PERF-3, FR-032

## Context

The app holds a server-authoritative room snapshot (`RoomSnapshot`, `docs/API.md` §2) that is
replaced on every `state_changed` broadcast or re-fetch, plus local-only state: typed answers
(persisted on every change, FR-032), pending reports, settings and consent. The PRD (§12.1) asks
for a lightweight, testable store and requires an ADR for anything else. Screens with 50 players
must not re-render on every unrelated change (NFR-PERF-3).

## Decision

Use **Zustand** (MIT, about 1 kB gzipped, no providers) for client state:

- `roomStore`: the latest snapshot, `stateVersion` gap detection (ignore older, re-fetch on a
  gap), clock offset from `serverNow`. Only actions that accept a schema-validated protocol
  message may change it.
- `answersStore`: the draft answers of the current round, persisted to device storage on every
  change and cleared when the submission is acknowledged.
- `sessionStore`: profile, consent, entitlements (a read-only mirror of the server), settings.

Components read with selectors (`useRoomStore((s) => s.players)`) so only affected rows re-render.
Side effects (RPC calls, realtime subscriptions) live in hooks and services, not in the stores, so
stores stay pure and unit-testable without React.

## Consequences

- Stores are plain functions; tests call `getState()`/`setState()` directly and reach the 95 %
  coverage bar cheaply.
- No global provider tree; screens render in tests with a seeded store.
- Discipline is needed to keep server truth read-only on the client: no store action may compute
  scores or validity (NFR-SEC-2).
- Reversible: the stores sit behind small hooks (`useRoom()`, `useAnswers()`); swapping the
  library touches only those files.

## Alternatives

| Option                     | Why not chosen                                                                     |
| -------------------------- | ---------------------------------------------------------------------------------- |
| Redux Toolkit              | More boilerplate and a larger bundle for a one-screen-at-a-time game.              |
| React Context + useReducer | Every consumer re-renders on any change; poor fit for 50-player lists.             |
| TanStack Query only        | Good for request caching, but realtime snapshots and local drafts are not queries. |
| MobX                       | Implicit reactivity and decorators; harder to reason about version-gap handling.   |
| Jotai                      | Atom-per-field suits forms; the snapshot is one replaced document, not many atoms. |
