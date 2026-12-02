# 04 · Category picker (library, custom, saved sets)

- **Route:** `/room/create/categories` (modal stack over 03)
- **Requirements:** FR-060, FR-061, FR-062, FR-063 (v1.1), FR-064, §6.2
- **API:** library from `packages/content`; `list_category_sets`, `save_category_set`,
  `delete_category_set`

## Wireframe

```text
+----------------------------------------+
| ←  Kategorier                  8/15    |  <- TopBar; counter selected/max
|========================================|
|  [Bibliotek | Egna | Sparade]          |  <- SegmentedControl (tabs)
|  +----------------------------------+  |
|  | 🔍 Sök kategori                  |  |  <- TextField search
|  +----------------------------------+  |
|  Valda (dra för att ändra ordning)     |
|  (Stad ✕)(Land ✕)(Djur ✕)(Växt ✕)…     |  <- Chips, removable, drag to reorder
|----------------------------------------|
|  Klassiker                             |  <- theme header
|  [✓] Stad          [✓] Land            |  <- 2-column checkbox rows 48dp
|  [✓] Flod/sjö      [ ] Sak             |
|  Sverige                               |
|  [ ] Landskap      [ ] Svensk maträtt  |
|  Melodifestivalen            🔒 Paket  |  <- locked pack theme (v1.1)
|  …                                     |
|                                        |
|  +---------------+ +----------------+  |
|  |    SLUMPA     | |  KLAR (8)      |  |  <- secondary + primary, bottom zone
|  +---------------+ +----------------+  |
+----------------------------------------+
```

"Egna" tab:

```text
+----------------------------------------+
|  Egen kategori                         |
|  +----------------------------+ +---+  |
|  | Saker man säger till en…   | | + |  |  <- TextField 2–30 + add button
|  +----------------------------+ +---+  |
|  2 av 3 egna kategorier                |  <- free hosts; hidden for Pro
|  Med Pro: obegränsat. Läs mer ›        |  <- upsell note, only at the limit
+----------------------------------------+
```

"Sparade" tab (Pro):

```text
+----------------------------------------+
|  Familjens favoriter   8 kat.  Använd ›|  <- rows 56dp, swipe/⋮ → Byt namn, Ta bort
|  Fredagsmys            10 kat. Använd ›|
|  +----------------------------------+  |
|  |     SPARA NUVARANDE SOM LISTA    |  |
|  +----------------------------------+  |
+----------------------------------------+
```

## Copy (sv)

| Key                            | sv                                        | en                                  |
| ------------------------------ | ----------------------------------------- | ----------------------------------- |
| `categories.title`             | Kategorier                                | Categories                          |
| `categories.count`             | {count}/15                                | {count}/15                          |
| `categories.tab.library`       | Bibliotek                                 | Library                             |
| `categories.tab.custom`        | Egna                                      | Custom                              |
| `categories.tab.saved`         | Sparade                                   | Saved                               |
| `categories.search`            | Sök kategori                              | Search categories                   |
| `categories.selected`          | Valda (dra för att ändra ordning)         | Selected (drag to reorder)          |
| `categories.random`            | Slumpa                                    | Shuffle                             |
| `categories.done`              | Klar ({count})                            | Done ({count})                      |
| `categories.min`               | Välj minst 3 kategorier.                  | Pick at least 3 categories.         |
| `categories.max`               | Max 15 kategorier.                        | Max 15 categories.                  |
| `categories.duplicate`         | Den kategorin finns redan.                | That category is already there.     |
| `categories.custom.label`      | Egen kategori                             | Custom category                     |
| `categories.custom.add`        | Lägg till                                 | Add                                 |
| `categories.custom.count`      | {count} av 3 egna kategorier              | {count} of 3 custom categories      |
| `upsell.customCategories`      | Med Pro: obegränsat.                      | With Pro: unlimited.                |
| `categories.pack.locked`       | Paket                                     | Pack                                |
| `categories.saved.use`         | Använd                                    | Use                                 |
| `categories.saved.saveCurrent` | Spara nuvarande som lista                 | Save current as a set               |
| `categories.saved.name`        | Namn på listan                            | Set name                            |
| `categories.saved.rename`      | Byt namn                                  | Rename                              |
| `categories.saved.delete`      | Ta bort                                   | Delete                              |
| `categories.saved.empty`       | Inga sparade listor än. Spara din första! | No saved sets yet. Save your first! |
| `upsell.savedSets`             | Spara egna listor med Pro.                | Save your own sets with Pro.        |

## States

- **Search no hits:** "Ingen kategori matchar ”{query}”. Lägg till som egen?" (`categories.noHits`)
  with a button that moves the text to the Egna tab.
- **Limits:** at 15 selected, unchecked rows are disabled with `categories.max`; < 3 disables Klar
  with `categories.min` beside it.
- **Custom limit (free):** at 3 the field is disabled and `upsell.customCategories` shows.
- **Saved tab, free user:** an empty state with `upsell.savedSets` and "Läs mer" → 15. Refunded Pro
  (OQ-18): sets are listed but "Använd" is disabled, delete still works.
- **Saved empty (Pro):** ornament leaf + `categories.saved.empty`.
- **Locked pack (v1.1):** tapping shows a sheet with the pack's name and "Visa i butiken" → 15.
  Seasonal sets are unlocked during their window (FR-064) with a "Säsong" badge.
- **Slumpa:** replaces non-custom selections with a random 8 from Klassiker + Sverige; custom ones
  stay. Reduced motion: no shuffle animation.

## Accessibility

- Library rows are checkboxes (`accessibilityRole="checkbox"`), label = category name.
- Selected chips: label "{name}, vald. Dubbeltryck för att ta bort"; reordering also offered via
  accessibility actions "Flytta upp" / "Flytta ner".
- The counter in the TopBar is a polite live region.

## Tokens and components

`TopBar`, `SegmentedControl`, `TextField`, `Chip`, checkbox rows (48 dp, `border.thick` box,
✓ in `color.onSecondary` on `color.secondary`), `Badge`, `Button secondary` + `Button primary`
side by side, `Sheet`.
