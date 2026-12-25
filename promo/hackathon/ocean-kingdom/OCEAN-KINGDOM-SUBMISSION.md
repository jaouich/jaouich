# Pi Next Hackathon — Submission: Ocean Kingdom

**Deadline:** Tuesday, January 5, 2027, 11:59 PM PT. **Where:** developers.minepi.com → Hackathon tab.
Check the official rules (minepi.com/pi-next) that one team may submit several apps.

## 1. Basics
| Field | Value |
|---|---|
| App name | **Ocean Kingdom** |
| Network | Mainnet (Pi Developers app id `6b123aac9a88aead7e54f524`) |
| Play (PiNet) | https://oceankingdomzx3175.pinet.com |
| Web URL | https://ocean-kingdom.jaouich.workers.dev |
| Category | Games |
| Languages | English, Arabic, French |
| Team | Jerry Development — Pi username **jaouich** (Morocco) |
| Privacy / Terms | https://ocean-kingdom.jaouich.workers.dev/privacy.html · /terms.html |
| Demo video | `ocean-kingdom-demo-vertical.mp4` (44 s, recorded in the game's demo mode) — upload to YouTube |

## 2. Tagline
Tap the whale, collect pearls and climb the weekly ranking, free in Pi Browser.

## 3. Short description (≤300 characters)
Ocean Kingdom is a free tap game under the sea in Pi Browser: tap the whale to collect pearls, upgrade your collector, meet sea friends and climb the weekly ranking. In English, Arabic and French. Prizes depend on rank and are never guaranteed.

## 4. Full description
Ocean Kingdom is a free mobile tap game made by the Jerry Development community for Pi Network. Players sign in with Pi Authentication and play inside Pi Browser in English, Arabic or French.

Tap the whale to earn points and pearls, spend energy wisely, claim the daily reward and upgrade the pearl collector. Sea friends bring pearls every hour. A weekly ranking lists the top players; membership cards (Coral, Lagoon, Abyss, Royal) give extra perks such as more points per tap and more energy.

The game is free to play. Paid items are optional digital in-game items. Weekly prizes depend on rank and on the weekly pool, which is a share of what players paid that week; they are never guaranteed and this is not an investment.

## 5. How Pi is used
- **Pi Authentication:** one-tap sign-in, verified server-side.
- **Pi payments (User-to-App):** membership cards (1 to 15 Pi, 30 days) and sea friends (1 to 30 Pi). The server checks every payment (user, item, exact price), approves, completes and grants once.
- **Prizes:** sent by the team by hand after the weekly close; the Ranking tab shows public proof (64-hex transaction id).

## 6. Technical overview
Cloudflare Workers + D1; server-authoritative game rules; payments verified against the Pi Platform API; weekly treasury closed by a cron job; secrets live only in Cloudflare.

## 7. Honest status
**Live:** sign-in, tapping, energy, daily reward, upgrades, ranking, membership card, three languages, privacy and terms.
**Pending (owner action in Pi Developers):** the Mainnet app wallet is not active yet, so paid purchases are closed (`PAYMENTS_LIVE=0`); the app logo and listing screenshots must be added before the listing can be submitted.
