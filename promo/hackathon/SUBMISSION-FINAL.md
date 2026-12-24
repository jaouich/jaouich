# Pi Next Hackathon — Submission: Pi Oasis

**Official page:** https://minepi.com/pi-next/
**Deadline:** Tuesday, January 5, 2027, 11:59 PM PT (Wednesday, January 6, 2027, 07:59 UTC)
**Where to submit:** developers.minepi.com → **Hackathon** tab (register first; one member submits; every team member registers).

---

## 1. Basics
| Field | Value |
|---|---|
| App name | **Oasis Farm Game** (in-game name: Pi Oasis) |
| Network | Mainnet (Pi Developers app id `6af63e5f36e5a6f84c9cb614`) |
| Play (PiNet) | https://jerryoasis9559.pinet.com |
| Web URL | https://jaouich.jaouich.workers.dev |
| Category | Games |
| Languages | English, Arabic, French |
| Team | Jerry Development — Pi username **jaouich** (Morocco) |
| Privacy policy | https://jaouich.jaouich.workers.dev/privacy.html |
| Terms of service | https://jaouich.jaouich.workers.dev/terms.html |
| Demo video (≤3 min, public/unlisted YouTube) | *(paste YouTube link)* — file: `pi-oasis-hackathon-demo-720.mp4` (2 min 04 s) |
| Logo | Our own oasis/palm logo (no Pi logo inside) |

## 2. Tagline
A free farming, racing and battle game for Pioneers, in English, Arabic and French, with fair weekly rankings.

## 3. Short description (≤300 characters)
Pi Oasis is a free game in Pi Browser: farm, raise camels, build an oasis city, race in the Camel Derby and battle with Jerry Kombat. Weekly rankings are fair: bought items never count. Optional Pi purchases start at 0.1 Pi. Prizes depend on rank and are never guaranteed.

## 4. Full description
Pi Oasis is a free mobile game made by the Jerry Development community for Pi Network. Players sign in with one tap through Pi Authentication and play right inside Pi Browser, in English, Arabic or French.

In the oasis, players plant crops, harvest dates (the in-game currency, with no monetary value), raise camels, store dates in a granary for a bonus, and build their own city with houses, workshops and gardens. Daily events, daily missions and a task center with daily, weekly and special tasks bring players back every day.

Three games in one app:
- **Oasis:** farm, camels and city building.
- **Jerry Kombat:** tap battles, upgrade cards, community bosses, leagues, tribes and limited collectible cards.
- **Camel Derby:** train racing camels (speed, stamina, start), choose a tactic and race real players; free races every day and weekly cups.

Every week the top players of the ranking share a prize pool that comes from part of what the app receives from players' Pi purchases. Only playing counts in the ranking: bought items and membership bonuses never do, so everyone competes on equal terms. Playing and ranking are free; to be paid the weekly Pi prizes a player needs an active **Prize Pass** (1 Pi for 30 days), which never changes score or rank. Prizes depend on rank and the pool size and are never guaranteed.

**Made to be easy to start and easy to share:**
- A "Quick start" card guides a new player through three steps in the first minute (daily gift, first farm action, first invite), with sound and animation feedback.
- Players can share a picture of their weekly rank with their invite link (WhatsApp, Facebook, Telegram, X or the phone's share sheet). Invites reward both friends with in-game dates.
- Live counters at the top show how many players exist, online and offline.
- A one-time **Starter pack** (0.1 Pi: 3,000 dates and 2 wheel spins) lets a new player support the project with the smallest possible payment. Bought items never change score or rank.
- Shop and ranking screens have light sounds and animations that respect the sound switch and the "reduce motion" setting.

## 5. Who it is for
Pioneers of every level who want a fun, fair game in their own language, where Pi has a simple everyday use, from a 0.1 Pi pack to optional memberships.

## 6. The problem it addresses
Many Pioneers hold Pi but have few simple, enjoyable places to use it, and many new apps exist only in English. Pi Oasis gives Pi an everyday use inside a game, rewards active players every week, and is fully translated into Arabic and French for the large Pi communities of North Africa, the Middle East and Europe. Many games are pay-to-win and make unclear promises; Pi Oasis keeps the ranking server-authoritative and unbuyable, and avoids income or investment claims.

## 7. How Pi is part of the experience
- **Pi Authentication:** one-tap sign-in, no password. The server verifies every access token with the Pi Platform API (`/v2/me`).
- **Pi payments (User-to-App):** memberships, a one-time 0.1 Pi Starter pack, level-up packs, in-game items, founding supporter badges and showcase listings. Every payment is checked on our server (item, price, user) before it is approved and completed, and granted exactly once.
- **App-to-User payments (prepared):** weekly prizes, market sales and refunds are computed and queued by the server. Releasing them requires the Mainnet app wallet to be activated by Pi; we are not switching payouts on before it is ready, so no player is paid from an unprepared wallet.
- **Pi Ad Network:** rewarded ads, verified on our server with the Platform API, each ad usable once.
- **Notification Center:** weekly results, offers and a daily reminder in the player's language, with deep links.
- **PiNet:** https://jerryoasis9559.pinet.com, with invite links that open the app directly.

## 8. Technical overview
- Cloudflare Workers + D1 (SQLite); static front-end (HTML/CSS/JS); the rules file is shared between the browser demo and the server.
- **Server-authoritative game logic:** every action is validated on the server with the server clock, so the client cannot cheat.
- **Payment safety:** server-side price catalog, compare-and-set state versions, claim-once grants, idempotent approve/complete, incomplete-payment recovery.
- 30+ automated test suites cover payments, payouts, rankings, ad verification, the Derby, tasks and notifications.
- Testnet progress carries over to Mainnet on first sign-in.
- Secrets (Pi API key, admin token) live only as Cloudflare Worker secrets, never in the repository.

## 9. Honest status (what is live vs. coming)
**Live:** Pi sign-in, farm, camels, city, daily missions and tasks, Jerry Kombat, Camel Derby, rankings, memberships and packs paid with Pi, Pi rewarded ads, three languages, privacy and terms pages, companion magazine "Jerry Magazine".
**Coming (waiting on Pi):** automatic weekly prize payouts (App-to-User) once the Mainnet app wallet is active.
**JRY:** an in-game currency today; no investment offer and no promised value.

## 10. Links
- Play (PiNet): https://jerryoasis9559.pinet.com
- Web: https://jaouich.jaouich.workers.dev
- Demo video: *(YouTube link)*
- Privacy: https://jaouich.jaouich.workers.dev/privacy.html
- Terms: https://jaouich.jaouich.workers.dev/terms.html
- Code: https://github.com/jaouich/jaouich (folder `pi-oasis`)

## 11. Steps for the owner (on a computer)
1. developers.minepi.com → **Hackathon** → **Register for Pi Next** (all team members).
2. Upload `pi-oasis-hackathon-demo-720.mp4` to YouTube (Public or Unlisted): "Pi Oasis – Pi Next Hackathon demo".
3. Optional: midpoint submission (details arrive by email after registering).
4. Before **January 5, 2027**: in the Hackathon tab pick **Oasis Farm Game (Mainnet)**, paste the YouTube link, paste sections 3–9, list the team, submit.
5. Keep growing real users and inviting with https://jerryoasis9559.pinet.com/?ref=jaouich
