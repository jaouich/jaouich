// Jerry Kombat – tap-to-earn rules, shared by the browser (guest mode) and the server.
// Kombat coins are game points only (not Pi, not a token). The server checks every
// action with its own clock: tap speed, energy and passive income can't be faked.
(function (root) {
  const K = {
    E_BASE: 1000,       // energy limit at level 0
    E_STEP: 500,        // + per energy-limit level
    REGEN: 3,           // energy per second
    MAX_TPS: 20,        // fastest believable tapping
    BURST: 40,          // taps allowed on top of MAX_TPS (network delay)
    MAX_BATCH: 600,     // taps per request
    OFFLINE_H: 6,       // passive income stored while away, in hours
    REFILLS: 6,         // free full-energy refills per day
    AD_REFILLS: 5,      // extra full-energy refills per day, each after a rewarded Pi ad
    REFILL_GAP: 3600e3, // between two refills
    MAX_CARD: 1e6,   // no real maximum level: every level costs more than the last
    MAX_BOOST: 1e6,
    FURY_NEED: 250,     // taps that fill the fury bar
    FURY_MS: 10000,     // fury lasts 10 s: taps x3 and free
    FURY_X: 3,
    FURY_GRACE: 1500,   // taps sent just after fury ended (network delay) still count
    CHEST_FIRST: 3 * 60e3,
    CHEST_MIN: 20 * 60e3, CHEST_SPAN: 25 * 60e3, // next treasure jar in 20-45 min
  };
  // Tasks: one-time rewards. have(s, k, ctx) returns progress.
  const cardLevels = (k) => Object.values(k.cards).reduce((a, b) => a + b, 0);
  const TASKS = [
    { id: "taps1k", e: "👆", need: 1000, r: 2000, have: (s, k) => k.stats.taps },
    { id: "fury", e: "🔥", need: 1, r: 3000, have: (s, k) => k.stats.furies },
    { id: "cards5", e: "🃏", need: 5, r: 3000, have: (s, k) => cardLevels(k) },
    { id: "streak3", e: "📅", need: 3, r: 5000, have: (s, k) => k.daily.streak },
    { id: "chest3", e: "🏺", need: 3, r: 5000, have: (s, k) => k.stats.chests },
    { id: "camel", e: "🐪", need: 1, r: 3000, have: (s) => (s.animals || []).length },
    { id: "city2", e: "🏙️", need: 2, r: 5000, have: (s, k, x) => (x.cityLevel ? x.cityLevel(s.city ? s.city.xp : 0) : 1) },
    { id: "bronze", e: "🥉", need: 2, r: 10000, have: (s, k) => league(k.coins) },
    { id: "taps10k", e: "💪", need: 10000, r: 15000, have: (s, k) => k.stats.taps },
    { id: "cards25", e: "🏗️", need: 25, r: 25000, have: (s, k) => cardLevels(k) },
    { id: "member", e: "👑", need: 1, r: 50000, have: (s, k, x) => ((x.member != null ? x.member : x.boost > 0) ? 1 : 0) },
    { id: "gold", e: "🥇", need: 4, r: 100000, have: (s, k) => league(k.coins) },
    // Invite friends: only friends who really played count (x.refs from the server)
    { id: "invite1", e: "🤝", need: 1, r: 10000, have: (s, k, x) => x.refs || 0 },
    { id: "invite3", e: "👥", need: 3, r: 30000, have: (s, k, x) => x.refs || 0 },
    { id: "invite10", e: "📣", need: 10, r: 150000, have: (s, k, x) => x.refs || 0 },
  ];
  // Leagues by lifetime coins
  const LEAGUES = [0, 5e3, 25e3, 1e5, 1e6, 2e6, 1e7, 5e7, 1e8, 1e9];
  const LEAGUE_ICON = ["🏜️", "🟤", "🥉", "🥈", "🥇", "💚", "💙", "❤️", "💎", "👑"];
  const DAILY = [500, 1e3, 2500, 5e3, 1e4, 2.5e4, 5e4, 1e5, 2.5e5, 5e5];
  const CATS = ["oasis", "market", "arena", "caravan"];
  // c = first cost, p = profit per hour of level 1, req = unlock condition
  const CARDS = [
    { id: "well", cat: "oasis", e: "🪣", c: 100, p: 10 },
    { id: "dates", cat: "oasis", e: "🌴", c: 250, p: 25 },
    { id: "palms", cat: "oasis", e: "🌳", c: 800, p: 70, req: { league: 1 } },
    { id: "inn", cat: "oasis", e: "🏨", c: 3000, p: 220, req: { card: "palms", lvl: 5 } },
    { id: "spice", cat: "market", e: "🌶️", c: 400, p: 35 },
    { id: "tea", cat: "market", e: "🍵", c: 1200, p: 95 },
    { id: "carpets", cat: "market", e: "🧶", c: 5000, p: 340, req: { league: 2 } },
    { id: "jewels", cat: "market", e: "💍", c: 20000, p: 1100, req: { card: "carpets", lvl: 5 } },
    { id: "dummy", cat: "arena", e: "🪵", c: 150, p: 12 },
    { id: "dojo", cat: "arena", e: "🥋", c: 1500, p: 110 },
    { id: "coach", cat: "arena", e: "🧔", c: 8000, p: 500, req: { league: 2 } },
    { id: "belt", cat: "arena", e: "🏆", c: 50000, p: 2500, req: { league: 3 } },
    { id: "camels", cat: "caravan", e: "🐪", c: 600, p: 50 },
    { id: "route", cat: "caravan", e: "🧂", c: 2500, p: 180, req: { card: "camels", lvl: 3 } },
    { id: "map", cat: "caravan", e: "🗺️", c: 12000, p: 700, req: { league: 3 } },
    { id: "port", cat: "caravan", e: "⚓", c: 100000, p: 4500, req: { league: 4 } },
  ];
  const BOOSTS = [
    { id: "tap", e: "👊", c: 1000 },  // +1 coin per tap
    { id: "cap", e: "🔋", c: 1000 },  // +500 energy limit
  ];
  // Community bosses: every player's tap damage hits the same boss
  const BOSSES = [
    { id: "scorpion", e: "🦂" },
    { id: "viper", e: "🐍" },
    { id: "leopard", e: "🐆" },
    { id: "worm", e: "🪱" },
    { id: "djinn", e: "🧞" },
  ];
  const bossOf = (lvl) => BOSSES[(lvl - 1) % BOSSES.length];
  const bossHp = (lvl) => Math.round(50000 * Math.pow(2.2, lvl - 1));
  const KILL_BONUS = (lvl) => 5000 * lvl; // for the final blow
  // Jerry's looks: unlocked by league or bought with coins (cosmetic only)
  const SKINS = [
    { id: "classic", e: "🟥" },
    { id: "night", e: "⬛", league: 1 },
    { id: "gold", e: "🟨", league: 3 },
    { id: "turban", e: "👳", cost: 50000 },
    { id: "shades", e: "😎", cost: 150000 },
    { id: "crown", e: "👑", league: 4 }, // Gold league
  ];
  const cardById = (id) => CARDS.find((x) => x.id === id);
  const cardCost = (card, lvl) => Math.min(1e300, Math.round(card.c * Math.pow(1.55, lvl)));
  const cardProfit = (card, lvl) => Math.round((card.p * (Math.pow(1.12, lvl) - 1)) / 0.12); // total at this level
  const boostCost = (b, lvl) => Math.min(1e300, Math.round(b.c * Math.pow(2, lvl)));
  const league = (total) => { let i = 0; while (i + 1 < LEAGUES.length && total >= LEAGUES[i + 1]) i++; return i; };
  const tapValue = (k) => 1 + (k.tap || 0);
  const maxEnergy = (k) => K.E_BASE + K.E_STEP * (k.cap || 0) + Math.min(KUP.TANK_MAX, k.ex || 0);
  const day = (t) => Math.floor(t / 86400000);
  // Weeks start Monday 00:00 UTC (same as the Oasis ranking)
  const weekId = (t) => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); };
  // testJRY holder perks: extra Kombat profit per hour (balance checked on the Pi network by the server)
  const HOLD_TIERS = [
    { min: 1000, boost: 0.1, e: "🥉" },
    { min: 10000, boost: 0.25, e: "🥈" },
    { min: 100000, boost: 0.5, e: "🥇" },
  ];
  // Tribes: teams of players; weekly tribe ranking from members' coins earned this week
  const TRIBE = { COST: 250000, MAX: 30, PRIZES: [300000, 150000, 75000], LEAVE_WAIT: 24 * 3600e3,
    EMOJIS: ["🦊", "🐪", "🦂", "🐍", "🦅", "🐆", "🌴", "🔥", "⚡", "🌙", "⭐", "👑"] };
  const tribeNameOk = (n) => /^[\p{L}\p{N}][\p{L}\p{N} _-]{1,18}[\p{L}\p{N}]$/u.test(n);
  // Jerry Collectibles: limited editions, numbered copies, tradable between players for Kombat coins.
  // Owning a design (any copy) adds Kombat profit per hour; perks add up to NFT_MAX.
  const COLLECTIBLES = [
    { id: "scorpion", e: "🦂", r: "common", max: 10000, price: 20000, perk: 0.01 },
    { id: "palm", e: "🌴", r: "common", max: 10000, price: 20000, perk: 0.01 },
    { id: "lamp", e: "🪔", r: "rare", max: 10000, price: 100000, perk: 0.03 },
    { id: "caravan", e: "🐪", r: "rare", max: 10000, price: 100000, perk: 0.03 },
    { id: "dagger", e: "🗡️", r: "epic", max: 10000, price: 500000, perk: 0.06 },
    { id: "crown", e: "👑", r: "epic", max: 10000, price: 500000, perk: 0.06 },
    { id: "origins", e: "🦊", r: "legendary", max: 10000, price: 3000000, perk: 0.12 },
    { id: "star", e: "⭐", r: "mythic", max: 1, price: 20000000, perk: 0.25 },
    // second series
    { id: "jar", e: "🏺", r: "common", max: 10000, price: 15000, perk: 0.01 },
    { id: "moon", e: "🌙", r: "common", max: 10000, price: 15000, perk: 0.01 },
    { id: "tea", e: "🍵", r: "common", max: 10000, price: 15000, perk: 0.01 },
    { id: "drum", e: "🪘", r: "rare", max: 10000, price: 80000, perk: 0.03 },
    { id: "eye", e: "🧿", r: "rare", max: 10000, price: 80000, perk: 0.03 },
    { id: "dune", e: "🏜️", r: "rare", max: 10000, price: 80000, perk: 0.03 },
    { id: "falcon", e: "🦅", r: "epic", max: 10000, price: 400000, perk: 0.06 },
    { id: "gate", e: "🕌", r: "epic", max: 10000, price: 400000, perk: 0.06 },
    { id: "gem", e: "💎", r: "epic", max: 10000, price: 400000, perk: 0.06 },
    { id: "cup", e: "🏆", r: "legendary", max: 10000, price: 2500000, perk: 0.12 },
    { id: "dragon", e: "🐉", r: "legendary", max: 10000, price: 2500000, perk: 0.12 },
    { id: "sun", e: "☀️", r: "mythic", max: 3, price: 15000000, perk: 0.2 },
  ];
  // Black Boxes: 10 cards sold only for Pi (1 to 10 Pi), up to 1,000,000 copies each; the contents are fixed per box (OasisLogic.BBOX)
  for (let p = 1; p <= 10; p++) COLLECTIBLES.push({ id: "box" + p, e: ["📦", "🎁", "🧰", "🪙", "🔮", "🏺", "💼", "🗝️", "👑", "🌌"][p - 1], r: "box", max: 1000000, price: 0, pi: p, perk: 0.01 * p });
  // Collector cars: sold only for Pi (OasisLogic.CARS), limited editions, perk = Kombat profit
  const CAR_EMOJI = ["🚗", "🚙", "🚓", "🏎️", "🚘", "🚐", "🏁", "🚖", "🏆", "👑"], CAR_MAX = [5000, 5000, 3000, 3000, 2000, 1000, 500, 300, 100, 50], CAR_PERK = [0.02, 0.03, 0.04, 0.05, 0.06, 0.08, 0.1, 0.13, 0.16, 0.2], CAR_PI = [3, 5, 8, 12, 18, 25, 40, 60, 80, 100];
  for (let n = 1; n <= 10; n++) COLLECTIBLES.push({ id: "car" + n, e: CAR_EMOJI[n - 1], r: "car", max: CAR_MAX[n - 1], price: 0, pi: CAR_PI[n - 1], perk: CAR_PERK[n - 1] });
  // Mint price rises 10% for every 1,000 copies already made, so early collectors pay less
  const MINT_STEP = 1000, MINT_RISE = 0.1;
  const mintPrice = (c, minted) => Math.round(c.price * (1 + MINT_RISE * Math.floor((minted || 0) / MINT_STEP)));
  const JRY_PER_COIN = 1 / 220; // 1 JRY point is worth 220 Kombat coins (same as the JRY swap)
  // Gifts between members (coins, dates, JRY, collectibles). Fees are burned. Gift coins never count toward the airdrop or ranking.
  const GIFT = { FEE: { coins: 0.05, dates: 0.05, jry: 0.02 }, MIN: { coins: 1000, dates: 100, jry: 1 }, DAILY_MAX: { coins: 5000000, dates: 50000, jry: 5000 }, COINS_SHARE: 0.2, MAX_PER_DAY: 10, MIN_AGE_MS: 86400000 };
  const NFT_FEE = 0.05; // 5% of each sale is burned (fewer coins in the game)
  const NFT_MAX = 0.5;
  const nftById = (id) => COLLECTIBLES.find((x) => x.id === id);
  const nftBoostOf = (kinds) => Math.min(NFT_MAX, [...new Set(kinds)].reduce((n, k) => n + ((nftById(k) || {}).perk || 0), 0));
  // In-game testJRY store (Testnet): Test-Pi amounts a player can pay
  const JRY_PACKS = [1, 5, 10];
  // Kombat coins bought with Pi (200,000 coins per Pi). They raise the league (current coins)
  // but never count toward the weekly tournament or lifetime total (airdrop).
  const COINS_PER_PI = 200000;
  // JRY: the in-game currency of Jerry Development (not a blockchain token, can't be withdrawn).
  // Bought with Pi; holding it gives the holder perks (HOLD_TIERS) and vote weight; it can be
  // spent for Kombat coins or dates (10% better than buying those with Pi).
  const JRYP = {
    PACKS: [
      { id: "j500", price: 0.5, jry: 500 },
      { id: "j1k", price: 1, jry: 1000 },
      { id: "j5k", price: 5, jry: 5500 },
      { id: "j10k", price: 10, jry: 12000 },
    ],
    COINS: 220, // Kombat coins per JRY
    DATES: 5.5, // dates per JRY
    MIN_SWAP: 10,
  };
  // Jerry Kombat's own weekly Pi prizes: RATE of the NET of what players paid for Kombat things (coin packs,
  // JRY packs, black boxes, collector cars) goes into a Kombat-only pool; the top N share it by place.
  // The shares add up to less than 1: what is not shared stays in the pool and rolls into next week.
  const PIPRIZE = { N: 20, RATE: 0.15, SHARES: [0.22, 0.14, 0.1, 0.07, 0.06, 0.05, 0.04, 0.035, 0.03, 0.025], REST: 0.01 };
  const piShare = (place) => (place < 1 || place > PIPRIZE.N ? 0 : place <= PIPRIZE.SHARES.length ? PIPRIZE.SHARES[place - 1] : PIPRIZE.REST);
  // Pi upgrades that stay: all bought with Pi (server checks the price), all in-game power for Kombat only.
  // TANK adds energy, AUTO stores more offline income, FORGE raises profit per hour, PASS is a 30-day boost.
  // REBIRTH is free: a player resets his cards for a permanent bonus (a coin sink for those who do not pay).
  const KUP = {
    TANK: [{ id: "t1", price: 1, add: 2000 }, { id: "t2", price: 3, add: 8000 }, { id: "t3", price: 7, add: 20000 }], TANK_MAX: 30000,
    AUTO: [{ lv: 1, price: 1, hours: 12 }, { lv: 2, price: 2, hours: 24 }, { lv: 3, price: 4, hours: 48 }],
    FORGE: [0.5, 0.5, 1, 1, 2, 2, 3, 3, 5, 5], FORGE_PCT: 5,
    PASS: { price: 3, days: 30, profit: 0.2, refills: 2 },
    REB: { NEED: 50, STEP: 5, PCT: 10, MAX: 1e6, need: (n) => 50 + 5 * (n || 0) }, // free rebirth: no maximum, each one needs 5 more card levels
  };
  const offlineH = (k) => (k.auto ? KUP.AUTO[Math.min(k.auto, KUP.AUTO.length) - 1].hours : K.OFFLINE_H);
  const refillsMax = (k) => K.REFILLS + (k.passOn ? KUP.PASS.refills : 0);
  const COIN_PACKS = [
    { id: "c40k", price: 0.2, coins: 40000 },
    { id: "c200k", price: 1, coins: 200000 },
    { id: "c400k", price: 2, coins: 400000 },
    { id: "c1m", price: 5, coins: 1000000 },
  ];
  // Players' testJRY market: sellers list a lot at their own Pi price, buyers take the cheapest.
  // The app holds the lot until it sells (or goes back to the seller) and keeps FEE of the Pi.
  // REDEEM_BONUS: paying with testJRY instead of Pi gives this much more (dates / coins).
  const P2P = { FEE: 0.02, MIN_PI: 0.01, MAX_PI: 10000, MIN_JRY: 1, MAX_JRY: 1e10, MAX_OPEN: 5, HOLD_MS: 10 * 60000, REDEEM_BONUS: 0.1, MIN_REDEEM_PI: 0.001 };
  // Community votes: holders' votes count more
  const voteWeight = (bal) => [1, 2, 3, 5][holdTier(bal) + 1];
  const holdTier = (bal) => { let i = -1; HOLD_TIERS.forEach((x, j) => { if (bal >= x.min) i = j; }); return i; };
  // Golden hour: one hour a day (UTC, the same for everyone) when taps count x2
  const goldenHourOf = (t) => { let x = (day(t) * 2246822519) >>> 0; x ^= x >>> 13; x = Math.imul(x, 3266489917) >>> 0; x ^= x >>> 16; return (x >>> 0) % 24; };
  const goldenStart = (t) => day(t) * 86400000 + goldenHourOf(t) * 3600e3;
  const golden = (t) => t >= goldenStart(t) && t < goldenStart(t) + 3600e3;
  // Weekly tournament prizes (coins) for places 1..100
  const WEEK_PRIZES = [1e6, 5e5, 25e4, ...Array(7).fill(1e5), ...Array(20).fill(5e4), ...Array(70).fill(2e4)];

  function fresh(now) {
    return { v: 1, coins: 0, total: 0, energy: K.E_BASE, eAt: now, tap: 0, cap: 0, cards: {}, last: now, tapAt: 0, refill: { day: day(now), used: 0, at: 0 }, daily: { day: -1, streak: 0 } };
  }
  function norm(k, now) {
    if (!k || k.v !== 1) k = fresh(now);
    k.passOn = k.passUntil > now ? 1 : 0; // the 30-day pass is on
    if (!k.stats) k.stats = { taps: 0, furies: 0, chests: 0 };
    if (!k.done) k.done = {};
    if (k.fury == null) { k.fury = 0; k.furyUntil = 0; }
    if (k.chestAt == null) k.chestAt = now + K.CHEST_FIRST;
    if (!k.skins) { k.skins = { classic: 1 }; k.skin = "classic"; }
    // Airdrop record: where coins came from, days played, and signs of automated tapping
    if (!k.earn) k.earn = {};
    if (!k.wk || k.wk.id !== weekId(now)) k.wk = { id: weekId(now), n: 0 }; // weekly tournament
    if (!k.act) k.act = { day: -1, days: 0 };
    if (!k.sus) k.sus = { rej: 0, mins: 0, minDay: -1, lastMin: -1, maxMins: 0 };
    if (!k.refill || k.refill.day !== day(now)) k.refill = { day: day(now), used: 0, at: (k.refill && k.refill.at) || 0 };
    return k;
  }
  // Profit per hour, with the membership boost
  function pph(k, boost) {
    let n = 0;
    for (const c of CARDS) n += cardProfit(c, k.cards[c.id] || 0);
    return Math.floor(n * (1 + (boost || 0) + (k.forge || 0) * KUP.FORGE_PCT / 100 + (k.reb || 0) * KUP.REB.PCT / 100 + (k.passOn ? KUP.PASS.profit : 0)));
  }
  function energyNow(k, now) {
    return Math.min(maxEnergy(k), Math.floor(k.energy + (Math.max(0, now - k.eAt) / 1000) * K.REGEN));
  }
  function gain(k, n, src) {
    k.coins += n; k.total += n;
    if (src && n > 0) { k.earn[src] = (k.earn[src] || 0) + n; if (k.wk) k.wk.n += n; }
  }
  // Signs a player may be a bot (for the owner's airdrop review, never automatic bans)
  const SUS = { REJ: 2000, MINS: 240 };
  function flags(k) {
    const f = [];
    if (k.sus && k.sus.rej > SUS.REJ) f.push("speed");       // keeps sending taps faster than a hand can
    if (k.sus && k.sus.maxMins > SUS.MINS) f.push("marathon"); // tapped in more than 4 hours of one day
    return f;
  }
  // Passive income since the last visit (at most OFFLINE_H hours)
  function accrue(k, now, boost) {
    const ms = Math.min(Math.max(0, now - k.last), offlineH(k) * 3600e3);
    const n = Math.floor((pph(k, boost) * ms) / 3600e3);
    gain(k, n, "passive");
    k.last = now;
    return n;
  }
  function unlocked(k, card) {
    const r = card.req;
    if (!r) return true;
    if (r.league != null) return league(k.coins) >= r.league;
    return (k.cards[r.card] || 0) >= r.lvl;
  }
  // What the screen shows right now (no change to the saved state)
  function view(k, now, boost) {
    k = norm(JSON.parse(JSON.stringify(k || null)), now);
    const away = accrue(k, now, boost);
    return { coins: k.coins, total: k.total, energy: energyNow(k, now), max: maxEnergy(k), tap: tapValue(k), pph: pph(k, boost), league: league(k.coins), away, week: k.wk.n,
      fury: k.fury, furyUntil: k.furyUntil, chestAt: k.chestAt, chestReward: chestReward(k, boost) };
  }
  // Treasure jar: half an hour of profit, never less than 100 taps
  const chestReward = (k, boost) => Math.max(1000, Math.floor(pph(k, boost) / 2), tapValue(k) * 100);
  const furyOn = (k, now) => k.furyUntil > 0 && now <= k.furyUntil + K.FURY_GRACE;

  // Runs one Kombat action on the whole game state s (already a copy). Returns { s, msg }.
  function applyTo(s, a, ctx, fail) {
    const now = ctx.now, boost = ctx.boost || 0;
    const k = (s.kombat = norm(s.kombat, now));
    const awayMs = now - k.last;
    const away = accrue(k, now, boost);
    switch (a.type) {
      case "kSync":
        // only worth saying after a real break (5+ minutes)
        return { s, msg: away > 0 && awayMs >= 5 * 60e3 ? { key: "k.away", vars: { n: away } } : null };
      case "kTap": {
        const n = Number.isInteger(a.n) ? a.n : NaN;
        if (!(n >= 1 && n <= K.MAX_BATCH)) fail("badAction");
        const gm = golden(now) ? 2 : 1;
        const tv = tapValue(k);
        const e = energyNow(k, now);
        const byTime = k.tapAt ? Math.floor(((now - k.tapAt) / 1000) * K.MAX_TPS) + K.BURST : K.BURST + K.MAX_TPS * 2;
        let ok, dmg = 0;
        if (furyOn(k, now)) {
          // Fury: x3 coins and no energy used
          ok = Math.max(0, Math.min(n, byTime));
          gain(k, ok * tv * K.FURY_X * gm, "fury");
          k.energy = e;
          dmg = ok * tv * K.FURY_X * gm;
        } else {
          if (k.furyUntil) k.furyUntil = 0;
          ok = Math.max(0, Math.min(n, Math.floor(e / tv), byTime));
          gain(k, ok * tv * gm, "tap");
          dmg = ok * tv * gm;
          k.energy = e - ok * tv;
          k.fury += ok;
          if (k.fury >= K.FURY_NEED) { k.fury = 0; k.furyUntil = now + K.FURY_MS; k.stats.furies++; }
        }
        k.stats.taps += ok;
        // taps sent faster than possible (beyond what energy would allow anyway)
        const could = furyOn(k, now) ? n : Math.min(n, Math.floor(e / tv));
        if (could > byTime) k.sus.rej += could - byTime;
        if (ok > 0) {
          const d = day(now), m = Math.floor(now / 60000);
          if (k.act.day !== d) { k.act.day = d; k.act.days++; }
          if (k.sus.lastMin !== m) {
            if (k.sus.minDay !== d) { k.sus.minDay = d; k.sus.mins = 0; }
            k.sus.mins++; k.sus.lastMin = m;
            if (k.sus.mins > k.sus.maxMins) k.sus.maxMins = k.sus.mins;
          }
        }
        k.eAt = now;
        k.tapAt = now;
        return { s, msg: null, accepted: ok, dmg };
      }
      case "kCard": {
        const card = cardById(a.id);
        if (!card) fail("badAction");
        if (!unlocked(k, card)) fail("k.locked");
        const lvl = k.cards[card.id] || 0;
        if (lvl >= K.MAX_CARD) fail("k.maxed");
        const cost = cardCost(card, lvl);
        if (k.coins < cost) fail("k.noCoins", { n: cost - k.coins });
        k.coins -= cost;
        k.cards[card.id] = lvl + 1;
        return { s, msg: { key: "k.cardUp", vars: { n: cardProfit(card, lvl + 1) - cardProfit(card, lvl) } } };
      }
      case "kBoost": {
        const b = BOOSTS.find((x) => x.id === a.id);
        if (!b) fail("badAction");
        const lvl = k[b.id] || 0;
        if (lvl >= K.MAX_BOOST) fail("k.maxed");
        const cost = boostCost(b, lvl);
        if (k.coins < cost) fail("k.noCoins", { n: cost - k.coins });
        const e = energyNow(k, now);
        k.coins -= cost;
        k[b.id] = lvl + 1;
        k.energy = e; k.eAt = now;
        return { s, msg: { key: "k.boosted." + b.id } };
      }
      case "kRebirth": {
        if (cardLevels(k) < KUP.REB.need(k.reb)) fail("k.rebNeed", { n: KUP.REB.need(k.reb) });
        if ((k.reb || 0) >= KUP.REB.MAX) fail("k.rebMax");
        k.reb = (k.reb || 0) + 1; k.cards = {}; k.coins = 0; k.last = now; // total and the weekly score stay
        return { s, msg: { key: "k.reborn", vars: { n: k.reb * KUP.REB.PCT } } };
      }
      case "kRefill": {
        if (k.refill.used >= refillsMax(k)) fail("k.noRefills");
        if (now - k.refill.at < K.REFILL_GAP) fail("k.refillWait", { m: Math.ceil((K.REFILL_GAP - (now - k.refill.at)) / 60000) });
        k.refill.used++;
        k.refill.at = now;
        k.energy = maxEnergy(k); k.eAt = now;
        return { s, msg: { key: "k.refilled" } };
      }
      // Rewarded Pi ads (verified with Pi by the server before the action runs)
      case "kAdRefill": {
        if (!ctx.adVerified) fail("k.adFail");
        if (!k.adRefill || k.adRefill.day !== day(now)) k.adRefill = { day: day(now), used: 0 };
        if (k.adRefill.used >= K.AD_REFILLS) fail("k.noAdRefills");
        k.adRefill.used++;
        k.energy = maxEnergy(k); k.eAt = now;
        return { s, msg: { key: "k.refilled" } };
      }
      case "kAdDaily": {
        if (!ctx.adVerified) fail("k.adFail");
        const d = day(now);
        if (k.daily.day !== d) fail("k.dailyFirst");
        if (k.daily.ad === d) fail("k.dailyAdDone");
        const n = DAILY[(k.daily.streak - 1) % DAILY.length];
        gain(k, n, "ad");
        k.daily.ad = d;
        return { s, msg: { key: "k.dailyGot", vars: { n } } };
      }
      case "kChest": {
        if (now < k.chestAt) fail("k.noChest");
        const n = chestReward(k, boost);
        gain(k, n, "chest");
        k.stats.chests++;
        k.chestAt = now + K.CHEST_MIN + Math.floor((ctx.rand ? ctx.rand() : Math.random()) * K.CHEST_SPAN);
        return { s, msg: { key: "k.chestGot", vars: { n } } };
      }
      case "kTask": {
        const task = TASKS.find((x) => x.id === a.id);
        if (!task) fail("badAction");
        if (k.done[task.id]) fail("k.taskDone");
        if (task.have(s, k, ctx) < task.need) fail("k.taskNotYet");
        k.done[task.id] = 1;
        gain(k, task.r, "task");
        return { s, msg: { key: "k.taskGot", vars: { n: task.r } } };
      }
      case "kSkin": {
        const sk = SKINS.find((x) => x.id === a.id);
        if (!sk) fail("badAction");
        if (!k.skins[sk.id]) {
          if (sk.league != null && league(k.coins) < sk.league) fail("k.skinLocked");
          if (sk.cost) {
            if (k.coins < sk.cost) fail("k.noCoins", { n: sk.cost - k.coins });
            k.coins -= sk.cost;
          }
          k.skins[sk.id] = 1;
        }
        k.skin = sk.id;
        return { s, msg: { key: "k.skinOn" } };
      }
      case "kDaily": {
        const d = day(now);
        if (k.daily.day === d) fail("k.dailyDone");
        const streak = k.daily.day === d - 1 ? k.daily.streak + 1 : 1;
        const n = DAILY[(streak - 1) % DAILY.length];
        gain(k, n, "daily");
        k.daily = { day: d, streak };
        return { s, msg: { key: "k.dailyGot", vars: { n } } };
      }
    }
    fail("badAction");
  }

  root.KombatLogic = { KUP, offlineH, refillsMax, PIPRIZE, piShare, JRYP, COINS_PER_PI, COIN_PACKS, P2P, TRIBE, tribeNameOk, COLLECTIBLES, GIFT, MINT_STEP, MINT_RISE, mintPrice, NFT_FEE, NFT_MAX, nftById, nftBoostOf, JRY_PACKS, voteWeight, HOLD_TIERS, holdTier, golden, goldenStart, weekId, WEEK_PRIZES, AIRDROP_GOAL: 300000, flags, SUS, AIRDROP_DAYS: 7, BOSSES, bossOf, bossHp, KILL_BONUS, SKINS, TASKS, chestReward, furyOn, K, LEAGUES, LEAGUE_ICON, DAILY, CATS, CARDS, BOOSTS, cardById, cardCost, cardProfit, boostCost, league, tapValue, maxEnergy, fresh, norm, pph, energyNow, unlocked, view, applyTo, day };
})(typeof globalThis !== "undefined" ? globalThis : this);
