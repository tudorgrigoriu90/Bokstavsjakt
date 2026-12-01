# Dependency register (NFR-MAINT-5)

Every **production** dependency of every workspace has one row here. `npm run verify` fails when
a workspace's `dependencies` contains a package that is not listed (`scripts/check-deps.mjs`).
Development-only tools are recorded in the commit body that adds them.

Rules: licence compatible with commercial use (MIT, Apache-2.0, BSD, ISC, OFL for fonts); actively
maintained; prefer Expo SDK modules and the standard library; note the size impact on the app.

| Package                                     | Licence | Size impact                         | Reason                                                                          |
| ------------------------------------------- | ------- | ----------------------------------- | ------------------------------------------------------------------------------- |
| `expo`                                      | MIT     | runtime + modules (base of the app) | Expo SDK 58: one codebase for Android/iOS/web, free tooling (PRD §12.1)         |
| `expo-router`                               | MIT     | small (on top of react-navigation)  | File-based routes and deep links (`bokstavsjakt://`, `/r/<CODE>`)               |
| `expo-constants`                            | MIT     | tiny (SDK module)                   | App version and `extra` config (pages domain)                                   |
| `expo-font`                                 | MIT     | tiny (SDK module)                   | Loads the bundled Rubik / Nunito Sans fonts                                     |
| `expo-linking`                              | MIT     | tiny (SDK module)                   | Deep-link URL parsing / creation (required by expo-router)                      |
| `react`                                     | MIT     | core                                | UI library (pinned by Expo SDK 58)                                              |
| `react-dom`                                 | MIT     | web only                            | Expo web target (FR-142), pinned by the SDK                                     |
| `react-native`                              | MIT     | core                                | Native runtime (pinned by Expo SDK 58)                                          |
| `react-native-web`                          | MIT     | web only                            | Expo web target (FR-142)                                                        |
| `react-native-safe-area-context`            | MIT     | small native module                 | Safe-area insets for the Screen container (expo-router peer)                    |
| `react-native-screens`                      | MIT     | small native module                 | Native navigation containers (expo-router peer)                                 |
| `@react-native-async-storage/async-storage` | MIT     | small native module                 | Persists the anonymous Supabase session, settings and in-round answers (FR-032) |
| `@supabase/supabase-js`                     | MIT     | ~50 kB min+gz                       | Supabase Auth (anonymous), RPC and Realtime Broadcast client                    |
| `expo-system-ui`                            | MIT     | tiny (SDK module)                   | Applies light/dark root background (`userInterfaceStyle: automatic`) on Android |
