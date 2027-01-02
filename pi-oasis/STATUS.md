# Pi Oasis – project status (for the next session)

Owner: Pi username `jaouich` (Jerry Development community). Replies to the owner: Moroccan Darija, Arabic script.

## Apps and servers
| | Testnet (Staging) | Mainnet (Production) |
|---|---|---|
| Pi app | Oasis Farm Game (Testnet) | Oasis Farm Game (Mainnet), slug `oasis-farm-game-c2ss` |
| Public link | https://oasisgame6033.pinet.com | https://jerryoasis9559.pinet.com |
| Cloudflare Worker | `pi-oasis` (deploy command: `npx wrangler deploy`) | `jaouich` (deploy command: `npx wrangler deploy --env main`) |
| Worker URL | pi-oasis.jaouich.workers.dev | jaouich.jaouich.workers.dev |
| D1 database | `pi-oasis-mainnet-db` (name is historical: it holds the Testnet game) | `pi-oasis-live-db` (+ read-only `TESTNET_DB`, `TESTNET_DB_OLD` for carry-over) |
| App wallet | GCFCPBGLHIBERD22GROFLC42XR6KO7DZKTMV4PRNQTV4GKTAHN4PSNU4 (active, holds testJRY) | GAW5EO4FXQKKWQ7FJH2CX3HZTDEHMGLP7HI7NN4RVFXYMGREU5OKPAT3 (**pending Pi review**, not active yet) |

Secrets live only in Cloudflare (Variables and Secrets): `PI_NETWORK_API_KEY`, `PI_WALLET_SEED`, `ADMIN_TOKEN`. Never ask for them in chat.

Deploy: commit in `pi-oasis/` on branch `ccr-c8d511c9-pqtm95` of `jaouich/jaouich`; Cloudflare Workers Builds deploys both Workers on push.

## Waiting on Pi
- Mainnet outgoing wallet GAW5E…: pending review (check with Pi Developers `get_app`: `outgoing_wallet_id` stays null until connected). App id in `.pi-onboard.json`.
- Ecosystem listing: submitted, pending review.
- Pi Ad Network: pending (payout address 0xa8546C678c33B9d2277EB015072Ce0A31a90326f).
- Incoming Multisig wallet: postponed (signer GAB2O… is not on Mainnet).

## Mainnet payments
- Purchases are OPEN (`PAYMENTS_LIVE = "1"`). Incoming wallet = owner's personal wallet GAB5M5…2LJY (set in Pi Developers, cap 10,000 Pi).
- Payouts to players are HELD (`A2U_LIVE = "0"` in `[env.main.vars]`): weekly Pi prizes, market withdrawals and refunds queue as 'new'.
- When Pi approves the outgoing wallet GAW5E…: owner selects it and sends 2–3 Pi to it; set `A2U_LIVE = "1"` and push. The queue then goes out on the hourly run.

