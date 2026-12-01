# ADR 0007: RPC shape `fn(p jsonb) returns jsonb` with strict key checks and string error codes

- **Status:** Accepted
- **Date:** 2026-12-01
- **Story:** BJ-103
- **Requirements:** NFR-SEC-1, NFR-SEC-9, NFR-REL-3, NFR-REL-6, PRD §12.3

## Context

The client calls about 35 server functions (`docs/API.md` §3). NFR-SEC-9 requires schema
validation of every payload with unknown fields rejected. Postgres RPCs with named arguments make
optional fields, versioning and validation awkward (overloads, `null` versus missing), and raw
database errors are hard to map to friendly Swedish messages.

## Decision

- Every RPC is `public.fn(p jsonb) returns jsonb`, `security definer`, `set search_path = ''`,
  granted to `authenticated` only, and reads the caller from `auth.uid()`.
- Payload keys are camelCase. The function first checks the keys against an allow-list and the
  type of each key; an unknown or ill-typed key raises `invalid_payload`. The client validates the
  same shape with the zod schema in `packages/protocol` before sending.
- Errors are raised as `raise exception '<code>' using errcode = 'P0001'` with an optional
  `detail`. The client maps `error.message` (the code) to an i18n key. The code list in
  `docs/API.md` §5 is closed: adding a code is a contract change.
- State-changing calls are idempotent (idempotency keys or natural keys) and may carry
  `expectedVersion`; a stale version returns the current snapshot instead of mutating.
- Breaking changes bump `PROTOCOL_VERSION` and `app_config.min_version` (NFR-REL-6).

## Consequences

- One generic client wrapper (`rpc(name, payload, schema)`) and one SQL helper for key checks;
  adding an optional field is not breaking.
- Postgres cannot type-check the jsonb body when the function is defined; SQL tests must cover
  every `invalid_payload` path.
- Error codes are stable identifiers, so Swedish copy can change without a server release.

## Alternatives

| Option                             | Why not chosen                                                                        |
| ---------------------------------- | ------------------------------------------------------------------------------------- |
| Named SQL arguments per field      | Overload ambiguity; `null` versus missing is indistinguishable; no unknown-key check. |
| Direct table writes guarded by RLS | Game rules (deadlines, limits, scoring) cannot be expressed safely as policies.       |
| GraphQL (`pg_graphql`)             | A larger surface to secure; mutations would still need functions for the rules.       |
| SQLSTATE-only error codes          | Five-character codes are unreadable and collide with Postgres' own codes.             |
