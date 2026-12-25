# Pi Next Hackathon — Submission: Frost Empire

**Deadline:** Tuesday, January 5, 2027, 11:59 PM PT. **Where:** developers.minepi.com → Hackathon tab.
Check the official rules (minepi.com/pi-next) that one team may submit more than one app.

## 1. Basics
| Field | Value |
|---|---|
| App name | **Frost empire** |
| Network | Mainnet (Pi Developers app id `6b283cd597cf3a9ce73105e8`) |
| Play (PiNet) | https://frostempire6257.pinet.com |
| Web URL | https://frost-empire.jaouich.workers.dev |
| Category | Games |
| Languages | English, Arabic, French |
| Team | Jerry Development — Pi username **jaouich** (Morocco) |
| Privacy policy | https://frost-empire.jaouich.workers.dev/privacy-policy |
| Terms of service | https://frost-empire.jaouich.workers.dev/terms-of-service |
| Demo video | file `frost-empire-demo-vertical.mp4` (1 min 34 s) — upload to YouTube, paste the link |

## 2. Tagline
Build your frost city, train troops and battle other players, free in Pi Browser.

## 3. Short description (≤300 characters)
Frost Empire is a free city-building and battle game in Pi Browser: build mines and defenses, train troops, scout rival kingdoms and fight for stars, loot and trophies. In English, Arabic and French. Optional digital in-game packs start at 0.1 Pi.

## 4. Full description
Frost Empire is a free mobile strategy game made by the Jerry Development community for Pi Network. Players sign in with one tap through Pi Authentication and play right inside Pi Browser in English, Arabic or French.

Players build a frost city (mines, farms, barracks, towers), train several kinds of troops, explore a world map of rival kingdoms and attack other players' bases. In battle you deploy troops, use hero skills and formations, and earn up to three stars, loot and trophies. Rankings, battle reports, a day and night cycle and daily rewards keep the world alive.

The game is free to play. Optional digital packs (a starter pack from 0.1 Pi, gem packs, a monthly card and premium perks) are in-game items only. We make no income, investment or prize promises.

## 5. How Pi is used
- **Pi Authentication:** one-tap sign-in; the server asks the Pi Platform API who the access token belongs to (`/v2/me`) and trusts nothing the browser says.
- **Pi payments (User-to-App):** six small packs, 0.1 to 3 Pi. Every payment is checked on our server (item, price, user) before it is approved and completed, and the game applies it exactly once through a claim step.
- **PiNet:** https://frostempire6257.pinet.com

## 6. Technical overview
Cloudflare Workers + D1; the server is authoritative for the shared world (cities, trophies, battle reports) and for payments; trophies change only through server-recorded battles; one attack per target per minute; secrets stay in Cloudflare.

## 7. Honest status
**Live:** sign-in, city building, army, world map, battles, ranking, reports, three languages, privacy and terms pages.
**Pending (owner action in Pi Developers):** activating the Mainnet app wallet so that purchases can complete; the app does not use App-to-User payments.
