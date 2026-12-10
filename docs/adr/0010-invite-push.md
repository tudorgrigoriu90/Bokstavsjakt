# ADR 0010: Room invite pushes through the Expo push service, opt-in tokens only

- **Status:** Accepted (sending waits for the Director's processor OK, OQ-84)
- **Date:** 2026-12-10
- **Story:** BJ-241
- **Requirements:** FR-101, NFR-PRIV-1, NFR-COST-1, OQ-84; amends ADR 0005

## Context

FR-101 asks for a push when a friend invites you to a room (BJ-223). Unlike the daily reminder
(ADR 0005), the device cannot know this in advance, so it needs server push and a stored push
token, which is personal data (NFR-PRIV-1 allows an optional push token). Cost must stay ≈ $0.

## Decision

- The app asks for the OS permission and sends its **Expo push token** (`set_push_token`) only
  when the player turns "Inbjudningar från vänner" on in Settings. Off deletes the token and
  anything queued. Players who never opt in have no token on the server. Tokens cascade with the
  profile ("Radera mina data") and are listed in the export (`pushToken`).
- `invite_friend` queues one push in `push_outbox` when the friend opted in, at most one per friend
  per 10 minutes. Blocks are respected (no invite across a block; a block drops queued pushes).
- The `push-sender` Edge Function (service role) claims the queue (`claim_push_outbox`), sends it
  through the free Expo push service in chunks of 100, and forgets tokens Expo reports as
  `DeviceNotRegistered` (`drop_push_token`). Pushes older than 15 minutes are dropped.
- With pg_net and pg_cron, a job pokes the function every minute while the queue is not empty; its
  URL is `app_config` `pushSender` `{ "url": … }`. The push text is localised by the sender
  (sv/en/ro) and carries only the room code and the inviter's nickname.
- Daily reminders stay local notifications (ADR 0005 is unchanged for them).

## Consequences

- $0: Expo push and Edge Functions are free at our volume.
- New processors: Expo (USA) and Google FCM / Apple APNs. Until the Director confirms them
  (OQ-84), builds ship without an EAS project id, so the Settings switch explains that friend
  notifications are not available and no token is ever stored.
- At-most-once delivery: a claimed push that fails to send is not retried (a late invite is
  useless anyway).
- Reversible: removing the switch and the queue call stops everything; dropping `push_tokens`
  removes the data.

## Alternatives

| Option                              | Why not chosen                                                        |
| ----------------------------------- | --------------------------------------------------------------------- |
| Firebase Cloud Messaging directly   | Needs a Firebase project and service-account secrets; iOS separately. |
| Polling for invites only (no push)  | Already there (Home, Vänner), but FR-101 asks for a push.             |
| Database webhook instead of pg_cron | Configured in the dashboard, not in migrations; harder to test.       |
