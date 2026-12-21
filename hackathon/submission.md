# Pi Oasis — Submission

**Project:** Pi Oasis (Mainnet app "Oasis Farm Game")
**Builder:** Jaouich (Pi username `jaouich`), Morocco
**Live app:** https://jaouich.jaouich.workers.dev — Pi Browser: https://jerryoasis9559.pinet.com
**Languages in the app:** English, Arabic, French
**Category:** Games

## Tagline
A free-to-play oasis city, farm and ranking game for Pi Browser, built around fair play and honest rewards.

## Short description (≤300 characters)
Pi Oasis is a free-to-play game in Pi Browser: farm, raise camels, build an oasis city, finish daily missions and climb the weekly ranking. Optional Pi memberships support the app. Prizes depend on rank and are never guaranteed. In English, Arabic and French.

## Long description
Pi Oasis is a multi-feature game for Pi Network users, built and run by one developer from Morocco. Players sign in with Pi, farm dates (an in-game currency with no monetary value), raise camels, build a 3D-style isometric oasis city, complete three daily missions and compete in several weekly rankings (farm, castle defense, arena, derby, board).

Pi is used in three honest ways:
1. **Pi sign-in** (Pi SDK authentication, verified on the server against the Pi API).
2. **Optional user-to-app payments** (memberships and in-game digital items) created with the Pi SDK and approved/completed on the server only after the server checks the item, the price and the user.
3. **Pi Ad Network** rewarded ads, verified server-side, one use per ad.

Part of what the app receives from memberships goes to a **weekly prize pool**. Prizes depend on rank and the pool size and are never guaranteed. Membership bonuses never count toward the ranking, so free players compete on equal terms.

## Problem and solution
- *Problem:* many Pi games are pay-to-win, copy each other and make unclear promises.
- *Solution:* a free game where ranking is server-authoritative and cannot be bought, memberships give comfort (slots, no ads) but not rank, and wording avoids income or investment claims.

## What is working today (honest status)
- Pi sign-in, server-side game logic with the server clock (anti-cheat), daily missions and streaks, farm, camels and breeding, oasis city, granary, castle defense, arena, derby, board, chat with report/mute, VIP club, weekly rankings.
- Pi payments (Mainnet): memberships and items run through approve/complete on our server; compare-and-set and a "claim once" pattern prevent double grants.
- Pi Ad Network rewarded ads.
- Companion project "Jerry Magazine" (articles, manga, courses) on its own Worker.
- Usage right now: about 110 registered players, about 30 active per day (read-only database figures, 2026-12-21).

## Roadmap (not yet live)
- Automatic weekly Pi prize payouts (app-to-user) need the Mainnet app wallet to be activated by Pi; payouts are queued and wait until then. We will not switch them on before the wallet is ready.

## Technical
- Cloudflare Workers + D1 (SQLite); static front-end (HTML/CSS/JS), shared rules file used by browser demo and server.
- Pi SDK v2 (`Pi.authenticate`, `Pi.createPayment`), server calls `/v2/me`, `/v2/payments/{id}/approve|complete` with the app API key held only as a Worker secret.
- Security: compare-and-set state versions, server-side price catalog, one-time grants, rate limits, error log table, no secrets in the repository.
- i18n: en / ar (RTL) / fr; Arabic default.

## Safety and honesty
Prizes depend on rank, never guaranteed. In-game items are digital items inside the game. No promise of income, profit or price. No gambling or random paid boxes with Pi. Privacy policy and terms are published in the app.

## Links
- App: https://jaouich.jaouich.workers.dev
- Privacy: https://jaouich.jaouich.workers.dev/privacy.html
- Terms: https://jaouich.jaouich.workers.dev/terms.html
- Code: https://github.com/jaouich/jaouich (folder `pi-oasis`)
