# Alaska Frontier (Pi Network tap game)

Worker + D1, server-authoritative. Rules in `public/logic.js` (shared with the offline demo), routes in `src/worker.js`.

- Economy (from the owner's spec): tap = base × card multiplier; golden hit every 10th tap; weekly treasury = 10% of the Pi players paid that week; top 30 shares 20/12/8/5×2/3×5/1.5×10/0.5×10 %. **These shares add up to 85%, not 100%**: the other 15% is kept as a reserve and not paid (`RESERVE_PCT`). Decide with the owner what to do with it.
- Deliberately NOT built: crystals -> Pi conversion (it created Pi from play). Crystals buy ice-pick levels only.
- Subscriptions last 30 days and renew by paying again (Pi has no automatic renewal). "Priority payout" = earlier in the owner's list, same amount.
- Payments: Pi.createPayment -> server checks the payment with Pi (user, item, exact price), approves, completes, grants once (claim-then-grant, retry safe). Players can't be charged a wrong price or get an item twice.
- Prizes are sent by the owner by hand: Owner tab, address + amount, 64-hex transaction id required; public proof of payouts in the Ranking tab.

## Set up
1. Create the Pi app on Mainnet in Pi Developers (frontend URL = the Worker URL), copy the **validation key** into `VALIDATION_KEY` in `wrangler.toml`.
2. `wrangler secret put PI_API_KEY` (and optionally `ADMIN_TOKEN`). Create the app wallet in Pi Developers.
3. `wrangler deploy`; test a 1 π purchase in Pi Browser.

## Tests
`node --no-warnings tests/run.mjs` (server, fake Pi API) · `node --no-warnings tests/serve.mjs &` then `node tests/ui.cjs` (phone-size browser, en/ar/fr).
