# 07 · Letter reveal

- **Route:** `/room/[id]` while `state = LETTER_REVEAL`
- **Requirements:** FR-030, §6.1 (reveal ≤ 2 s, skippable), NFR-ACC-4, FR-124 (no upsell)

## Wireframe

```text
+----------------------------------------+
|  Omgång 2 av 5                         |  <- compact TopBar, no back arrow
|========================================|
|                                        |
|                                        |
|          ╭──────────────────╮          |
|          │  +------------+  │          |
|          │  |            |  │          |  <- LetterTile xl (160dp) with wheat ring
|          │  |     Ö      |  │          |
|          │  |            |  │          |
|          │  +------------+  │          |
|          ╰──────────────────╯          |
|                                        |
|           Bokstaven är Ö!              |  <- h1
|     Stad · Land · Djur · Växt · …      |  <- categories preview, caption
|                                        |
|                                        |
|           Tryck för att börja          |  <- caption; whole screen is the skip target
+----------------------------------------+
```

## Copy (sv)

| Key                | sv                         | en                        |
| ------------------ | -------------------------- | ------------------------- |
| `reveal.round`     | Omgång {number} av {total} | Round {number} of {total} |
| `reveal.letterIs`  | Bokstaven är {letter}!     | The letter is {letter}!   |
| `reveal.tapToSkip` | Tryck för att börja        | Tap to start              |

## States

- **Animation (≤ 2 s total, `motion.reveal` 1.6 s):** the tile flips through 4–6 random letters
  from the room's pool and lands on the drawn letter with a small bounce; the wheat ring draws
  around it. Sound (if on): a short original "tick-tick-pling".
- **Skip:** tapping anywhere jumps to the final frame; answering starts at the server's
  `startedAt` regardless — the animation never delays the server clock.
- **Reduced motion:** no flip; the final tile fades in over 300 ms.
- **Late joiner:** sees this screen as their first game screen, with "Välkommen in!" above the
  round line (`reveal.welcomeLate`, en "Welcome in!").
- **Reconnect during reveal:** if `startedAt` has passed, go straight to 08.
- **No upsell, no chat, no ornaments** on this screen.

## Accessibility

- On enter, announce once (assertive): "Omgång 2 av 5. Bokstaven är Ö." — the random letters of
  the animation are not announced.
- The full-screen skip target has label "Börja skriva".

## Tokens and components

`color.background`, compact `TopBar`, `LetterTile xl`, `fontSize.h1`, `motion.reveal`.
