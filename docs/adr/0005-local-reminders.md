# ADR 0005: Daily reminders as local scheduled notifications — no push tokens stored

- **Status:** Accepted
- **Date:** 2026-12-01
- **Story:** BJ-103
- **Requirements:** FR-073, FR-100, NFR-PRIV-1, NFR-COST-1, OQ-2

## Context

FR-100 asks for an opt-in daily challenge reminder at a user-chosen time (default 18:00) and a
"your streak ends tonight" nudge — nothing else in MVP. Server push would need stored push tokens
(personal data, NFR-PRIV-1), a sender job and a push service, while the content is predictable
from the device's own state (time of day, whether today's challenge is played).

## Decision

Use **local scheduled notifications** (`expo-notifications`, part of the Expo SDK) only:

- On opt-in, ask for the OS notification permission, then schedule a daily trigger at the chosen
  local time ("Dagens utmaning väntar!"). When today's challenge is played, cancel today's
  instance and schedule from tomorrow.
- The streak nudge is a one-off local notification at 20:00 on days when the streak is ≥ 2 and
  today is unplayed ("Din svit tar slut i kväll"); it is rescheduled on every app open.
- **No push token is requested or stored on the server.** Turning reminders off cancels all
  scheduled notifications. The cost is $0.

## Consequences

- $0, works offline, nothing to store, nothing to delete on account deletion.
- Reminders are only as fresh as the last app open (for example, a challenge played on another
  device may still trigger a reminder); acceptable for a gentle, opt-in reminder.
- Friend invite push (FR-101, v2) will need real push; that story adds token storage with a new
  ADR and a privacy update.

## Alternatives

| Option                                 | Why not chosen                                                                  |
| -------------------------------------- | ------------------------------------------------------------------------------- |
| Expo push service + server cron sender | Stores push tokens (personal data), needs a sender job and delivery monitoring. |
| Firebase Cloud Messaging directly      | The same token storage, plus a Firebase project and service-account secrets.    |
| No reminders                           | FR-073 and FR-100 ask for them; they support Day-7 retention (§2.3).            |
