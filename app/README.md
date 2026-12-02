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

- Use `useTheme()` for colours/spacing; never hard-code hex values in screens. Text colours must
  be one of the pairs in `TEXT_PAIRS` (contrast-tested in both themes). Dalaröd is never a text
  colour.
- `Screen` is the root of every screen: `header={<TopBar …/>}`, primary actions go in
  `footer` (thumb-first, §9.1). Use `scroll={false}` when the body is a `FlatList` (lists that can
  hold 50 players must be virtualised, NFR-PERF-3).
- `Text` variants: `display`, `title`, `heading`, `body`, `bodyBold`, `label`, `caption`. Font
  scaling is capped at 200 %; layouts must wrap, not clip.
- Buttons: `primary` (Dalaröd, one per screen), `secondary` (Vete), `tertiary`, `danger`.
- Respect `useReducedMotion()` for every animation (NFR-ACC-4).
- Feedback: `showToast(t('…'), 'error' | 'success' | 'info')`.

## i18n

- All visible text and every `accessibilityLabel`/`accessibilityHint` comes from
  `src/i18n/sv.ts` (`npm run check:i18n` fails on literals in JSX). `en.ts` must have the same
  keys (type error otherwise).
- In components: `const t = useT(); t('home.createRoom')`; outside React: `t('…')` from
  `@/i18n`. Interpolation `t('a11y.letter', { letter })`; plurals are `{ one, other }` entries read
  with `t('common.players', { count })`.
- Group keys by screen (`lobby.*`, `create.*`), shared words in `common.*`, error codes in
  `errors.<code>` (one entry per API error code).
- Swedish copy: "du"-form, short, warm; Swedish words ("Rum", not "Lobby").

## State and API

- Stores are Zustand (`create`), persisted with `persist` + AsyncStorage only for device-local
  data. Tests reset stores via `test/utils.tsx`.
- Server calls go through `src/api/rpc.ts`: `supabase.rpc(name, { p })`, request and response
  validated with `@bokstavsjakt/protocol` schemas, failures thrown as `ApiError` with a typed
  `code` (docs/API.md §5). Map codes to copy with `t('errors.<code>')`.
- Get the client with `getSupabase()`; tests inject a fake with `setSupabaseForTests(fake)` (see
  `test/utils.tsx` → `fakeSupabase`).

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
