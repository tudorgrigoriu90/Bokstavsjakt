# Dependency register (NFR-MAINT-5)

Every **production** dependency of every workspace has one row here. `npm run verify` fails when
a workspace's `dependencies` contains a package that is not listed (`scripts/check-deps.mjs`).
Development-only tools are recorded in the commit body that adds them.

Rules: licence compatible with commercial use (MIT, Apache-2.0, BSD, ISC, OFL for fonts); actively
maintained; prefer Expo SDK modules and the standard library; note the size impact on the app.

| Package                                     | Licence                     | Size impact                         | Reason                                                                                                                   |
| ------------------------------------------- | --------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `expo`                                      | MIT                         | runtime + modules (base of the app) | Expo SDK 58: one codebase for Android/iOS/web, free tooling (PRD §12.1)                                                  |
| `expo-router`                               | MIT                         | small (on top of react-navigation)  | File-based routes and deep links (`bokstavsjakt://`, `/r/<CODE>`)                                                        |
| `expo-constants`                            | MIT                         | tiny (SDK module)                   | App version and `extra` config (pages domain)                                                                            |
| `expo-font`                                 | MIT                         | tiny (SDK module)                   | Loads the bundled Rubik / Nunito Sans fonts                                                                              |
| `expo-linking`                              | MIT                         | tiny (SDK module)                   | Deep-link URL parsing / creation (required by expo-router)                                                               |
| `react`                                     | MIT                         | core                                | UI library (pinned by Expo SDK 58)                                                                                       |
| `react-dom`                                 | MIT                         | web only                            | Expo web target (FR-142), pinned by the SDK                                                                              |
| `react-native`                              | MIT                         | core                                | Native runtime (pinned by Expo SDK 58)                                                                                   |
| `react-native-web`                          | MIT                         | web only                            | Expo web target (FR-142)                                                                                                 |
| `react-native-safe-area-context`            | MIT                         | small native module                 | Safe-area insets for the Screen container (expo-router peer)                                                             |
| `react-native-screens`                      | MIT                         | small native module                 | Native navigation containers (expo-router peer)                                                                          |
| `@react-native-async-storage/async-storage` | MIT                         | small native module                 | Persists the anonymous Supabase session, settings and in-round answers (FR-032)                                          |
| `@supabase/supabase-js`                     | MIT                         | ~50 kB min+gz                       | Supabase Auth (anonymous), RPC and Realtime Broadcast client                                                             |
| `expo-system-ui`                            | MIT                         | tiny (SDK module)                   | Applies light/dark root background (`userInterfaceStyle: automatic`) on Android                                          |
| `expo-status-bar`                           | MIT                         | tiny (SDK module)                   | Status bar style per theme                                                                                               |
| `react-native-svg`                          | MIT                         | ~0.5 MB native                      | Renders the original SVG avatars, ornaments and the join QR code                                                         |
| `zustand`                                   | MIT                         | ~1 kB                               | Client state stores (ADR 0002): session, settings, room                                                                  |
| `@expo-google-fonts/rubik`                  | MIT (code) + OFL-1.1 (font) | ~2 × 120 kB TTF bundled             | Rubik 700/800 headings and buttons (§9.2), bundled, never fetched at runtime                                             |
| `@expo-google-fonts/nunito-sans`            | MIT (code) + OFL-1.1 (font) | ~5 × 90 kB TTF bundled              | Nunito Sans 400–800 UI text (§9.2), bundled                                                                              |
| `zod`                                       | MIT                         | ~15 kB min+gz                       | Schema validation of every RPC payload/response and realtime event (NFR-SEC-9); same library as `@bokstavsjakt/protocol` |
| `@react-native-community/netinfo`           | MIT                         | small native module (SDK 58 pinned) | Detects "no connection" for the Home offline banner and offline-capable entries (FR-010, BJ-140)                         |
| `expo-audio`                                | MIT                         | small native module (Expo SDK)      | Plays the bundled CC0 sound effects (§9.2, BJ-333); playback only, microphone permission disabled                        |
| `expo-camera`                               | MIT                         | small native module (Expo SDK)      | Scans the room QR code on the join screen (FR-022, BJ-157); camera asked only on tap, microphone permission disabled     |
| `react-native-qrcode-svg`                   | MIT                         | ~40 kB + `qrcode` (MIT)             | Draws the room QR code in the lobby (FR-022, BJ-158) on top of the bundled `react-native-svg`; pinned exactly at 6.3.54  |
| `expo-haptics`                              | MIT                         | tiny (SDK module)                   | Haptic feedback for key moments, behind the Vibration toggle (§9.2, BJ-333)                                              |
| `expo-file-system`                          | MIT                         | small native module (Expo SDK)      | Writes the data export as a `.json` file in the app cache before sharing (FR-112, BJ-252)                                |
| `expo-sharing`                              | MIT                         | small native module (Expo SDK)      | Opens the share sheet for the data export file (FR-112, BJ-252); share-into extension not enabled                        |
| `expo-notifications`                        | MIT                         | small native module                 | Opt-in local daily reminders (FR-100, BJ-240); no push token is requested (ADR-0005)                                     |
| `react-native-purchases`                    | MIT                         | native module (RevenueCat SDK)      | One-time IAP (Pro, packs) via Play Billing / StoreKit with store prices and restore (ADR-0003, BJ-261)                   |
