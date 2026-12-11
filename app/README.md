# @bokstavsjakt/app

The Expo app (SDK 58, Expo Router, TypeScript strict). Android first; iOS and web from the same
code. Run from the repo root: `npm run verify` (all checks) or inside `app/`: `npm test`,
`npm run typecheck`, `npx expo start`.

Copy `.env.example` to `.env` and fill in the **public** Supabase URL and publishable key. A
secret / service-role key is refused at startup and by the test suite.

## Folder layout

| Path                  | What goes there                                                                                             |
| --------------------- | ----------------------------------------------------------------------------------------------------------- |
| `app/` (routes)       | Expo Router file routes only. Keep route files thin: read params, wire stores, render a screen component.   |
| `src/components/`     | Design-system components (`Button`, `Text`, `TopBar`, `Screen`, `Card`, …). Import each from its file.      |
| `src/screens/<area>/` | Screen components used by routes (pure UI + hooks), e.g. `src/screens/lobby/LobbyScreen.tsx`.               |
| `src/theme/`          | Folkkonst tokens (`tokens.ts`), `useTheme()`, contrast helpers, bundled fonts.                              |
| `src/i18n/`           | `sv.ts` (source of keys), `en.ts`, `t`/`useT`.                                                              |
| `src/api/`            | Supabase client and the typed RPC layer (`rpc.ts`): one function per RPC, zod-validated, typed error codes. |
| `src/stores/`         | Zustand stores (`settings`, `session`, `room`, …). One store per concern; no React inside.                  |
| `src/realtime/`       | Room channel client: pure modules, unit-tested without React.                                               |
| `src/storage/`        | AsyncStorage helpers (keys are prefixed `bj.` and versioned, e.g. `bj.settings.v1`).                        |
| `src/lib/`            | Small hooks/utilities (`useReducedMotion`, …).                                                              |
| `src/config/`         | Public env config (`env.ts`), brand constants.                                                              |
| `test/`               | Route tests (`test/routes/*.test.tsx`, because files under `app/` become routes), `setup.ts`, `utils.tsx`.  |

Imports: use the `@/` alias for `src/` (`import { Button } from '@/components/Button'`). No barrel
files (knip flags unused re-exports).

## Design system

- Screens follow the wireframes in `docs/design/01–19` and `docs/design/components.md`.
- Tokens come from `docs/design/tokens.json` (imported by `src/theme/tokens.ts`). Use
  `useTheme()` for colours/spacing/sizes; never hard-code hex values. Text colours must be one
  of the `contrastPairs` (tested in both themes). Links use `link`, the timer's last 10 s
  `timerLow`; Dalaröd (`primary`) is never a text colour.
- `Screen` is the root of every screen: `header={<TopBar …/>}`, primary actions go in
  `footer` (thumb-first, §9.1). Use `scroll={false}` when the body is a `FlatList` (lists that can
  hold 50 players must be virtualised, NFR-PERF-3). Full-screen errors/empty states use
  `StateScreen`.
- `Text` variants: `display`, `h1`, `h2`, `h3`, `body`, `bodyBold`, `label`, `caption`.
  Font scaling is capped at 200 %; layouts must wrap, not clip.
- `Button` variants: `primary` (one per screen), `secondary`, `tertiary`, `danger`, `link`.
  `Badge` variants: `known`, `count`, `host`, `pro`, `invalid`, `reported`, `override`.
  `LetterTile` sizes `xl`/`md`/`sm`; `TopBar compact` for in-game screens.
- Respect `useReducedMotion()` for every animation (NFR-ACC-4); durations from `motion`.
- Feedback: `showToast(t('…'), 'error' | 'success' | 'info')` (bottom snackbar).

## i18n

- All visible text and every `accessibilityLabel`/`accessibilityHint` comes from
  `src/i18n/sv.ts` (`npm run check:i18n` fails on literals in JSX). `en.ts` must have the same
  keys (type error otherwise). Use the keys and copy from `docs/design/copy-sv.md` and the screen
  files.
- In components: `const t = useT(); t('home.createRoom')`; outside React: `t('…')` from
  `@/i18n`. Interpolation `t('a11y.letterTile', { letter })`; plurals are `name_one` /
  `name_other` keys read as `t('common.players', { count })`.
- Keys `<screen>.<element>`; shared `common.*`, screen-reader-only `a11y.*`, full-screen states
  `state.*`, upsell notes `upsell.*` (only on allowed screens, FR-124). API errors:
  `errorMessage(t, err.code)` reads `error.<code>` (every code has copy; never show raw codes).
- Swedish copy: "du"-form, short, warm; Swedish words ("Rum", not "Lobby").

## State and API

- Stores are Zustand (`create`), persisted with `persist` + AsyncStorage only for device-local
  data. `useSettings` (theme, language), `useSession` (anonymous sign-in, profile; BJ-130).
  Tests reset stores with `resetStores()` from `test/utils.tsx` — add new stores there.
- Server calls: one typed function per RPC (see `src/api/profile.ts`) built on
  `callRpc(name, payload)` from `src/api/rpc.ts`. It sends `supabase.rpc(name, { p })`,
  validates both directions with the `@bokstavsjakt/protocol` `RPC` registry and throws
  `ApiError` with a typed `code` (docs/API.md §5 plus client codes `network`,
  `invalid_response`, `unknown`).
