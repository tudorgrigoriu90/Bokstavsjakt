# Store changelog template ("Nyheter", sv-SE)

Google Play shows at most **500 characters** per language in "What's new". Write Swedish first
(English second, for the `en-US` listing if used). Follow the tone in
`docs/design/copy-sv.md`: du-form, short, warm, concrete. No competitor names, no price
pressure, no "bara idag".

## Template

```text
Nytt i version {X.Y.Z}:
• {Den viktigaste nyheten, i en mening.}
• {Nyhet eller förbättring två.}
• {Nyhet eller förbättring tre.}

Fixat:
• {Felrättning som spelare märker, t.ex. "Svaren sparas nu även om appen startas om."}

Tack för alla tips! Hör av dig på support@bokstavsjakt.se.
```

Rules:

- 3–5 bullets in total; the most player-visible change first.
- Name features as they are named in the app ("Dagens utmaning", "Öva själv", "Snabbfraser").
- Never list internal work (refactoring, CI, dependencies).
- Pro or packs may be mentioned as features, never as a hard sell.
- A patch with only fixes uses just the "Fixat" block: "Smärre förbättringar och felrättningar."
  only when nothing is player-visible.

## Example — first release (1.0.0)

```text
Välkommen till Bokstavsjakt – det svenska Stad, land, flod-spelet!
• Spela med upp till 10 vänner – eller 50 med Pro.
• Å, Ä och Ö är riktiga bokstäver. Örebro räknas på Ö!
• Dagens utmaning: samma bokstav för hela Sverige varje dag.
• Gör egna kategorier och granska varandras svar.
• Inga annonser. Aldrig.

Hör av dig på support@bokstavsjakt.se.
```

## Example — patch (1.0.1)

```text
Fixat:
• Svaren skickas nu även om nätet försvinner precis när någon trycker STOPP.
• Tydligare text när rummet är fullt.

Tack för alla tips! Hör av dig på support@bokstavsjakt.se.
```
