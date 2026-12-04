# Jerry Fortress (castle game for Pi Network)

Own Worker + own D1 + own Pi app (one Pi app per game). Linked to Pi Oasis only by the same Pi account; nothing is shared.

- **Build:** Keep, Gold mine, Quarry, Forge, Barracks, Market, Wall. Upgrades take time (1 builder; 2nd/3rd by Pi or card). Income is capped by hours away.
- **Defend:** 12 chapters x 20 waves + the weekly **Siege** (endless). The phone plays the battle (`public/battle.js`, fixed 100 ms steps, no randomness) and sends its action log; the server **replays** it and decides stars, rewards and score. The castle gives bonuses (start gold, castle HP, tower damage) frozen at battle start.
- **Ranking:** weekly Siege score = best run of the week on the week's map. Top 30 share the treasury (10% of the Pi paid IN THIS GAME that week; 85% shared, 15% reserve). Manual owner payouts with a 64-hex transaction id and public proof.
- **Pi purchases (server-checked, granted once):** Court cards (Squire/Knight/Baron/Royal, 30 days), 2nd/3rd builder, finish a build, starter pack, and **Royal Aid** after two real failed tries on a chapter (start gold, castle HP) or **Pass the chapter** (1 Pi: chapter cleared with 1 star, never gives ranking points or Siege score).
- Prices and balance numbers: one block in `public/logic.js` (BASE, BUILD, TIERS, SHOP, AID, shares).

## Set up
1. Create the Pi app on Mainnet (frontend URL = this Worker), put the **validation key** in `VALIDATION_KEY`; create the app wallet in Pi Developers.
2. `wrangler d1 create jerry-fortress-db` -> `database_id` in `wrangler.toml`; `wrangler secret put PI_API_KEY` (and optionally `ADMIN_TOKEN`).
3. Deploy; test a 1 Pi purchase in Pi Browser.

## Tests
`node --no-warnings tests/run.mjs` (server, fake Pi API, 83 checks) · `node --no-warnings tests/serve.mjs &` then `node tests/ui.cjs` (phone-size browser, en/ar/fr, demo mode).

## Link with Pi Oasis (one wallet)
The wallet a player saved in Pi Oasis is copied into the castle at sign-in, server to server, by the Pi-verified username. Only the wallet address is shared (Pi Oasis -> castle); prizes, ranking, purchases and cards stay separate.
Owner setup (Cloudflare dashboard, works from the phone): add the SAME random secret `LINK_KEY` (32+ characters) to the Workers `jaouich` (Pi Oasis Mainnet), `jerry-fortress` and `ocean-kingdom`. Without it the link is simply off. `OASIS_URL` is already in `wrangler.toml`.
