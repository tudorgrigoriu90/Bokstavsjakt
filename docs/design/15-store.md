# 15 · Store (Pro, packs)

- **Route:** `/store`
- **Requirements:** FR-120–FR-124, §8, LEG-4, ADR-0003
- **API:** RevenueCat offerings (prices from the store), `get_entitlements` after purchase/restore

## Wireframe

```text
+----------------------------------------+
| ←  Butik                               |
|========================================|
|  +----------------------------------+  |
|  |  Bokstavsjakt Pro          49 kr |  |  <- Card raised; price from store
|  |  ✓ Rum med upp till 50 spelare   |  |
|  |  ✓ Obegränsat med egna kategorier|  |
|  |  ✓ Spara egna kategorilistor     |  |
|  |  ✓ Utökad statistik              |  |
|  |  ✓ Säsongslistor för alltid      |  |
|  |  ✓ Pro-märke (om du vill)        |  |
|  |  Engångsköp. Ingen prenumeration.|  |
|  |  +----------------------------+  |  |
|  |  |        KÖP PRO             |  |  |  <- primary
|  |  +----------------------------+  |  |
|  +----------------------------------+  |
|  Kategoripaket (v1.1)                  |
|  Melodifestivalen      19 kr  Köp ›    |  <- rows 56dp
|  Sport i Sverige       19 kr  Köp ›    |
|  Alla paket            79 kr  Köp ›    |
|  Inga annonser – aldrig.               |
|  Återställ köp                         |  <- link button, always visible
+----------------------------------------+
```

## Copy (sv)

| Key                      | sv                                          | en                                                   |
| ------------------------ | ------------------------------------------- | ---------------------------------------------------- |
| `store.title`            | Butik                                       | Shop                                                 |
| `store.pro.title`        | Bokstavsjakt Pro                            | Bokstavsjakt Pro                                     |
| `store.pro.rooms`        | Rum med upp till 50 spelare                 | Rooms with up to 50 players                          |
| `store.pro.custom`       | Obegränsat med egna kategorier              | Unlimited custom categories                          |
| `store.pro.sets`         | Spara egna kategorilistor                   | Save your own category sets                          |
| `store.pro.stats`        | Utökad statistik                            | Extended statistics                                  |
| `store.pro.seasonal`     | Säsongslistor för alltid                    | Seasonal sets forever                                |
| `store.pro.badge`        | Pro-märke (om du vill)                      | Pro badge (if you like)                              |
| `store.pro.oneTime`      | Engångsköp. Ingen prenumeration.            | One-time purchase. No subscription.                  |
| `store.pro.buy`          | Köp Pro                                     | Buy Pro                                              |
| `store.pro.owned`        | Du har Pro. Tack för stödet!                | You have Pro. Thanks for your support!               |
| `store.packs.title`      | Kategoripaket                               | Category packs                                       |
| `store.packs.buy`        | Köp                                         | Buy                                                  |
| `store.packs.owned`      | Ägs                                         | Owned                                                |
| `store.allPacks`         | Alla paket                                  | All packs                                            |
| `store.noAds`            | Inga annonser – aldrig.                     | No ads – ever.                                       |
| `store.restore`          | Återställ köp                               | Restore purchases                                    |
| `store.restored`         | Köpen är återställda.                       | Purchases restored.                                  |
| `store.nothingToRestore` | Vi hittade inga köp att återställa.         | We found no purchases to restore.                    |
| `store.processing`       | Köpet behandlas…                            | Processing purchase…                                 |
| `store.thanks`           | Tack! Pro är upplåst.                       | Thanks! Pro is unlocked.                             |
| `store.cancelled`        | Köpet avbröts.                              | Purchase cancelled.                                  |
| `store.failed`           | Köpet gick inte igenom. Ingen avgift drogs. | The purchase didn't go through. You weren't charged. |
| `store.unavailable`      | Butiken går inte att nå just nu.            | The shop can't be reached right now.                 |
| `store.pricesInclVat`    | Priser inklusive moms.                      | Prices include VAT.                                  |

## States

- **Loading offerings:** price slots show skeletons; buy buttons disabled until prices arrive. Never
  show hard-coded prices.
- **Store unavailable / offline:** `store.unavailable` + "Försök igen"; restore still visible.
- **Purchasing:** button loading → `store.processing` until `get_entitlements` reports Pro
  (webhook may take seconds) → `store.thanks`. Cancelled / failed → snackbar.
- **Owned:** Pro card collapses to `store.pro.owned` with a ✓; owned packs show `store.packs.owned`.
- **Packs (v1.1):** hidden in MVP if no packs are configured.
- **Not reachable during a game** (FR-124): the store is only opened from Home, Profile, settings
  and the "Läs mer" links of allowed upsell notes.

## Accessibility

- The Pro card is a group; the buy button label includes the price: "Köp Pro för 49 kronor".
- Benefits list is a list with ✓ icons hidden from TalkBack.

## Tokens and components

`TopBar`, `Card raised`, ✓ icons in `color.success`, `Button primary`, rows 56 dp, `Button link`
for restore, `Snackbar`.
