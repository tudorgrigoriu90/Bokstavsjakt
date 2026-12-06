# 16 · Profile and stats

- **Route:** `/profile`
- **Requirements:** FR-002, FR-110, FR-121 (Pro badge opt-out), FR-130, FR-131 (v1.1)
- **API:** `get_my_stats`, `update_profile`

## Wireframe

```text
+----------------------------------------+
| ←  Profil                              |
|========================================|
|              (Avatar 96)               |
|               Kim   Pro                |  <- h2 + badge
|           Ändra namn och figur ›       |
|  +----------------+ +---------------+  |
|  |  42            | |  9            |  |  <- stat tiles (Card)
|  |  matcher       | |  vinster      |  |
|  +----------------+ +---------------+  |
|  +----------------+ +---------------+  |
|  |  38 p          | |  95 p         |  |
|  |  snitt/omgång  | |  bästa omgång |  |
|  +----------------+ +---------------+  |
|  +----------------+ +---------------+  |
|  |  S             | |  🔥 4         |  |
|  |  vanligaste    | |  dagars svit  |  |
|  |  bokstav       | |               |  |
|  +----------------+ +---------------+  |
|  Utökad statistik (Pro)           ›    |  <- Pro: per-category rates (v1.1)
|  Visa Pro-märke                 [o ]   |  <- Pro only
+----------------------------------------+
```

## Copy (sv)

| Key                    | sv                                          | en                                           |
| ---------------------- | ------------------------------------------- | -------------------------------------------- |
| `profile.title`        | Profil                                      | Profile                                      |
| `profile.edit`         | Ändra namn och figur                        | Edit name and avatar                         |
| `profile.stat.games`   | matcher                                     | games                                        |
| `profile.stat.wins`    | vinster                                     | wins                                         |
| `profile.stat.avg`     | snitt/omgång                                | avg/round                                    |
| `profile.stat.best`    | bästa omgång                                | best round                                   |
| `profile.stat.letter`  | vanligaste bokstav                          | most common letter                           |
| `profile.stat.streak`  | dagars svit                                 | day streak                                   |
| `profile.extended`     | Utökad statistik                            | Extended statistics                          |
| `upsell.extendedStats` | Med Pro får du statistik per kategori.      | With Pro you get stats per category.         |
| `profile.showBadge`    | Visa Pro-märke                              | Show Pro badge                               |
| `profile.empty`        | Spela din första match så fyller vi på här! | Play your first game and we'll fill this in! |

## States

- **Loading:** tile skeletons. **No games yet:** tiles hidden, ornament + `profile.empty`.
- **Free user:** "Utökad statistik" row has `upsell.extendedStats` under it (allowed surface,
  `canShowUpsell({ screen: 'profile' })`; `upsell.web` in the browser).
- **Utökad statistik (`/profile/stats`, BJ-272):** `get_extended_stats` → three sections
  (`extendedStats.categories`, `.rarest`, `.headToHead`), each with `extendedStats.sectionEmpty`
  when empty and `extendedStats.empty` when all are. `pro_required` → a calm teaser
  (`extendedStats.proOnly`, `extendedStats.teaser`, "Läs mer" → 15 with `from=profile`; "Ladda
  ner appen" in the browser). Other errors: message + "Försök igen"; offline: fetches on reconnect.
- **Edit:** opens the 01 step B layout as a modal (nickname + avatar), saving via `update_profile`.
- **Offline:** last cached stats with caption "Senast uppdaterad {time}" (`profile.cached`).

## Accessibility

- Each tile reads value + label ("42 matcher"). The avatar has the nickname as label.

## Tokens and components

`TopBar`, `Avatar 96`, `Badge pro`, `Card` tiles (`font.heading` 800 `fontSize.h1` values),
`Toggle row`.
