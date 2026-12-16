# 17 · Settings, privacy, licences

- **Route:** `/settings`, `/settings/blocked`, `/settings/about`, `/settings/licenses`
- **Requirements:** FR-006, FR-100, FR-110–FR-113, FR-095, LEG-1, LEG-5, NFR-PRIV-4, NFR-ACC-4,
  NFR-ACC-5
- **API:** `update_profile` (settings), `list_blocks`, `set_block`, `export_my_data`,
  `delete_my_data`

## Wireframe

```text
+----------------------------------------+
| ←  Inställningar                       |
|========================================|
|  Profil                                |
|  Namn och figur                     ›  |
|  Språk                 Svenska      ›  |
|  Spelet                                |
|  Ljud                           [o ]   |
|  Musik                          [ o]   |
|  Vibration                      [o ]   |
|  Minska rörelser                [ o]   |  <- follows the system setting by default
|  Mörkt läge        [Auto|Ljust|Mörkt]  |
|  Standard för chatt [Av|Snabbfraser]   |
|  Påminnelser                           |
|  Dagens utmaning                [o ]   |
|  Tid                   18:00        ›  |
|  Integritet                            |
|  Anonym statistik               [ o]   |  <- consent, changeable any time
|  Blockerade spelare (2)             ›  |
|  Exportera mina data                ›  |
|  Radera mina data                   ›  |  <- danger text; 2 taps from Settings
|  Om appen                           ›  |  <- version, policy, terms, licences, contact
+----------------------------------------+
```

Delete confirmation (tap 2):

```text
+----------------------------------------+
|  Radera all din data?                  |
|  Profil, statistik, sparade listor     |
|  och rapporter du skickat tas bort.    |
|  Köp finns kvar i butiken och kan      |
|  återställas.                          |
|  +----------------------------------+  |
|  |            RADERA ALLT           |  |  <- Button danger
|  +----------------------------------+  |
|  +----------------------------------+  |
|  |              AVBRYT              |  |  <- tertiary
|  +----------------------------------+  |
+----------------------------------------+
```

Om appen:

```text
+----------------------------------------+
| ←  Om appen                            |
|========================================|
|  Kubi 1.0.0 (42)               |
|  Integritetspolicy                  ↗  |
|  Villkor                            ↗  |
|  Licenser                           ›  |  <- generated from docs/LICENSES.md
|  Kontakt: info@nytta-ai.se      |  <- mailto, FR-095
|  Så spelar du                       ›  |  <- reopens intro cards
+----------------------------------------+
```

**Built order (BJ-250, BJ-484):** "Så spelar du" first (rules, points, ways to play and the game's
words, also from Om appen and the in-game rules) → Profil (Namn och figur, Språk) → **Din data** (Exportera, Radera) →
Spelet → Påminnelser → Integritet (Anonym statistik, Blockerade spelare, Om appen). Export and
delete moved up so they are visible without scrolling on a 5" phone (BJ-250 AC2). Keys that
would be both a leaf and a group (`settings.theme` + `settings.theme.auto`) use camelCase
siblings in code (`settings.themeAuto`, `settings.sectionGame`, …).

## Copy (sv)