- Rooms / realtime (BJ-159):
  - Room screens call `useRoomConnection(roomId)` once (route level). They read
    `useRoom((s) => s.data?.snapshot)` and `s.status` (`connecting | live | reconnecting |
gone`). Show the reconnecting `<Banner>` while `reconnecting`, and `<ErrorState>` with
    `s.error` when `gone` or when `data.kicked`.
  - Every room RPC returns a `RoomSnapshot`. Pass it to `useRoom.getState().receiveSnapshot`.
  - All state changes go through the pure reducers in `src/realtime/roomReducer.ts`. Never
    mutate the snapshot elsewhere.
  - Countdowns use `remainingMs(deadline, data.clockOffsetMs, Date.now())` from
    `src/realtime/clock.ts`. Never send anything on a timer.
  - `round.reviewDoneCount` arrives coalesced (at most 10 updates per category), so the
    validation counter must tolerate jumps.
  - Tests: build snapshots and events from `test/room.ts`, which uses the protocol JSON
    fixtures.
- Error states: when an action fails with an `ApiError`, render
  `<ErrorState code={err.code} params={…} onRetry={…} />` from `src/screens/errors/ErrorState`
  (docs/design/19). Pass `inPlay: true` during a game so no Pro note appears. Use a toast only
  for errors that don't block the screen.
- Connectivity: read `useConnectivity((s) => s.online)` (NetInfo, started in the root layout).
  Show `<Banner>` under the TopBar when offline and disable entries that need the server. Solo
  practice must stay usable. Tests set `useConnectivity.setState({ online: false })`.
- Analytics: only `track(name, props)` from `src/analytics` (BJ-136). Events and their property
  types are the closed list in `src/analytics/events.ts`; free text never fits. It is a no-op
  without `EXPO_PUBLIC_POSTHOG_KEY`, without `analyticsConsent === true` or without a confirmed
  age of 13+. Writing `analyticsConsent` anywhere (dialog, Settings) creates or deletes the random
  analytics id immediately.
- Tests: `fakeSupabase({ rpc_name: (p) => result })` installs a fake client (throw
  `rpcFailure('room_full')` for server errors); `testProfile()` builds a profile.
- "✓ Känt ord" on the device: `isKnownWord(type, answer)` from `src/dictionary/knownWord` (bundled
  lists, game-core `normalize`; `null` or an unknown list type is simply not known). Solo practice
  and the round-result detail use it; the server answers the same from `dictionary_entries`.
- Backoff for retries: `backoffDelay(attempt)` from `src/lib/backoff.ts`.
- Lobby (BJ-158): `src/screens/lobby/LobbyScreen` is rendered by `RoomScreen`'s `LOBBY` branch.
  Room settings are edited at `/room/[id]/settings`, which is `CreateRoomScreen` with
  `editRoomId` (an empty password field keeps an existing password). The chat track's `ChatPanel` (BJ-222)
  sits under the player list.
- Reporting: `src/screens/moderation/ReportSheet` (`target`, `roomId`, `snapshot`,
  `initialReason?`, `onClose`) is the one report dialog, used from lobby rows, chat messages
  (`chat` preselected), the round-result detail and the game-over leaderboard (BJ-231). Build the
  snapshot with `reportSnapshot({ nickname, chat?, answers? })` (on-screen data only, ≤ 2000).
- Invites: `getAppInfo().inviteUrl(code)` builds the `https://…/r/<CODE>` link and
  `codeFromInvite` / `filterCodeInput` in `src/lib/invite.ts` read a code back.
- Browser game (BJ-282): the web export lives at `/Bokstavsjakt/play/`; the Pages invite page
  (`web/r/`) links to `../play/?code=<CODE>` (computers go there at once) and the start route
  redirects a valid `?code=` to `/r/<CODE>`. Web sells nothing: check `purchasesAvailable()`
  from `src/pro/upsell` and show `DownloadAppLink` / `upsell.web` instead of a Pro note or a store
  button (`selectPurchases` returns "unavailable" on web, `StoreScreen` renders the download card).
- Deep links (BJ-141): `app/+native-intent.tsx` maps `kubi://r/<CODE>` (old `bokstavsjakt://r/<CODE>` too) and
  `https://<pages>/Bokstavsjakt/r/<CODE>` to `/r/[code]` (`InviteScreen`, auto-join with source
  `link`). Before onboarding is done the code waits in `usePendingInvite` and Home redirects back
  to `/r/<CODE>` once onboarding finishes.

## Tests

- jest-expo + React Native Testing Library 14: `render`, `fireEvent`, `act`, `renderHook` are
  **async** (`await render(...)`).
- Query like a user: `getByRole('button', { name: 'Skapa rum' })`, `getByLabelText(...)` with the
  Swedish labels. Cover every screen state: loading, empty, error, success.
- Coverage ≥ 95 % (statements, branches, functions, lines) over `app/` and `src/`. Exclusions
  only with `/* istanbul ignore next -- reason */` on thin platform glue.
- Route tests use `renderRouter` from `expo-router/testing-library` (also async).

## Platform notes

- Monorepo Metro config in `metro.config.js` (watches the repo root so `@bokstavsjakt/*` TS
  sources resolve). Workspace packages are transformed by Jest (`transformIgnorePatterns`).
- Expo modules are added with `npx expo install` (SDK-matched versions) and every production
  dependency needs a row in `docs/DEPENDENCIES.md`.
- `minSdkVersion` is the Expo SDK default (ADR 0001).