## Game features (all tested: `node --no-warnings tests/harness.mjs` then each `tests/*.mjs`, plus `bash tests/payments.sh`)
Farm, camels, city, granary, weekly ranking with Pi prize pool, memberships, referrals (10%), missions, daily events,
Jerry Kombat (cards, bosses, leagues, tournament, tribes, 20 collectibles, rewarded ads), JRY in-game currency (bought with Pi),
testJRY token + players' market (Testnet only), points market (25% fee, withdraw from 5 Pi), lucky wheel (prizes in-game only),
Kombat Pi upgrades (Energy Tank 1/3/7 Pi cap +30,000; Auto-collector 12/24/48 h for 1/2/4 Pi; Card Forge 10 levels +5% profit each, 0.5-5 Pi; 30-day Pass 3 Pi +20% profit +2 refills; free Rebirth +10% profit; `tests/kombatup.mjs`), Kombat weekly Pi prizes (own pool = 15% of net Kombat purchases: coin packs, JRY, boxes, cars; top 20 share 22/14/10/7/6/5/4/3.5/3/2.5% then 1% each, rest rolls over; payout ref `k<week>`; `tests/kombatpi.mjs`), Pi Oasis Pay (membership as a card: holder, game number, tier face, all balances, Pi paid/won/sent, wallet; `tests/pay.mjs`), Jerry Media Earnings (unlimited rewarded ads), Jerry Arcade (memory, date catcher, future games by player milestones),
Business showcase (paid listings reviewed by the owner), gift codes, Level-up packs (0.1 / 0.5 / 1 / 5 / 20 / 100 Pi),
Camel Derby (3rd game: train racing camels, 8 free races a day + 4 after an ad, Pi buys golden feed and breeds; no entry fee, no bets),
Desert Jam (puzzle game, hub button `jamOpen`, lazy-loaded `jam.js` + shared `jam-logic.js`: tap jeeps/quads/trucks out of a grid, they park in 5 waiting spots and load the caravan queue; stages are generated from the stage number and proven winnable at build time; the server replays the move list at `POST /api/jam/finish`; 5 lives (1 per 25 min, +1 per rewarded ad, max 3 a day), free daily helpers, Pi helper packs, all 1π each: `tools / slots / magic / lives / skip` (type `jam`, caps checked by `jamGuard` before Pi moves), first clear pays 15+stage dates, weekly board = stages cleared, no weekly prize yet; tests `tests/jam-logic.mjs`, `tests/jam.mjs`),
Desert Race (stage rally, hub button `rallyOpen`, lazy `rally.js` + shared `rally-logic.js`: stages generated from the stage number (5 checkpoints on sand/rock/dunes, 5 computer rivals stronger every stage); one `POST /api/rally/race` = server picks rivals, runs the race with `secureRandom` and decides the place (top 3 clears, 1st = 3 stars); vehicles jeep (free) / buggy 1π / quad 5π / rally truck 15π with engine/grip/endurance trained with dates (`40*1.07^v`) or golden parts (+2); tactics fast/steady/late and one Nitro checkpoint; fuel 5 (+1 per 20 min, +1 per rewarded ad ×3/day); Pi packs `nitro 1 / fuel 1 / parts 1π and 3π / vehicles 1, 5, 15π` (type `rally`, caps and "already owned" checked by `rallyGuard` before Pi moves); first clear pays a bonus, weekly board = stages cleared, no weekly prize; tests `tests/rally-logic.mjs`, `tests/rally.mjs`),
Jerry Arena (M1-M3 + spectate/streamer toggle): turn-based PvP battles, 1v1 / 2v2 teams / 4 players free-for-all, quick match with bot fill after 15 s, private rooms with code + invites, trophies, capped rewards (10 rewarded matches a day, none between linked accounts), weekly top 100; rules in public/arena-logic.js; watch links /?go=arena&watch=ID work without login. TODO: M4 OBS overlay stream.html, M5 replay clips + result card image, M6 balance and tasks. Plan: /root/.claude/plans (see commit history),
Jerry Development services page (Farm tab → 🛠️ bar, /?go=services): 4 packages "from … Pi" (public/logic.js SERVICES), request form → owner Pi notification + owner list with statuses; no payment on the page,
Royal cards (Club tab: 4 tiers 10/25/50/100 Pi × 500 numbered copies, each with a fixed signature perk shown before buying; Kombat profit, Derby races, daily gift; Grand Royal Final opens once all 2,000 copies are sold: 30 days, top 10 holders by Kombat coins earned win, 1B coins for #1; no random rewards),
Learn page /learn.html (videos in public/videos + guide in ar/en/fr + share buttons), welcome screen with language choice for links opened outside Pi Browser, share bar (WhatsApp/Facebook/Telegram/X/Messenger) under the invite link, og-image.jpg for link previews,
Free support from 1 Pi (in-app Pi payment to the incoming wallet; 100 JRY + 1,000 dates per Pi, 🤍 badge, one monthly surprise identical for all supporters that month),
Founding supporters (Club tab: 10 / 50 / 200 Pi, badge 💚💙💎, camel, JRY, honor wall; support, not investment),
Owner JRY distribution (Club tab, owner panel: active / all / weekly top N / usernames, with Pi notification), weekly JRY for the Oasis top 100 (500 … 20),
Pi Notification Center (scope in_app_notifications; weekly prizes, Kombat/Derby winners, sold offers, daily reminder 18:00 UTC; links /?go=…),
Testnet → Mainnet banner on the Testnet game, interstitial ads at breaks (Derby/Arcade, 1 in 3, ≥3 min apart),
100 weekly winners (Oasis: Pi pool 20/12/8%, 3% ×7, 1% ×20, 19% shared by 31-100, + dates; Kombat: coins to 100 places; Derby: dates to 100), Task center (owner-made daily / weekly / one-time tasks:
check-in, open a link, secret word, ads, Arcade, invites, wheel; managed inside the Task center page), Testnet → Mainnet progress carry-over (once, by username).

## Decisions already made (do not reopen)
- Pi-only payments in the app (owner committed to it in the listing). No USD/USDT, no external code shop.
- No gambling (the wheel never pays Pi), no revenue-share NFTs, no staking of players' Pi.
- testJRY stays on Testnet; a real JRY token only through Pi's official token path (Launchpad/PiRC1).

## Pi Developers MCP (new)
`https://developers.minepi.com/mcp` (guide: https://developers.minepi.com/agents.md). Tools: whoami, list_apps, get_app
(checklist incl. `create_wallet`), update_app, verify_app_url_ownership, set_app_logo, prompt_payments. Connected as a claude.ai
custom connector; use `get_app` to check the Mainnet wallet and listing status instead of asking for screenshots.
- JRY token page in the app (Farm tab → 💠 bar, /?go=jry): planned supply 10 trillion, roadmap, early-supporter note (no swap promised before Pi approves). JRY token plan: see JRY-PLAN.md (Launchpad/PiRC1 path, Mainnet Launchpad planned Q1 2027).
- 📖 Personal catalog (Farm tab bar, /?go=catalog, button in Kombat collectibles): one album with 28 slots (22 required: series 1 = 7, series 2 = 11, royal cards = 4; bonus: 2 mythics + 4 supporter badges). Cards are drawn by the app (optional PNG in public/cards/<id>.png listed in cards/manifest.json). Items count after a 3-day hold. Prizes (claimed once): 3/6/10/15 cards, each section, Master Collector (3M coins + 500 JRY + 📚 badge); permanent Kombat profit boost capped +5%. Other players' albums: /?go=catalog&u=name. Tests: tests/catalog.mjs.
- Collectibles economy (Kombat → collectibles tab): every card except the mythic ones now has 10,000 copies; mint price rises 10% per 1,000 copies made. Owners can sell a copy for Kombat coins or JRY (5% burned) or offer a 1-for-1 swap for a chosen card (no fee, notification to the other side). Selling for Pi is NOT built yet: it needs the outgoing wallet approved (A2U_LIVE) first. Tests: tests/nftmarket.mjs.
- Jerry Arena removed from the app (tile, page and scripts); its server routes, tables and tests remain dormant.
- Offline limit is 6 hours everywhere (camels, city tax, Kombat passive income).
- Web ads (outside Pi Browser only): `public/webads.js` shows a banner on learn.html after the visitor accepts, only when `WEB_AD_UNIT` in public/config.js is set to an https banner address (empty = off). Never in Pi Browser, never tied to rewards. AdSense needs the owner's own domain; switching to it later only changes this one setting plus ads.txt.
- Testnet game CLOSED (Mainnet is live): on the Testnet addresses (pi-oasis.* / oasisgame6033.*) every POST except /api/auth returns `testnetClosed`, and the app is covered by a notice with a button to the Mainnet game. The Mainnet game still reads Testnet progress directly from the database on a player's first Mainnet sign-in, so nothing is lost. To reopen: remove the two `testnetClosed` pieces (worker.js fetch + game.js #tnClosed).
- 🎁 My box (Farm hub tile, /?go=box): JRY balance + total bought + ledger, and gifts between members of coins, dates, JRY or a collectible (`POST /api/gift`, `GET /api/box`). Rules: fee 5% coins/dates, 2% JRY (burned), collectibles free; min amounts, daily limits per asset, 10 gifts/day, coins ≤ 20% of balance per gift, senders need a 24h-old account; gift coins are tagged `gift` and never count toward the airdrop or ranking; every gift is in `transfers`. Tests: tests/gift.mjs. Next (not built yet): chat (public room + private), see plan.
- 💬 Chat (Farm hub tile, /?go=chat, /?go=chat&with=name): one public room + private chats; text only, 400 chars, no links, 2 s between messages (30/min), accounts need 1 hour, block/report (3 reporters hide a message), owner can delete and mute 24 h from the message sheet; public messages kept 7 days, private 30 (hourly cleanup); polling 2.5 s; push notification for private messages. Tests: tests/chat.mjs.
- 🤖 Robot Invasion (Farm hub, /?go=robots): a robot wave every 6 h attacks each oasis, worked out when the player opens the screen (last 4 missed). Build guards/shooters/towers with dates (sell back 50%), raid 6 robot camps (1/h). Only dates move: loss ≤5% and never below 200, first 3 waves free, 12 h shield after a loss, daily robot-loot cap 20,000; never Pi/items/weekly ranking. Separate Robot War ranking (`robot_rank`, `/api/robots/top`). Rules in `public/robots-logic.js`, route `robotsRun` in worker.js, tests/robots.mjs. Not built yet: work/trade, Jerry Guide helper, paid auto-assistant (needs owner's OK on the limits).
- 🦊 Jerry the helper (hub button, `public/guide.js`): today's plan from the player's own state, 6 fixed FAQ answers (en/ar/fr, no AI calls). Jerry Assistant: 5 Pi / 30 days (stacks to 90), payment type `assist`, `s.as` = expiry, `s.ast` = settings. Hourly `assistCron` + `POST /api/assist/run`: takes back READY granary deposits (weekly score and XP restored, so no ranking points) and rebuilds robot defenders to the player's targets. Never taps the palm. Tests: tests/assist.mjs.
- Robot Invasion extras: daily list + chest (`GET /api/dplan`, `POST /api/dplan/claim`, 3,000 plain dates, tasks read from saved state, in the Jerry helper screen); oasis map (`/api/robots/map`, pins from `robot_rank`, no ids sent); alliances = Kombat tribes (+1% defence per active ally, max +10%, `/api/robots/alliances`); buildings Wall/Hospital/Workshop with a one-at-a-time upgrade queue paid in dates (`rb.b`, `rb.q`, action `upgrade`). Tests: tests/robots.mjs (43), tests/dplan.mjs.
- 🏰 Jerry Castle (replaces Arena on the Farm hub, /?go=castle): tower defense with 3 maps (Oasis, Canyon, Desert Gate; enemy strength 100/140/170%), 20 waves, 4 towers × 3 levels, castle 20 HP. The phone plays with `public/castle-logic.js` and sends its action log; the server (`POST /api/castle/finish`) replays it deterministically, so rewards can't be faked. First clear: 20k/40k/80k coins (+25% per extra star) + 300/600/1200 dates; more stars pay the difference; replays pay 3k/6k/10k, max 3 per day; castle coins never count toward the airdrop. Replay costs ~5 ms of CPU. Tests: tests/castle.mjs. Not built yet: maps 4-5, saving a game in progress, Tasks-screen entry.
- D1 free-tier read limit (Nov 21): the whole account hit "daily row read limit" and every request failed. Fixes: the schema now runs only when its stored version (`schema_meta`) differs (one read per Worker start instead of ~110 statements); chat polls 5 s open / 20 s list / 3 min badge and never in a hidden tab; `chat_members` index for room lists; indexes on nft_credits, nft_moves, users (NOCASE), ads, chat_msgs; the closed Testnet Worker answers `testnetClosed` before touching D1 and skips its cron (`TESTNET_CLOSED` in wrangler.toml); D1 limit errors now answer `busy` ("the game is resting"). Reset: midnight UTC, or Workers Paid. Debug: `EXPLAIN=1 node tests/harness.mjs` prints table scans.
- Home redesign (Nov 22): the Farm tab hub is now four labelled sections (Play / Earn / Collect & trade / Community & services) with equal tiles; the JRY, learn and services bars became tiles; endless shine animations removed. Only index.html/style.css/i18n changed; every element id kept.
- 🎨 Manga & Magazine inside the app (Farm hub, section Read & watch, /?go=mag): reads the Jerry Magazine Worker's /feed.json through the service binding MAG (env.main) via GET /api/mag (cached 10 min); tabs Manga (reader inside the app), Articles, Courses (open on the website); NEW badge when something newer than the last visit exists. Daily task publishes a manga chapter, an article/story and an English lesson. Tests: tests/mag.mjs.
- Documentaries: magazine /docs/ (3 episodes, Arabic + English versions with subtitles and scripts); app tab Documentaries; hourly cron announces a fresh manga chapter (notif kind mangaNew, once per chapter per player, only if the chapter is at most 3 days old; MAG_NOTIFY=0 turns it off).
- Pi prize box: 🎁 My box now shows each player's Pi prizes and payouts (waiting vs already sent) from the payouts table; while A2U_LIVE="0" it says sending is not open yet and that prizes are sent automatically when it opens. Weekly prize notification text updated. Test: tests/gift.mjs.

- Club tab: split into 5 sub-tabs (Membership, Cards, Shop, Invite & codes, Owner tools) via public/clubnav.js; adaptive grids, wrap fixes, safe-area bottom padding.

- Royal cards: 3 premium tiers (500/1000/5000 Pi, 500 copies each, in-game perks only), resale between players with 10% seller tax (mk_offers kind=card), Club cards layout rebuilt. Grand Final still opens at the 2,000 original cards; boost cap 100%. Auctions not built yet.

- Date Palm tap game replaces crop plots (palm.js, logic.js pTap/pUp; old plots paid out once). Yield multipliers x2 10 Pi/60 d, x3 20 Pi/30 d, x10 100 Pi/30 d (apply to oasis income + Kombat profit). Premium royal cards numbers raised (boost cap 800%). Catalog album still counts the 4 original cards only.

- VIP Club (vipc.js, vip-logic.js): 5 Pi / 30 days, Hall of Glory (players who paid Pi, amounts shown to members), Sultan's Caravan skill game (3 trips/day, monthly ranking, pays Kombat coins). Free entry: owner codes (kind vipclub), owner grant (/api/admin/vipc + button in codes panel), wheel prize (replaced the 250k coins slot, 3 days), top 3 of the weekly Kombat ranking (30 days). Multiplier also boosts Kombat profit (holdBoost). Fixed membership cards cut off in Club.

- Daily gift code: GET /api/daily-code (public, CORS) creates one single-use code a day (10,000 JRY + 5,000 dates, 24 h); codes got kind2/amount2; card on the home page with copy/use/share.

- Weekly Pi prizes are now queued in the box even before the outgoing wallet exists (payouts.js queuePayouts runs before the wallet check) and each winner gets a "piprize" message that opens My box. Mainnet cron now runs at :03 and :23.

- Ranking tab: "last week winners" block at the bottom (top 30 with Pi/dates/JRY, my own prize card + Open my box) and a one-time "you won" pop-up per winner (GET /api/week/mine, leaderboard.last).

- Pay with the box: Pi waiting in My box (prizes, refunds) can pay VIP Club, multipliers, royal cards, packs, VIP tiers inside the app (POST /api/box/spend, grantItem internal=true: no prize-pool share, no inviter commission, not counted in the Hall of Glory). account.piWaiting; choice dialog in pi.js pay().

- Golden King card (throne): tier "king" in ROYAL (priceOf: 9,999 then 11,111, 12,222, +1,111; Pi payments, copy n = next free only), the holder of the newest copy is King for 90 days: crown at the top of the Ranking tab (throne.js, leaderboard.king), x3 multiplier (multOf), big daily gift on royal claim, new-king notification (newking). Dethroned King keeps the card (smaller perks), can resell. Reign cache 60 s (kingRefresh in auth).

- King of the Game is now the player with the most real Pi paid in total (completed Pi payments; box payments do not count; ties: who reached it first). Crown + throne block at the top of the Ranking tab, 10,000 coins a day (POST /api/king/claim), x3 multiplier, notification when the King changes (king_state). Replaces the Golden King card idea (removed).

## The Court — Emperor, titles, Houses, Parliament, decrees (replaces "King of the Game")
- Titles come from the total of completed real-Pi payments (box payments excluded): #1 Emperor (x3, 10,000 coins/day), #2 Crown Prince (x2, 6,000), #3 Grand Vizier (x1.5, 4,000), #4-10 Emirs (2,000), other payers Notable, non-payers Citizen. `courtRefresh` (60 s cache), `COURT` table in `public/logic.js`, `multOf` takes the best of bought multiplier and title multiplier. Daily gift: `POST /api/court/claim` (`court_gifts`). Notifications `courtnew/courtlost/courtemp/elected`.
- Houses: found one with a Pi payment (`type:"house"`, 10 Pi, or 1 Pi if the player already paid >= 10 Pi). Join/leave free, 24 h wait after leaving. Score = members' total Pi; leading House members get 1,000 coins/day. Routes `/api/houses`, `/api/houses/join|leave`.
- Decrees (votes): Emperor or owner opens 2-5 options, 3 days. Vote weight = 1 + Pi paid (cap 500); non-payers still vote. Public results `GET /api/decrees/results`. Never on money or prizes.
- Parliament: monthly cycle by UTC day: 1-7 candidacy, 8-14 voting, from 15 results; 15 MPs (1,000 coins/day), #1 Speaker (2,000). `COURT_NOW` test override.
- Client: `public/court.js` (overlay `#court`, tabs Court/Houses/Parliament/Votes), `public/throne.js` (Emperor block on Ranking tab). All text says in-game titles, supports the project, not refundable, not an investment.
- Tests: `tests/court.mjs` (47). Run each suite on a fresh harness.

## Harvest Levels (step 1 of the fun update)
- XP = dates earned honestly (`earn()` in `public/logic.js` adds `s.xp`; bonuses, purchases and prizes excluded). `OasisLogic.LV`: level 2 at 120 XP, x1.6 per level up to 30 then x1.5, no maximum. Reward per level: 100 x level dates; every 5th level also JRY points = level and a wheel spin.
- Routes `GET /api/level`, `POST /api/level/claim` (table `level_claims`, once per level), `GET /api/level/top`. UI: `public/level.js` (bar `#lvBar` on the Farm tab, page `#levels`). JRY points are in-game; token conversion is not promised.
- Tests: `tests/level.mjs` (11).
- Next steps in the plan: Horse Merge game, login streak + achievements, seasons.

## Horse Merge (step 2)
- Runs inside the main state (`s.merge`: 20-cell grid, best level, merges, weekly points) with actions `mgBuy`, `mgDrop` (move / swap / merge equal levels), `mgSell`, `mgCollect` in `public/logic.js` (`OasisLogic.MG`). Income x1.8 per level (6 dates/h at level 1), storage 6 h, new horse cost x1.25 per best level, sell price fixed so there is no profit loop. No maximum level.
- Ranking: `merge_weeks` (points = 2^(level-1) per merge), top 100 paid by cron `grantMergeWeek` (dates + JRY points, notification `mweek`). Milestone rewards every 5th best level: `merge_claims`, `GET /api/merge`, `POST /api/merge/claim`.
- UI: `public/merge.js`, overlay `#merge`, hub banner `#mergeOpen`, deep link `?go=merge`. Tests: `tests/merge.mjs` (20).

## Daily streak + achievements (step 3)
- Streak: `login_streak`, `GET /api/streak`, `POST /api/streak/claim` (7-day cycle: 100/150/200/300/400/500/1000 dates, day 7 also 20 JRY points + a wheel spin; a missed day resets). Achievements: `ach` table, 16 badges (`OasisLogic.ACH`, conditions from the server state), 10 JRY points each, `GET /api/ach`, `POST /api/ach/claim`. UI `public/ach.js` (bar `#achBar`, page `#ach`). Tests `tests/streak.mjs` (12).

## Seasons (step 4)
- A season = 4 whole weeks from a Monday (`OasisLogic.SEASON`). Season points = oasis dates/100 + merge points/10 + derby points + kombat coins/1000, summed from the weekly tables (`seasonBoard`). 8-tier reward track (`season_claims`), top 10 of the finished season get 1000/600/400/150x7 JRY points via cron `grantSeasonPrizes` (`season_paid`, notification `season`). Routes `GET /api/season`, `POST /api/season/claim`. UI `public/season.js`, hub banner `#seasonOpen`. Tests `tests/season.mjs` (8).
- Not done from the plan: Friday "harvest festival" event for Horse Merge.

## Castle update: Endless Siege, 3 maps, 2 towers, weekly ranking
- Endless Siege (`newGame(map, true)`, up to 60 waves, 48,000 ticks, 1,500 actions; replay-verified by `CASTLE.simulate(map, log, endless)`), score = cleared waves x 10000 + kills. Towers Tesla (chain to 3-4 enemies, 70% on the others) and Poison (damage every 5 ticks for 30 ticks). Maps dunes/ruins/storm (6 maps, DIFF up to 270). Rewards for maps 4-6 in `CASTLE_REWARD`.
- Weekly ranking `castle_weeks` (best run of the week), `GET /api/castle/top`, cron `grantCastleWeek` (top 100: `MG.weekPrize` dates + JRY points, notification `cweek`). Endless pays 300 coins per cleared wave for the first 3 runs a day (`castle_day` key `uid:e`). Tests: `tests/castle.mjs` (44).

## Monthly League (replaces the raw-score Season)
- Points = place in each game's weekly ranking (Harvest, Kombat, Derby, Horse Merge, Castle): 1st 100, 2nd 80, 3rd 65, then down to 1 at rank 100, summed over the season's 4 weeks (`seasonBoard`, window functions). Divisions Bronze/Silver/Gold/Diamond/Champion (`league_div`); at the end (cron `grantSeasonPrizes`, guard `season_paid`) the top 20% of each division with 5+ active players go up, the bottom 20% go down, results in `league_results`; rewards by outcome (`SEASON.reward`), general top 10 (highest division, then points) also get 1000/600/400/150x7 JRY points. Reward track by SP kept (`season_claims`). UI `season.js`: division badge, promotion/relegation zones, general ranking, last result card and a one-time toast. Tests `tests/season.mjs` (14).

## Black Boxes (10 cards sold for 1-10 Pi)
- `OasisLogic.BBOX`: boxes 1..10 Pi with FIXED contents (never random): dates, Kombat coins, JRY points, wheel spins, plus a rare/epic/legendary camel from box 4, x2 days from box 5, VIP Club days from box 6 (`BBOX.TIERS`). Each box mints a numbered Kombat collectible `box1..box10` (up to 1,000,000 copies, perk +1%..+10% Kombat profit; `COLLECTIBLES` entries with `pi`; excluded from the Catalog album and from coin minting `k.nftPaid`).
- Payment type `bbox` (amount must equal the tier, `BOX_SPEND_TYPES` includes it), `bboxOpen` in `grantItem` (guard table `bbox_opens` by payment id; edition from `bbox_counter`, never reused). `GET /api/bbox`, `POST /api/bbox/burn` (owner only, pays 20% of the box's dates, deletes the card, `bbox_burns`). Cards trade through the existing collectibles market (coins/JRY points), swap and gifts.
- UI: Kombat > Collect > "Black Boxes" tab + reveal animation (`showReveal` in `kombat.js`). Tests `tests/bbox.mjs` (20).

## Hardening (after the expert review)
- Game state is versioned (`state.ver`, `loadState` remembers the version, `saveState` is compare-and-set; direct `json_set` credits bump the version too). A parallel save fails with `StateConflict`: `/api/action` and every GET redo the work (up to 3 times), other routes answer 503 `busy`; `stateFor` gives back the NFT credits it took. Test: `tests/concurrency.mjs` (start the harness with `D1_LATENCY_MS=4`): on the old code 5 parallel gifts of 600 dates from a 1,000 balance created about 1,850 dates.
- Card mint/buy: the buyer pays first (state save or atomic JRY debit), then the card moves, with a refund when it is gone.
- Payments: if the grant fails after the payment is marked completed, the payment becomes `grant_failed` (logged as "GRANT FAILED <id>"), never granted twice; check `SELECT * FROM payments WHERE status='grant_failed'` in the daily report.
- Payouts: a row is claimed (`status='sending'`) before creating the Pi payment; stale claims are freed after 10 minutes.
- `/api/status` is public only for the three "configured" flags; wallet address, payouts and errors need `x-admin-token`. Rankings (`kombat/top`, `level/top`, season board) are cached 60 s per Worker instance (`BOARD_TTL_MS`). Sessions older than 31 days are deleted by the cron. Sign-in and payment routes are rate limited per IP (30 and 60 per minute, `RATE_LIMIT_PER_MIN`).
- Still to do: Cloudflare-level rate limiting rules, pin the admin to a uid instead of a username (needs a Pi answer on username reuse).

## Usage measurement (Phase C, step 1)
- `activity(uid, day)` (one row per player per day, written on `GET /api/me`) and `usage_events(uid, name, day)` (`POST /api/event`, whitelist `USAGE_EVENTS`, once per player/system/day). Client `public/track.js` sends the system openings (hub banners, tabs, level/streak bars, palm tap) once a day per name.
- Owner report: `GET /api/admin/metrics` with `x-admin-token`: daily actives, D1/D7 of the last 14 sign-up cohorts, share of last week's actives who used each system, payers and Pi last week, Pi owed to winners and its age, `grant_failed` count. Tests `tests/usage.mjs` (10).

## Growth (Phase F, first part)
- Invitations: the invited player gets 2,000 dates + 1 wheel spin on sign-up through `?ref`; the inviter gets 3,000 dates + 5 JRY points once the friend has opened the game on 2 different days (table `ref_rewards`, `refMilestone`, notification `refplay`), max 5 paid rewards per inviter per day, none when both accounts share the same network hash. The Pi payment commission (10%) is unchanged. Tests `tests/invite.mjs` (8).
- Every share bar link to the app now carries the sharer's `?ref` (`JShare.withRef` in `share.js`); `share_click` events; `/api/admin/metrics` has `referrals30d` (invited sign-ups, D1, rewarded, sharers last 7 days).
- Site basics: `manifest.webmanifest`, `robots.txt`, `sitemap.xml` (pinet URL), canonical and og:locale tags. Not done yet: result-card images for sharing, "friend reached level N" and win-back notifications, magazine "open the game" links (no ref on another domain).

## Garage and collector cars
- Garage (dates sink): `OasisLogic.GARAGE`, 10 invented-brand cars from 50,000 to 50,000,000 dates, levels 1-3 (upgrade costs 50% then 100% of the price); bonus per car (+0.5% to +10%, x1/1.25/1.5 by level), total capped at +30%, applied as bonus dates (never ranking or XP) to camel collect, palm hits and the daily gift. Actions `gBuy`, `gUp` in `logic.js`; state `s.garage.own`.
- Collector cars (Pi): `OasisLogic.CARS`, 10 limited numbered cards (3 to 100 Pi; 5,000 down to 50 copies), fixed bundle (dates = 500 x Pi, JRY points = 2 x Pi, spins) and a Kombat profit perk; collectibles `car1..car10` (excluded from the Catalog and from coin minting). Payment type `car` (`carGuard` sold-out check, `carOpen`, tables `car_counter`, `car_opens`, `GET /api/cars`). UI `public/garage.js` (hub: More > Garage), SVG cars drawn in code. No real car makers are named. Tests `tests/garage.mjs` (21).

## Garage: luxury photo collection (Phase G)
- 6 invented models (Titan X "The Beast", Colossus "The Legend", Apex Turbo "The Rocket", Sovereign GT "Luxury", Highland Prestige "Prestige", Monarch "The King") x 4 paints = 24 cars, bought with dates (1.5M to 5M), upgrade levels 1-3 like the other garage cars, all inside the 30% garage cap. Owning all 4 paints of a model adds +1%. All 24 = "Grand Collector" (action `gCrown`, one-time 20M dates, not counted for ranking or level).
- The 10 Pi collector cards now show pictures (`CARS.PHOTO`); payment, numbering and market are unchanged.
- Pictures: `public/cars/<model>-<paint>.webp` (800x380, 12-21 KB each, 464 KB total, lazy loaded). Made offline from the owner's photos: emblems, plates and lettering painted over (best effort), other paints by colour shifting. Texts in en/ar/fr only.
- `CAR_PHOTOS: false` in `public/config.js` switches back to the drawn cars at once.
- OPEN RISK (told to the owner): the photos show real cars; shapes and trade dress may still be recognisable. Replace with licensed or original pictures before the Mainnet listing, or switch `CAR_PHOTOS` off.
- Tests: garage suite 37 checks.

## Luxury cars: bigger prices and a car market (Phase G2)
- Luxury car prices raised to a 10M-100M dates range (Titan X 10M, Colossus 20M, Apex Turbo 35M, Sovereign GT 55M, Highland Prestige 75M, Monarch 100M); upgrades cost half then the full price. Grand Collector gift raised to 200M dates.
- Car market (tab "Car market" in the Garage): a luxury car can be sold for dates, Kombat coins, JRY points or Pi. The shop keeps 10% (`GARAGE.TAX`); for Pi 10% stays in the app, the seller gets the rest in the sales balance (same withdraw as the points market).
- Mechanics: a listed car stays in the seller's garage flagged `garage.sale` (can't be upgraded or listed twice) until sold; the offer lives in `mk_offers` (kind 'car', columns car/lvl/cur). Dates/coins/JRY: `/api/carmarket/buy` (buyer pays, the car moves with its level, seller credited 90%). Pi: the usual Pi payment type `mk`; `mkReserve` blocks a buyer who already owns that car; `mkSettle` moves the car or refunds the Pi. Seller can take a car back any time (`/api/carmarket/cancel`).
- Owner decision recorded: Pi sales between players are ON. Risk (told to the owner): Pi's rules on selling items for Pi between users are not verified. Kill switch: `/api/carmarket/list` can be limited to non-Pi currencies by removing "pi" from `LUXE.CURS` in public/logic.js.
- Tests: garage suite 62 checks (list, buy with each currency, tax, cancel, Pi payment, wrong amount, not in the points market).

## Phase H1: Pi wallet for weekly prizes
- `users.pay_wallet`; `POST /api/wallet {address}` (Pi public address G..., checksum checked, "" removes it); `account.payWallet`.
- Owner: `GET /api/admin/pi-winners` (x-admin-token) lists unpaid weekly prize payouts with each winner's saved address and flags winners with no address; `POST /api/admin/pi-winners/paid {id, txid?}` ticks one as sent by hand. Tests: wallet suite (13).

## Phase H2: Competitions page
- New hub tile "Competitions" (`#compete`, `public/compete.js`): tabs Dates, Kombat, Horse merge, Castle, League with the weekly ranking, my rank, countdown and the prizes per rank; the Dates tab has the Pi wallet card (saves the address via `/api/wallet`). Other systems add a tab with `window.__competeTabs` (used by the referral race and the card board). Data comes from the existing ranking routes.

## Phase H3: Referral race
- Weekly ranking of invited friends who really played (`ref_rewards.paid = 1`), at most 200 counted per inviter per week (`L.REFRACE`). `GET /api/ref/race`: top 50 with prizes, my rank, who is just ahead and how many invites I need to pass them, all-time hall of fame (top 20).
- Cron `grantRefWeek` (table `ref_week_paid`, once per week): rank 1 100,000 dates + 1,000 JRY ... rank 50 5,000 dates + 50 JRY; notification `refweek`. In-game prizes only.
- UI: "Referrals" tab in Competitions, button "Referral race" in the Invite screen. Tests: refrace suite (11).

## Phase H4: Card board
- New hub tile "Card board" (`public/board.js`, routes `/api/board*`). Collectible cards (Kombat cards, Black Boxes, collector cars) are placed on a board: 6 slots at the start, +1 per 5 account levels, max 12. Each card earns dates/h and ranking points/h by rarity (`L.BOARD`), x2.5 per card level (max level 5); income is stored up to 12 h and paid by `/api/board/collect` (bonus dates: never counted for level or the dates ranking; only one parallel collect is paid).
- Merge: two cards of the same design and level (not on sale) become one of the next level; the card with the lower number stays, the other goes to owner `burned` (its number stays counted in the supply). If only the burned card was placed, the merged card takes its slot.
- A card put on sale, swap, gift or burned (Black Box) leaves the board (`offBoard`). `nft_items.lvl`, tables `board_slots`, `board_state`, `board_weeks`, `board_week_paid`; cron `grantBoardWeek` pays the weekly top 100 like the Castle/Horse merge. Tab "Card board" in Competitions. Tests: board suite (30).

## Crypto support + Partner card for 5 Pi
- Partner card: payment type `partner`, 5 Pi (`L.PARTNER_PI`), bought once and kept (inserts the username into `partners`); the Membership screen shows the buy button instead of "invitation only". Free approval by admin still exists (`/api/admin/partners`) for existing partners.
- Crypto: hub tile "Support the project" (`public/support.js`). Wallets are in `L.CRYPTO` (`EVM` for BNB Smart Chain and Ethereum, `BTC`). Flow: the player sends crypto, pastes the transaction hash and the USD amount (`POST /api/crypto/claim`, hash format checked per network, unique hash, max 5 pending); the owner checks the transaction in the explorer and approves or rejects (`GET /api/admin/crypto` with explorer links, `POST /api/admin/crypto/decide {id, approve, usd?, note?}` with the x-admin-token). Approval grants: support = the same rewards as a Pi support of the same value (`supFree`: JRY, dates, supporter total, monthly surprise); Black Box / collector car = the card, same as paying Pi; Partner = the tier. Once only (status claimed before granting). Player notification on approval/rejection.
- `L.CRYPTO.USD_PER_PI = 1` is the rate used to price cards in USD and to convert a support amount into "Pi worth"; the owner can change it in public/logic.js. Nothing is verified on-chain automatically (manual check).
- Open risks (told to the owner): Pi's rules about accepting other crypto in a Pi app are not verified (it may block Mainnet listing: kill switch = remove the Support tile or empty `L.CRYPTO.NETS`); legal/tax/consumer-law questions for taking crypto in exchange for in-game items; wrong-network sends lose funds (warning shown); wallets shown to players come only from the app code, never from user input.
- Tests: crypto suite (23).

## Phase H5: old inviters + Facebook share
- Finding: 7 players had invited 33, but `ref_rewards` was empty because `refMilestone` only counted invitees with 2 `activity` rows (the log is new). Fixed going forward: an invitee also counts with real progress (state xp > 0) and an account at least one day old.
- One-time backfill run on production D1 on 2026-11-28 (SQL kept in `migrations/backfill-referrals.sql`): 24 invitees counted (edigrab 11, Aanitsirc81 5, jaouich 3, Arnelathea 2, addahpreciouzah01 1, Rhof 1, Joana916 1) with `at` = run time, so they are in this week's race and the hall of fame; each inviter got the one-time invite reward (3,000 dates + 5 JRY per counted invitee). 9 invitees did not qualify (no activity and no progress, or same network).
- Referral tab: all-time count and rank (`allTime`), "Share on Facebook" (sharer link with the player's ?ref link), "Copy the post" (ready ad text in en/ar/fr, no profit or price promises). Tests: refrace suite 17.

## Phase H6: Pi Fireside
- Tab "Fireside" in Competitions: ready post text (the same en/ar/fr text with the player's ?ref link), a form to paste the link of the player's Fireside post, my posts with status, weekly ranking. Replaces the Facebook button of H5 in the Referral tab.
- Player: `GET /api/fireside`, `POST /api/fireside/submit {url}` (https, not our own app, max 300 chars, 1 per day, max 3 pending, unique link). Owner (x-admin-token): `GET /api/admin/fireside` (pending posts with username and link), `POST /api/admin/fireside/decide {id, approve, note?}`; approval pays once: 2,000 dates + 10 JRY (`L.FIRESIDE`), never counted for level; notifications `fsok`/`fsno`.
- Weekly ranking = approved posts per player (max 7) by approval week; cron `grantFiresideWeek` pays the top 50 in-game prizes once (`fireside_week_paid`). Tests: fireside suite (16).
- Limit: there is no Pi API to verify a Fireside post, so every post is checked by the owner.

## Phase I (steps I1-I2): white-label client builds
- `scripts/new-client.mjs` builds an independent customer copy in `clients/<slug>/` (ignored by git): his name/company/address everywhere, our wallets and domains removed, car pictures/videos/magazine not included, feature switches in `public/config.js` (`FEATURES.crypto`, `FEATURES.fireside`, `CAR_PHOTOS`) off by default, `wrangler.toml` with his settings (A2U_LIVE "0"), `CHECKLIST.md`. The legacy Testnet redirect prefix is neutralised so his own address is never redirected. Test: `node tests/clientbuild.mjs` (10 checks, no harness).
- The Support tile hides itself when no wallets are configured or the feature is off; the Fireside tab is skipped when its feature is off. Details and the plan for the customer panel (I3-I5) are in `CLIENTS.md`.

## Phase I6: documents for model B (worlds)
- `docs/PI-QUESTION-WORLDS.md`: the exact message to send to Pi Developers about hosting partners' branded worlds with revenue share and yearly subscriptions. `docs/LAWYER-CHECKLIST.md`: questions for a Moroccan lawyer/accountant. `CLIENTS.md`: model B marked "not built, waiting for Pi". No code changed.

## Phase H7: Fireside daily mission (replaces the H6 rules)
- Channel #Pioasis1. Links must look like `https://fireside.pinet.com/posts/<24 hex>` (the owner's example post is not accepted). Up to 3 posts per player per UTC day; each valid new link pays AT ONCE 1,000 dates + 5,000 Kombat coins (`L.FIRESIDE.DATES/COINS`), never counted for level or ranking. The 10 JRY of H6 is gone.
- Checking: about 20% of paid posts are flagged for the owner (env `FS_REVIEW_RATE` overrides the rate; any post of a player with a strike is flagged). `GET /api/admin/fireside` lists flagged and waiting posts first; `POST /api/admin/fireside/decide {id, ok:true|false}` keeps or marks fake (fake = dates and coins taken back, never below 0, a strike; 2 strikes = no instant payment for 30 days, posts wait for manual approval: `{id, approve:true|false}` as before). Daily cap of 3,000 instantly paid posts for the whole app (more wait for manual approval).
- Weekly race counts paid and approved posts (not fake), max 21 per player; prizes unchanged.
- UI (Competitions > Fireside): progress x/3, three different ready posts (rotating, with the ?ref link and #Pioasis1), button to open the channel example post, paste field, statuses. Tests: fireside suite 22.
- Honest limits: Fireside can't be fetched from here, so existence/authorship of a post is not verified before paying; three promotional posts a day per player may look like spam to Fireside.

## Phase H8: Fireside channel link + join reward
- Channel link `https://fireside.pinet.com/channels/Pioasis1` (`L.FIRESIDE.CHANNEL_URL`); the "open" button opens the channel. One-time reward for joining: `POST /api/fireside/join` pays 5,000 Kombat coins at once (account at least 1 day old and with real progress, once per account). The owner compares the claims with the channel's member list: `GET /api/admin/fireside-join`, then `POST /api/admin/fireside-join/fake {usernames:[...]}` for the ones who are NOT members: coins taken back (never below 0), a strike (2 strikes stop instant payment for 30 days), notification, no second claim.
- The 3 posts a day (1,000 dates + 5,000 coins each) stay. Tests: fireside suite 33.

## Pi prize withdrawal (minimum 5 Pi)
- Where Pi prizes are shown, a clear message tells players to enter their Pi wallet address: Competitions > Dates now has a highlighted "Pi prizes: where we send them" card (address field + save, Pi waiting, requested Pi, **Withdraw (minimum 5 Pi)** button, wrong-address warning), and the weekly winner card/popup (`weekwin.js`) has the line and a button that opens it.
- `POST /api/pi/withdraw` (only while `A2U_LIVE = "0"`): needs a saved address and at least `L.PI_WITHDRAW_MIN` = 5 Pi waiting (prize and refund payouts not yet spent); marks those payouts `req_at`/`req_wallet` so they can't be spent in the Pi box or requested twice. Account fields: `piRequested`, `piHeld`, `piMinWithdraw`. When payouts become automatic (A2U_LIVE "1") the button is replaced by a note.
- Owner: `GET /api/admin/pi-winners` lists requested prizes first with the address at request time and `requestedTotal`; send the total to the address, then `POST /api/admin/pi-winners/paid-user {username, txid?}` ticks all of that player's requested prizes. IMPORTANT: before switching A2U_LIVE to "1", finish and tick all requested prizes (the automatic run would send them again).
- Tests: wallet suite 23.

## Phase P (performance), steps P1-P3 done
Measured before: 44 requests, 883 KB JS raw (about 300 KB gzipped), throttled (slow 4G, 4x CPU) load 5.9 s. After P1-P3: 33 requests, 481 KB raw, 156 KB gzipped JS at start, throttled load 4.0 s (harness without gzip); second visits are served from cache.
- P1 languages: `i18n.js` now holds English only (default); `i18n-ar.js` and `i18n-fr.js` register themselves and load on demand (a saved Arabic/French choice loads its file before the page scripts via a tiny inline script; picking a language loads it, English shows until it arrives). Missing texts fall back to English. **When adding texts, add them to all three files** (the old trick of splitting `i18n.js` on `"t.copied":` no longer works: use the `"t.copied":` anchor in each file separately). Test: `tests/i18n.mjs`.
- P2 lazy screens: `public/lazy.js` loads garage, board, support, compete, castle(+logic), derby, mag, merge, court, vipc on the first tap of their button (the tap is repeated after loading); `window.JLazy.load(name)` for code that needs a screen. Kombat, catalog, chat, season, level, ach, daycode, weekwin, throne, palm stay eager (they have startup work or are used by other scripts).
- P3 caching: pages carry `?v=<hash>` on every local script/stylesheet (`node scripts/stamp.mjs`; **run it before every commit that changes public JS/CSS**, `--check` is part of `tests/perf.mjs`); `_headers` caches js/css for 7 days and images for 30 days, pages are `no-cache`. The Pi SDK loads `async` (pi.js waits for it) and the Google font stylesheet no longer blocks painting.
- Test guard: `tests/perf.mjs` (needs the harness and Playwright: `PLAYWRIGHT_PATH=/opt/node-tools/node_modules/playwright`): first-load JS at most 190 KB gzipped, at most 30 scripts, no Arabic/French file and no big screen at start.
- Also fixed: `tests/season.mjs` failed on any day after the first week of a season (other weekly crons paid last week's rows); it now marks them as paid first.

## Phase P, steps P4-P5 done
- P4 server: `account()`, `GET /api/me` and `POST /api/action` now read independent data at the same time (`Promise.all`) instead of one round trip after another; collectibles/royal/catalog boosts are read together and kept 30 s per Worker instance (`boosts()`, disabled by `BOARD_TTL_MS=0` in tests). With 20 ms per D1 call in the harness: `/api/me` 168 -> 83 ms, an action 97 -> 66 ms (real D1 round trips are longer, so the gain is bigger in production). Every API answer has a `Server-Timing: app;dur=<ms>` header; routes slower than 800 ms are written to the error log with place `slow` (once per route every 10 minutes): check `errlog` for `slow` to find the slow routes. Test: `tests/speed.mjs` (run the harness with `D1_LATENCY_MS=20`).
- P5 timers: palm, farm, club nav, horse merge, daily code and Kombat repaint timers do nothing while the app is in the background.

## Phase S: players who open the old App Studio app go straight to the new app
- The gate (`#gate`, shown when the game runs inside the old App Studio app) pointed to `oasisgame6033.pinet.com`, the closed Testnet address, so Studio players hit the "Testnet is closed" notice and needed a second tap. Now: one address `OASIS_CONFIG.MAINNET_URL` = `https://jerryoasis9559.pinet.com` (`public/config.js`) used by the gate, the "new home" bar and `enterOldApp()` (the invite `?ref=` is kept); `OFFICIAL` (the address that means "already in the real app") is `jerryoasis9559`.
- The gate also shows before sign-in when the page is embedded by a Pi App Studio host (referrer or ancestor contains `piappengine.com` or `appstudio`), tries `window.top.location.replace(...)`, and **a tap anywhere on the gate** opens the new app (browsers only allow leaving a frame after a tap); "Keep playing here" stays and is remembered. New text `gate.tap` (en/ar/fr). Test: `tests/gate.mjs` (9 checks; simulates a framing page and Pi Browser).
- Limit: this works only if the old Studio app loads THIS page (README: the same Worker serves both apps). If the Studio app contains its own copy of the old game files, change its start/redirect address to `https://jerryoasis9559.pinet.com` in the App Studio editor; the Worker can't change code that Studio hosts. Pi Studio's embedding rules are not verified.

## Phase O: owner panel (Pi prizes to send, from inside the app)
- Admin auth: `admin(req, env)` now accepts the `x-admin-token` OR the normal session of an admin player (`ADMIN_USERNAMES`), so the owner uses the app, no tool. A normal player gets 403.
- New hub tile "Owner panel" (only visible when `account.isAdmin`; `public/owner.js`, lazy-loaded): totals (players waiting, Pi to send), one card per player with a withdrawal request (username, full address with Copy and Pi block-explorer link, amount, number of prizes, request date, what was sent to him before with tx ids, a warning if he changed his address after the request: the address saved at request time is the one to use). Buttons: Copy amount, **I sent it** (asks for the tx id, optional: his balance drops to zero, his prizes show as sent, he gets the notification `pisent`), **Not sent: give back** (`POST /api/admin/pi-winners/unrequest`: the Pi returns to his waiting balance). A second list shows players who have Pi but did not request.
- Server: `GET /api/admin/pi-winners` returns `players` (requested, grouped), `waiting`, history (one line per send); `paid-user` notifies and returns `{rows, pi}`; **`processPayouts` skips requested rows (`req_at IS NOT NULL`)**, so when A2U_LIVE becomes "1" a requested prize is never sent twice: tick it ("I sent it") or give it back first. Tests: owner suite 18.

## Phase T: proof of payouts (30/11)
- `GET /api/transparency` (public, cached 60 s): won / sent / requested / waiting / used in game, players, weeks, last 20 sends (short address, tx id, explorer link). Totals come only from `payouts` (prizes; refunds excluded) and add up exactly.
- Owner "I sent it" now needs a 64-hex transaction id (or an explicit "no proof" confirm, shown publicly as "sent (no proof)").
- `public/proof.js`: strip in the Ranking prize banner and Competitions > Dates, overlay with the numbers and sends (en/ar/fr).
- Tests: `tests/proof.mjs` (12), wallet 23, owner 18. Today nothing is sent yet on Mainnet, so the strip honestly shows 0 sent.

## Phase U: palm boosts bought with Pi (01/12)
- `L.PALMPI` (logic.js): +5/+10/+30 dates per hit for 1/2/5 Pi (stacking, cap +500), +100 energy tank per 5 Pi (no cap), instant refill 1 Pi (once an hour). State fields `palm.pb`, `palm.ec`, `palm.fillAt`.
- Server: payment type `palm` checked in `checkPaymentInner`, `palmGuard` refuses before payment (max reached / refill wait), `grantItem` updates the state with SQL (`ver` bumped). Extra dates count for ranking and XP (owner's decision).
- UI: "⚡ Palm boost" button under the palm, sheet in palm.js, texts en/ar/fr.
- Tests: `tests/palmpi.mjs` (20); palm, season, garage, gift, nft, events, concurrency, i18n, perf, clientbuild all pass. Needs a real purchase test in Pi Browser (not possible here).

## Sultan's Club entrance + "win Pi" first-run card (04/12)
- VIP Club renamed "The Sultan's Club" (en/ar/fr, `vc.t`); same rules (5 Pi / 30 days, Hall of Glory, Sultan's Caravan, monthly ranking). Non-members now see a palace gate picture (`public/club-gate.webp`, 142 KB, loaded only when the Club screen opens) whose two carved doors swing open once (CSS animation, off with reduced motion).
- First-run tour: new step 2 "Play free. Win Pi." with the podium picture (`public/club-hall.webp`, lazy) and the prize ladder (#1 20%, #2 12%, #3 8%, Top 100 win), with the honest line that prizes depend on rank and on the pool (15% of what the app receives from purchases) and are never guaranteed. Tour step 6 text fixed (it said "top 3 share the pool"; the real rule is the top 100). Implemented with a text-key map `TK` in `game.js`, so the old keys stay.
- Images are Meta AI concept art supplied by the owner: check Meta's terms before the Mainnet listing; the garage picture has small badge-like marks and some sheets contain text, so only the two pictures above (no text) are used.
- Proposals not built: gold frame for members, palace that grows each month, a members-only secret caravan route.
- Checked: i18n, perf, clientbuild, vipc (21), weekwin; screenshots 390x844 en/ar. Needs a look in Pi Browser.

- Robots 2: work shifts (1/4/8 h, daily pay cap 30,000), hourly scrap market (shared price, ±3% spread, hold 500, buy 1,000/day), win streak (+10%/win up to +50%), boss wave every 10th. Friend chests at 1/3/5/10/25 paid referrals (plain dates + free defenders, once each, no ranking points). Numbers are first guesses, tunable.
- Polish (batch 3): count-up numbers (Joy.countUp, reduced-motion respected), Trader of the day in the market.
- Robot excitement (batch 2): Friday Robot Rush (+50% loot, same daily cap), weekly goal (win 5 waves, +3,000 dates, once a week), ranking titles (Recruiter, Boss Slayer, Farm master, Trader via robot_tags), steel needed for wall/hospital from level 4. Plain dates, never ranking points.
- Assistant economy (batch 1): collects the market inbox, daily gift + daily-plan chest + friend chests, sends spare defenders to work, lists surplus goods once per run at the reference price (keep-reserve), buys cheap grain for idle factories, scrap buy/sell rules, optional re-stake, last-10 report log + one daily notification. Never ranking points.
- Robot economy: four factories (farm grain, arms steel, car engines, trade market slots/tax), lazy hourly production (12 h offline cap, storage caps, arms/car eat grain), drone and mech units need steel+engines, work convoy (+50% pay for 1 engine). Player market: offers (price band 50-300% of reference, 5% to 3% tax burned, 72 h expiry, daily buy caps) and direct 1-for-1 swaps (48 h); escrow + inbox, nobody else's state is written; no Pi/items/cards/ranking points. Tests: tests/economy.mjs, tests/economy-server.mjs. Not yet: assistant auto-collect of the inbox, steel cost on wall/hospital. Numbers are first guesses.

- Joy + smarter assistant: joy.js (confetti + chime, sound switch), daily surprise (`/api/surprise`, plain dates 1,000-9,000, 1% x5), "Do this next" advice list in the Jerry screen, assistant smart defence (keeps 10% above next wave). Tests: tests/surprise.mjs.

## Oasis Market: real exchange (dates and Kombat coins for OSC)
- The Market tab now trades REAL assets between players: Dates (1 lot = 1,000) and Kombat coins (1 lot = 10,000), priced in OSC (virtual, never Pi). `src/market.js` moves goods with `json_set` on the player's `state` row inside one D1 batch (version lock + guard rows, `ver` bumped so a stale client save conflicts); sell orders escrow the goods, cancel returns them; fee 1% of OSC proceeds burned.
- The Oasis Bot only BUYS (bids), so it can never create dates or coins; it takes what it buys out of the game (limit 1,000 OSC per player per day). No free OSC (start 0, no daily, lessons 5 OSC once); the first OSC comes from selling goods. Buy limit per player per day: 200 lots dates, 50 lots coins (`CFG.DAY_BUY`).
- JRY points ARE traded (1 lot = 100 points, `users.jry_pts`, every move in `jry_ledger` as mk-in/mk-out), no volume cap, but: price floor = 1.01 x the game's swap value (220 coins or 5.5 dates per point, `SWAP` in `src/market.js`, must match `KL.JRYP`), so swapping can never be arbitrage; JRY trading needs a 24 h old account; the 6 trades/day per pair limit stays. One-time switch (`osc_cfg.real_v1`): old practice orders cancelled and practice OSC set to 0.
- Kill switch: `POST /api/market/admin {halt:true}` (x-admin-token). Tests: `tests/oscmarket.mjs` (47).

- Prices are free: any limit price per lot (0.01 to 100,000 OSC), no daily band (pure supply and demand). Only JRY keeps its swap-value floor. Market orders can slide at most 20% from the last price (protects the taker). The tab has a live analysis card (trend, spread, order-book pressure, volume) and a how-to guide in en/ar/fr.
- Owner button: admins see a 'Owner control' card at the top of the Market tab to pause/resume the market (same kill switch, no API needed).

- Buy OSC with Pi (payment type `osc`): 1 Pi = 100 OSC, 5 Pi = 550, 10 Pi = 1,200 (`OSC_PACKS` in `src/market.js`); credit inside the payment completion batch (idempotent per payment id), audited as `buy`; revenue goes to the normal weekly prize pool. OSC is one-way: never sold back for Pi, not refundable. Reference prices re-based (`real_v2`): dates 18 OSC/lot, coins 4.5 OSC/lot, JRY 10 OSC/lot (= 1,000 points per 100 OSC, in line with the JRY pack and swap). Tests: 56.
- Re-base (real_v2) only resets reference prices and candles; open orders are left alone (sell orders hold goods in escrow).
- One-time repair (real_v2_fix): an earlier build of the re-base cancelled 8 open sell orders live without returning goods; their unfilled goods are given back once, audited as 'restore'.
- Invite friends: the inviter also gets 10 OSC per friend who really plays (same rules as the existing invite reward: 2 active days, max 5 a day, not on the same network), for the first 30 friends (REF.INVITER_OSC / OSC_MAX_FRIENDS in worker.js); audited as 'invite'. The Market tab has a 'Invite friends' card that shares the player's link.
- Share buttons (share.js): real app logos (drawn in style.css) and they open the installed app directly (Android intent link / iOS app scheme; the web page is only the fallback when the app is missing). The share-picture drawing code moved to sharecard.js (loaded on tap).
- Weekly OSC prizes (grantOscWeek, cron): top 10 of the weekly ranking and of each game ranking (kombat, derby, merge, castle, board, express, jam, rally, arena) win 50/30/20 then 5 OSC; paid once per board and week (osc_cfg key wk:<board>:<week>, in the same batch as the credits), audited as 'prize'. tests/oscweek.mjs.
- Pi Oasis Farm screen: players board strip (top 3 this week + my place, from /api/leaderboard, opens the Ranking tab), COLLECT ALL button when 2+ plots are ripe, birds/butterflies/falling leaves (off with reduced motion), clearer pills and buttons.
- Stake allowance grandfathering: players who had bought stake slots (state.xs > 0) before the daily allowance keep unlimited daily stakes (state.sg = 1, set once by stakeMig, marker osc_cfg stake_sg_v1). Later buyers use the allowance + packs. tests/stakeday.mjs.
- Redeem codes: new kind 'slots' (+N granary slots, max 200 per code). tests/codeslots.mjs.
- Entry notice (public/notice.js, lazy): dismissible banner saying dates, points and coins are counted in the planned distribution after Pi Network launches our coin; no guarantee. 3 languages, closed with X, remembered (oasis_notice_air1).
