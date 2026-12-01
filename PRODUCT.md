# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Astro frontend. Existing Cloudflare Worker (`busorbust`) is the backend API (Discord interactions, GTFS scan, KV/D1, crons).

## Users

Bay Area transit Discord players and invitees who want to see the live cancellation game without digging through Discord history. They arrive curious or mid-round, often checking the big number and whether bets are still open.

## Product Purpose

Bus or Bust is a Price Is Right–style daily game: guess how many VTA trips get canceled that service day. Closest without going over wins. The web presence centers the cancellation number (educate), lets the climb land (agitate), then presents a mock community action (organize).

## Positioning

Not a generic transit dashboard or Discord bot landing page. It is a game-show reveal of one number — today's canceled trips — with the same closest-without-going-over ritual as The Price Is Right, branded Bus or Bust, ending in an organize prompt.

## Operating Context

- Web guesses use Discord OAuth sign-in and share the same player identity and leaderboard as Discord guesses.
- Organize section is a rider-story collection mock (“Did VTA cancel your trip?”); no submission destination is set yet.
- Service day follows transit overnight hours; the site shows schedule milestones as relative times without calling out a time zone name.
- Phases: betting open → bets locked / count climbs → count hidden → results reveal → next round.
- Agency today: VTA (511 `SC`).

## Capabilities and Constraints

- Live count is phase-aware (hidden when the round hides it).
- Schedule timestamps: bets close, count stops, results (relative).
- Day lookup for recent results and that day's leaderboard from D1.
- Worker remains source of truth; Astro consumes public read APIs.
- Organize uses a “Share your story” mock CTA until the story collection flow is decided.

## Brand Commitments

- Name: **Bus or Bust**
- Visual/world pin: Price Is Right game-show energy, renamed Bus or Bust (user-pinned).
- Do not surface "Pacific" / timezone labeling in UI copy; times are just the game clock.
- VTA is the agency label players see.

## Evidence on Hand

- Live cancel count and phase from the Worker / KV.
- Finalized daily totals in D1 `cancellation_totals`.
- Guesses in D1 `guesses` (leaderboard after reveal).
- Discord command mentions and guild start boards already ship in-product.
- No fabricated testimonials, press, or competitor claims.

## Product Principles

1. The number is the star — hierarchy always leads with cancellations.
2. Phase honesty — never show a live count the game has hidden.
3. Educate → agitate → organize: stage shows the problem; the mock CTA invites riders to share their experience.
4. Game-show clarity over transit-ops chrome.
5. Only real D1/KV facts on results and leaderboards.
