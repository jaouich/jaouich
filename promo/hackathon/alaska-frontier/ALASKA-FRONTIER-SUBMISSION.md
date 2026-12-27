# Pi Next Hackathon — Submission: Alaska Frontier

**Deadline:** Tuesday, January 5, 2027, 11:59 PM PT (Wednesday, January 6, 2027, 07:59 UTC). **Where:** developers.minepi.com → Hackathon tab.
Submitted under the name of its creator, **Rachid** (fill in his Pi username below before sending).

## 1. Basics
| Field | Value |
|---|---|
| App name | **Alaska Frontier** |
| Network | Mainnet (Pi Developers app id `6b1daa186f5e21c20fc5c850`) |
| Play (PiNet) | https://alaskafrontier6389.pinet.com |
| Web URL | https://alaska-frontier-main.jaouich.workers.dev |
| Category | Games |
| Languages | English, Arabic, French |
| Creator | **Rachid** — Pi username: `@Belkadi17904` |
| Hosted by | Jerry Development account (Pi username **jaouich**, Morocco) |
| Privacy policy | https://alaska-frontier-main.jaouich.workers.dev/privacy.html |
| Terms of service | https://alaska-frontier-main.jaouich.workers.dev/terms.html |
| Demo video | file `alaska-frontier-demo-vertical.mp4` — upload to YouTube, paste the link |

## 2. Tagline
Tap the husky, build your team and climb the weekly ranking, free in Pi Browser.

## 3. Short description (≤300 characters)
Alaska Frontier is a free tap game in Pi Browser: tap the ice, collect crystals, level up your ice pick, collect Husky cards and climb the weekly ranking. In English, Arabic and French. Optional digital cards start at 1 Pi. Prizes depend on rank and the weekly pool and are never guaranteed.

## 4. Full description
Alaska Frontier is a free mobile tap game made by Rachid and hosted by the Jerry Development community for Pi Network. Players sign in with one tap through Pi Authentication and play right inside Pi Browser, in English, Arabic or French.

Every tap earns points for the weekly ranking and crystals for upgrades. Energy refills over time, a golden hit lands on every 10th tap, and a daily reward with a streak brings players back. Crystals buy ice-pick levels (more points per tap). Husky cards make crystals every hour, even when the player is away.

Optional items are paid in Pi: four 30-day subscription cards (Bronze, Silver, Gold, Platinum, from 1 Pi) that boost points, energy and daily rewards, and Husky cards (from 1 Pi). They are digital in-game items only.

**Weekly ranking:** every week a treasury is made from 10% of the Pi that players paid that week. The top 30 players share it by rank; part is kept as a reserve and not paid. If no Pi was paid, there is no treasury and no prize. Prizes depend on rank and the treasury and are never guaranteed. Prizes are sent by hand by the owner and the transaction ids are shown publicly in the Ranking tab.

We deliberately did not build a crystal-to-Pi conversion: crystals only buy in-game upgrades.

## 5. Who it is for
Pioneers of every level who want a simple, short-session game in their own language, with a fair weekly ranking.

## 6. How Pi is used
- **Pi Authentication:** one-tap sign-in; the server asks the Pi Platform API who the access token belongs to (`/v2/me`) and trusts nothing the browser says.
- **Pi payments (User-to-App):** subscription cards (1, 3, 7, 15 Pi) and Husky cards (1 to 30 Pi). Every payment is checked on our server (user, item, exact price) before it is approved and completed, and the game applies it exactly once.
- **PiNet:** https://alaskafrontier6389.pinet.com

## 7. Technical overview
Cloudflare Workers + D1. The server is the authority for taps (energy and speed limits), crystals, ranking and payments; the shared rules are in one file used by both the server and the offline demo. Weekly treasury and shares are computed by the server; payouts are recorded with a 64-character transaction id. Secrets stay in Cloudflare. Tests: 50 server tests plus a phone-size UI test in three languages.

## 8. Honest status
**Live:** sign-in, tapping, energy, crystals, ice pick, Husky and subscription cards, daily reward, weekly ranking, proof of payouts, wallet address page, three languages, privacy and terms pages (added Dec 27, 2026).
**Pending (owner action in Pi Developers):** the Mainnet app wallet is not active yet (`outgoing_wallet_id` empty; checklist items `process_transaction`, `add_privacy_policy`, `sandbox_accessed` still open), so purchases may not complete until Pi approves it. Weekly prizes are sent by hand, not by an automatic App-to-User payment. No income, investment or prize promise is made.
