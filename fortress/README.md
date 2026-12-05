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

## Inside Pi Oasis (current setup)
The castle is opened from the Pi Oasis hub and runs at `https://jerryoasis9559.pinet.com/fortress/` (same origin, same Pi app, same sign-in, same wallet, same approved app wallet for payments).
- Front-end: `node pi-oasis/scripts/embed-fortress.mjs` copies `fortress/public` into `pi-oasis/public/fortress/` with a version stamp. Run it after every change in `fortress/public` and commit the result (`tests/perf.mjs` checks it).
- Back-end: the `jaouich` Worker forwards `/api/fortress/*` to this Worker through the service binding `FORTRESS`, only for a signed-in Pi Oasis player, with the shared secret `LINK_KEY`, the player's Pi Oasis uid, username and wallet. Nothing else can reach it: `STANDALONE = "0"` turns the old own sign-in off.
- Payments: made by the Pi Oasis app (metadata `type: "fortress"`), so this Worker's secret `PI_API_KEY` must hold the SAME value as `PI_NETWORK_API_KEY` of the `jaouich` Worker. Prizes and the weekly pool stay the castle's own (10% of castle payments); the owner sends them from the castle's Owner tab.
- Owner steps in Cloudflare: secret `LINK_KEY` (same value) on `jaouich` and `jerry-fortress`; secret `PI_API_KEY` on `jerry-fortress` (copy of Pi Oasis's key). The separate Pi app "Jerry Fortress" is no longer used.
