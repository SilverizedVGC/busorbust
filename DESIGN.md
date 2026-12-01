# Design system

<!-- impeccable:design-schema 1 -->

## World

Price Is Right studio energy, branded **Bus or Bust**: saturated stage blue, gold trim, hot red accents, giant tabular numerals. The cancellation number is the show.

## Color

| Token | Role |
|---|---|
| `--stage` / `--stage-deep` | Stage ground |
| `--gold` / `--gold-deep` | Brand, clocks, CTA |
| `--hot` | Hidden / urgency |
| `--cream` | Primary type on stage |
| `--spot` | Hover highlight |

Dark ambient studio lighting; color is committed, not accent-on-neutral.

## Type

- Display: Bungee (wordmark / section titles)
- Body: Barlow
- Numerals: Barlow Condensed, tabular

## Surfaces

- One gold-framed stage for the live board
- Clock cells as inset stage pockets (not marketing cards)
- Organize section below the stage: rider question, one sentence, one gold “Share your story” mock CTA
- Discord play link stays secondary text under the guess form
- Results list as ranked rows

## Motion

Single authored moment: number slam on load; curtain fade when count is hidden.

## Frontend

Astro static site in `web/`, data from Worker `/api/live`, `/api/days`, `/api/day`.