| Key                          | sv                                                                                                                 | en                                                                                                              |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| `settings.title`             | Inställningar                                                                                                      | Settings                                                                                                        |
| `settings.section.profile`   | Profil                                                                                                             | Profile                                                                                                         |
| `settings.profile`           | Namn och figur                                                                                                     | Name and avatar                                                                                                 |
| `settings.language`          | Språk                                                                                                              | Language                                                                                                        |
| `settings.language.sv`       | Svenska                                                                                                            | Svenska                                                                                                         |
| `settings.language.en`       | English                                                                                                            | English                                                                                                         |
| `settings.section.game`      | Spelet                                                                                                             | Game                                                                                                            |
| `settings.sound`             | Ljud                                                                                                               | Sound                                                                                                           |
| `settings.music`             | Musik                                                                                                              | Music                                                                                                           |
| `settings.haptics`           | Vibration                                                                                                          | Vibration                                                                                                       |
| `settings.reduceMotion`      | Minska rörelser                                                                                                    | Reduce motion                                                                                                   |
| `settings.theme`             | Mörkt läge                                                                                                         | Dark mode                                                                                                       |
| `settings.theme.auto`        | Auto                                                                                                               | Auto                                                                                                            |
| `settings.theme.light`       | Ljust                                                                                                              | Light                                                                                                           |
| `settings.theme.dark`        | Mörkt                                                                                                              | Dark                                                                                                            |
| `settings.chatDefault`       | Standard för chatt                                                                                                 | Default chat                                                                                                    |
| `settings.section.reminders` | Påminnelser                                                                                                        | Reminders                                                                                                       |
| `settings.dailyReminder`     | Dagens utmaning                                                                                                    | Daily challenge                                                                                                 |
| `settings.reminderTime`      | Tid                                                                                                                | Time                                                                                                            |
| `settings.notificationsOff`  | Notiser är avstängda för appen i telefonens inställningar.                                                         | Notifications are off for the app in your phone's settings.                                                     |
| `settings.section.privacy`   | Integritet                                                                                                         | Privacy                                                                                                         |
| `settings.analytics`         | Anonym statistik                                                                                                   | Anonymous statistics                                                                                            |
| `settings.analyticsHelp`     | Hjälper oss förbättra appen. Inga svar eller smeknamn skickas.                                                     | Helps us improve the app. No answers or nicknames are sent.                                                     |
| `settings.blocked`           | Blockerade spelare ({count})                                                                                       | Blocked players ({count})                                                                                       |
| `settings.blocked.empty`     | Du har inte blockerat någon.                                                                                       | You haven't blocked anyone.                                                                                     |
| `settings.blocked.unblock`   | Ta bort blockering                                                                                                 | Unblock                                                                                                         |
| `settings.blocked.unmute`    | Sluta tysta                                                                                                        | Unmute                                                                                                          |
| `settings.export`            | Exportera mina data                                                                                                | Export my data                                                                                                  |
| `settings.exportReady`       | Din data är klar att dela.                                                                                         | Your data is ready to share.                                                                                    |
| `settings.delete`            | Radera mina data                                                                                                   | Delete my data                                                                                                  |
| `settings.delete.title`      | Radera all din data?                                                                                               | Delete all your data?                                                                                           |
| `settings.delete.body`       | Profil, statistik, sparade listor och rapporter du skickat tas bort. Köp finns kvar i butiken och kan återställas. | Profile, stats, saved sets and reports you sent are deleted. Purchases stay with the store and can be restored. |
| `settings.delete.confirm`    | Radera allt                                                                                                        | Delete everything                                                                                               |
| `settings.delete.done`       | Din data är raderad.                                                                                               | Your data has been deleted.                                                                                     |
| `settings.about`             | Om appen                                                                                                           | About                                                                                                           |
| `about.version`              | Kubi {version} ({build})                                                                                           | Kubi {version} ({build})                                                                                        |
| `about.privacy`              | Integritetspolicy                                                                                                  | Privacy policy                                                                                                  |
| `about.terms`                | Villkor                                                                                                            | Terms                                                                                                           |
| `about.licenses`             | Licenser                                                                                                           | Licences                                                                                                        |
| `about.contact`              | Kontakt: {email}                                                                                                   | Contact: {email}                                                                                                |
| `about.howToPlay`            | Så spelar du                                                                                                       | How to play                                                                                                     |
| `settings.under13`           | Fri chatt är avstängd för din profil.                                                                              | Free chat is off for your profile.                                                                              |

## States

- **Under-13 profile:** the chat default offers only Av / Snabbfraser and `settings.under13` shows.
- **Notifications denied at OS level:** reminder toggle off with `settings.notificationsOff` and an
  "Öppna inställningar" link.
- **Export:** loading row → share sheet with a JSON file; failure → snackbar.
- **Delete:** tap 1 = row, tap 2 = "Radera allt" (FR-111 ≤ 2 taps). Loading → the app resets to
  onboarding (01) with `settings.delete.done`. Offline → `error.network`, nothing deleted.
- **Consent changes** take effect immediately (ADR-0008).
- **Licences:** a scrollable list grouped by type (fonts, dictionaries, sounds, avatars).

## Accessibility

- Toggle rows are `switch` with the row label; segmented options are radios.
- "Radera mina data" has hint "Öppnar en bekräftelse".
- Links that leave the app say so: "Integritetspolicy, öppnas i webbläsaren".

## Tokens and components

`TopBar`, section headers (`fontSize.label`, `color.textMuted`, uppercase style), `Toggle row`,
`SegmentedControl`, rows 56 dp, `Dialog` with `Button danger` + `Button tertiary`, `Snackbar`.
