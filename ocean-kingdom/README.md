# Ocean Kingdom (Pi Network tap game, second game on the Alaska Frontier engine)

Worker + D1, server-authoritative. Rules in `public/logic.js` (shared with the offline demo), routes in `src/worker.js`.

- Economy (from the owner's spec): tap = base × card multiplier; golden hit every 10th tap; weekly treasury = 10% of the Pi players paid that week; top 30 shares 20/12/8/5×2/3×5/1.5×10/0.5×10 %. **These shares add up to 85%, not 100%**: the other 15% is kept as a reserve and not paid (`RESERVE_PCT`). Decide with the owner what to do with it.
- Deliberately NOT built: pearls -> Pi conversion (it created Pi from play). Pearls buy ice-coll levels only.
- Subscriptions last 30 days and renew by paying again (Pi has no automatic renewal). "Priority payout" = earlier in the owner's list, same amount.
- Payments: Pi.createPayment -> server checks the payment with Pi (user, item, exact price), approves, completes, grants once (claim-then-grant, retry safe). Players can't be charged a wrong price or get an item twice.
- Prizes are sent by the owner by hand: Owner tab, address + amount, 64-hex transaction id required; public proof of payouts in the Ranking tab.

## Set up
1. Create the Pi app on Mainnet in Pi Developers (frontend URL = the Worker URL), copy the **validation key** into `VALIDATION_KEY` in `wrangler.toml`.
2. `wrangler secret put PI_API_KEY` (and optionally `ADMIN_TOKEN`). Create the app wallet in Pi Developers.
3. `wrangler deploy`; test a 1 π purchase in Pi Browser.

## Tests
`node --no-warnings tests/run.mjs` (server, fake Pi API) · `node --no-warnings tests/serve.mjs &` then `node tests/ui.cjs` (phone-size browser, en/ar/fr).

## What differs from Alaska Frontier
- Theme: whale tap, **pearls**, **sea friends** (Clownfish 1 π, Octopus 3, Sea Turtle 7, Dolphin 15, Shark 30; pearls/hour), membership cards Coral / Lagoon / Abyss / Royal (1 / 3 / 7 / 15 π, 30 days).
- From the uploaded prototype: pearl collector level costs `50 x 1.85^level`, each level gives +1 per tap and +10 max energy; golden hit x3 every 10th tap; energy 100, +1 per 4 s.
- **My card** tab: bank-card-shaped membership card (original art, tier colour, chip, short non-secret ID, holder, valid thru, **prize balance** = Pi waiting + being sent). Tap to flip: perks and honest wording. Under it: waiting / being sent / sent, an *estimate* for the current rank (treasury now x rank share, changes until the week closes), withdraw, wallet address, history. It is a game card, not a bank card.
- Same weekly treasury (10% of Pi paid that week, top 30, 85% paid + 15% reserve), manual owner payouts with 64-hex tx id, public proof. Own Worker, own D1 (`ocean-kingdom-db`) and **its own Pi app** (own App ID, API key, validation key, wallet): one Pi app cannot serve two games.
- Not built: underwater city (still "coming soon" in the prototype). Everything tunable is in `BASE`, `TIERS`, `CREATURES`, `TREASURY_PCT`, `SHARES`, `TOP_N` in `public/logic.js`.
