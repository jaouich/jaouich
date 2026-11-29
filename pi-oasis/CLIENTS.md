# Selling the game to customers (white label)

Model: one independent copy per customer. The customer registers **his own Pi app** (his App ID, API key, validation key, pinet.com address, wallet); the game's Pi payments go to his app wallet, his players and prizes are his. We sell the setup, updates and support. We never receive his players' Pi (that would make us a custodian and break Pi's rules).

## Create a customer build (about a minute)
```
node scripts/new-client.mjs --slug acme --name "Acme Oasis" --company "Acme Studio" \
  --url https://acme1234.pinet.com --validation <validation key> --admin acme_owner \
  [--crypto] [--fireside] [--photos]
```
Writes `clients/acme/` (public/, src/, wrangler.toml, CHECKLIST.md). Our names, domains and wallets are replaced or removed (tested by `tests/clientbuild.mjs`); the car photos, videos and our magazine are not included; crypto support, Fireside and car photos are off unless asked.

Then: `cd clients/acme`, create the D1 database (`npx wrangler d1 create acme-db`, paste the id in wrangler.toml), set the secrets (`PI_NETWORK_API_KEY`, `PI_WALLET_SEED`, `ADMIN_TOKEN`), `npx wrangler deploy`. The customer follows `CHECKLIST.md`.

## Not done yet (planned)
- Customer panel (buy a licence, 5-step wizard, secure form for the keys, automatic deploy) and licence/update checks.
- Customer-side branding beyond name, company, address, features (colours, logo, mascot name "Jerry" in game names).
- Licence terms and price list (owner to decide price, billing, support).

## Rules for the customer
His own Pi app and Pi account; no income promises; he answers for his players and prizes; the outgoing wallet must be approved by Pi before weekly Pi prizes can be sent.
