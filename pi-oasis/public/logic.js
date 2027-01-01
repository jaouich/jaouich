// Pi Oasis – game rules, shared by the browser (guest/demo mode) and the server.
// The server is the source of truth for signed-in players: it runs every action
// with its own clock, so players cannot cheat by editing the app.
(function (root) {
  const SEEDS = [
    { id: "wheat", e: "🌾", cost: 5, time: 30, yield: 12 },
    { id: "mint", e: "🌿", cost: 15, time: 120, yield: 40 },
    { id: "melon", e: "🍉", cost: 40, time: 600, yield: 120 },
    { id: "palm", e: "🌴", cost: 100, time: 3600, yield: 350 },
  ];
  const STAKES = [
    { id: "h1", secs: 3600, rate: 0.05 },
    { id: "d1", secs: 86400, rate: 0.3 },
    { id: "w1", secs: 604800, rate: 1.5, bonus: true },
  ];
  // Camels: each one produces dates every hour (collect them in the Animals tab).
  // Rarity 0..3. Legendary camels only come from weekly prizes.
  const RARITY = [
    { id: "common", rate: 10 },
    { id: "rare", rate: 20 },
    { id: "epic", rate: 40 },
    { id: "legendary", rate: 80 },
  ];
  const A = {
    BUY_COST: 300, BREED_COST: 200, BREED_COOLDOWN: 86400, // 24 h
    MAX_FREE: 6, MAX_VIP: 12, STORE_HOURS: 6, // production waits up to 6 h
    UPGRADE_CHANCE: 0.12, MAX_BRED_RARITY: 2, // breeding can reach epic, never legendary
    STAKE_CAMEL_CHANCE: 0.3, // 7-day stake: chance of a rare camel
    MERGE_COST: 200, // x camel level: two camels of the same rarity and level become one camel of the next level (no maximum level)
    lvMult: (lv) => Math.min(1e300, Math.pow(2.2, Math.max(1, Math.floor(Number(lv) || 1)) - 1)),
  };
  // ---------- Oasis City ----------
  // Build homes, workshops and decorations around the oasis. Homes pay taxes, workshops
  // craft goods, and citizens' orders turn goods into dates and XP. XP raises the city
  // level, which unlocks new buildings. Everything is computed with the server's clock.
  const GOODS = [
    { id: "bread", e: "🥖", value: 30 },
    { id: "tea", e: "🍵", value: 80 },
    { id: "spice", e: "🌶️", value: 160 },
    { id: "carpet", e: "🧶", value: 300 },
    { id: "vase", e: "🏺", value: 650 },
  ];
  // cost[i] = price to build (i = 0) or upgrade to level i + 1
  const BUILDINGS = [
    { id: "house", kind: "home", unlock: 1, cost: [150, 350, 800], pop: [4, 8, 14] },
    { id: "bakery", kind: "work", unlock: 1, cost: [120, 300, 700], good: "bread", craftCost: 10, secs: 120 },
    { id: "teahouse", kind: "work", unlock: 2, cost: [250, 500, 1000], good: "tea", craftCost: 25, secs: 300 },
    { id: "spice", kind: "work", unlock: 3, cost: [500, 900, 1600], good: "spice", craftCost: 50, secs: 600 },
    { id: "weaver", kind: "work", unlock: 4, cost: [900, 1500, 2600], good: "carpet", craftCost: 90, secs: 900 },
    { id: "potter", kind: "work", unlock: 5, cost: [1600, 2600, 4200], good: "vase", craftCost: 160, secs: 1800 },
    { id: "palm", kind: "deco", unlock: 1, cost: [60], happy: [2] },
    { id: "garden", kind: "deco", unlock: 2, cost: [140], happy: [4] },
    { id: "fountain", kind: "deco", unlock: 4, cost: [400], happy: [8] },
  ];
  const CITY = {
    SIZE: 5, TILES: 25, TAX_PER_POP: 2, TAX_CAP_HOURS: 6,
    ORDER_SLOTS: 4, ORDER_COOLDOWN: 90, ORDER_MULT: 1.4, MAX_QTY: 3,
    CAP_BASE: 20, CAP_PER_LEVEL: 5, SELL_REFUND: 0.5,
    HAPPY_PER_POINT: 0.01, HAPPY_MAX: 0.3, CRAFT_SPEEDUP: 0.2,
    START_HOUSE: 12, START_BAKERY: 13,
  };
  const buildingById = (id) => BUILDINGS.find((x) => x.id === id);
  const goodById = (id) => GOODS.find((x) => x.id === id);
  // Total XP needed to reach level l is 25·l·(l−1): 50, 150, 300, 500, …
  const xpFor = (l) => 25 * l * (l - 1);
  // No maximum city level: the next level always needs a little more XP than the one before
  const cityLevel = (xp) => { xp = Math.max(0, Number(xp) || 0); let l = Math.max(1, Math.floor((1 + Math.sqrt(1 + (4 * xp) / 25)) / 2)); while (xpFor(l + 1) <= xp) l++; while (l > 1 && xpFor(l) > xp) l--; return l; };
  // Buildings have no maximum level either: after the listed levels the price grows x1.8 per level, the effect x1.4 (homes, decorations)
  const lvlCost = (def, i) => (i < def.cost.length ? def.cost[i] : Math.round(def.cost[def.cost.length - 1] * Math.pow(1.8, i - def.cost.length + 1))); // price to reach level i + 1
  const popAt = (def, lvl) => (lvl <= def.pop.length ? def.pop[lvl - 1] : Math.round(def.pop[def.pop.length - 1] * Math.pow(1.4, lvl - def.pop.length)));
  const happyAt = (def, lvl) => (lvl <= def.happy.length ? def.happy[lvl - 1] : Math.round(def.happy[def.happy.length - 1] * Math.pow(1.4, lvl - def.happy.length)));
  const spentOn = (def, lvl) => { let n = 0; for (let i = 0; i < lvl; i++) n += lvlCost(def, i); return n; };
  const goodCap = (level) => CITY.CAP_BASE + CITY.CAP_PER_LEVEL * level;

  function freshCity(now) {
    const tiles = Array(CITY.TILES).fill(null);
    tiles[CITY.START_HOUSE] = { b: "house", lvl: 1 }; // a welcome house and bakery, so a new player can start at once
    tiles[CITY.START_BAKERY] = { b: "bakery", lvl: 1, job: null };
    return { tiles, goods: {}, xp: 0, orders: Array.from({ length: CITY.ORDER_SLOTS }, () => ({ wait: 0 })), nextOrder: 1, taxStore: 0, taxAt: now };
  }
  function cityStats(city) {
    let pop = 0, happy = 0;
    for (const t of city.tiles) {
      if (!t) continue;
      const d = buildingById(t.b);
      if (d.kind === "home") pop += popAt(d, t.lvl);
      if (d.kind === "deco") happy += happyAt(d, t.lvl);
    }
    const bonus = Math.min(CITY.HAPPY_MAX, happy * CITY.HAPPY_PER_POINT);
    return { pop, happy, happyBonus: bonus, taxPerHour: pop * CITY.TAX_PER_POP * (1 + bonus) };
  }
  // Taxes pile up (up to 6 h of the current rate). Settled before anything changes the rate.
  function settleTax(city, now) {
    const st = cityStats(city);
    const hours = Math.max(0, now - city.taxAt) / 3600000;
    city.taxStore = Math.min(st.taxPerHour * CITY.TAX_CAP_HOURS, city.taxStore + st.taxPerHour * hours);
    city.taxAt = now;
  }
  const taxPending = (city, now) => {
    const st = cityStats(city);
    const hours = Math.max(0, now - city.taxAt) / 3600000;
    return Math.min(st.taxPerHour * CITY.TAX_CAP_HOURS, city.taxStore + st.taxPerHour * hours);
  };
  // Workshops get faster with every level (20% per level up to level 3, then 15% less each level), never below 5 seconds per item
  const craftFactor = (lvl) => (lvl <= 3 ? 1 - CITY.CRAFT_SPEEDUP * (lvl - 1) : (1 - 2 * CITY.CRAFT_SPEEDUP) * Math.pow(0.85, lvl - 3));
  const jobMs = (def, lvl, qty) => Math.max(5 * qty, Math.round(def.secs * qty * craftFactor(lvl))) * 1000;

  function genOrder(city, level, rand) {
    const owned = [...new Set(city.tiles.filter((t) => t && buildingById(t.b).kind === "work").map((t) => buildingById(t.b).good))];
    if (!owned.length) return null;
    const kinds = 1 + Math.floor(rand() * Math.min(3, owned.length));
    const maxQty = Math.min(CITY.MAX_QTY, 1 + Math.ceil(level / 3));
    const pool = owned.slice(), need = {};
    let value = 0, total = 0;
    for (let k = 0; k < kinds; k++) {
      const g = pool.splice(Math.floor(rand() * pool.length), 1)[0];
      const qty = 1 + Math.floor(rand() * maxQty);
      need[g] = qty; value += goodById(g).value * qty; total += qty;
    }
    return { id: city.nextOrder++, need, reward: Math.round(value * CITY.ORDER_MULT), xp: 8 + total * 3 };
  }
  // Fills empty order slots whose waiting time is over. Returns true if anything changed.
  function tickCity(s, now, rand) {
    const city = s.city, level = cityLevel(city.xp);
    let changed = false;
    city.orders.forEach((o, i) => {
      if (o && o.need) return;
      if (o && o.wait > now) return;
      const n = genOrder(city, level, rand || Math.random);
      if (n) { city.orders[i] = n; changed = true; }
    });
    return changed;
  }
  function addXp(city, n) {
    const before = cityLevel(city.xp);
    city.xp += n;
    return cityLevel(city.xp) > before;
  }

  // ---------- Daily missions ----------
  // Three missions per day, picked from a pool by a seed that depends on the day, so the
  // server and the screen always agree. Finishing all three grows a streak with a bonus.
  const MISSION_POOL = [
    { k: "tap", n: 300, r: 120 },
    { k: "golden", n: 5, r: 100 },
    { k: "deliver", n: 3, r: 220 },
    { k: "craft", n: 4, r: 150 },
    { k: "stake", n: 1, r: 80 },
    { k: "collect", n: 2, r: 90 },
  ];
  const STREAK = { BONUS: 40, MAX: 7 };
  function seeded(seed) { // small deterministic random generator (mulberry32)
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function newMissions(prev, now) {
    const day = Math.floor(now / 86400000), r = seeded(day * 2654435761 + 12345);
    const pool = MISSION_POOL.slice(), list = [];
    for (let i = 0; i < 3; i++) {
      const m = pool.splice(Math.floor(r() * pool.length), 1)[0];
      list.push({ k: m.k, n: m.n, r: m.r, p: 0, c: false });
    }
    const streak = prev && prev.done && prev.day === day - 1 ? prev.streak : 0;
    return { day, list, streak, done: false };
  }
  function track(s, k, amount) {
    const m = s.missions.list.find((x) => x.k === k);
    if (m && m.p < m.n) m.p = Math.min(m.n, m.p + amount);
    evAdd(s, k, amount);
  }
  // ---------- Oasis Events: short competitions, three a week (Mon-Tue, Wed-Thu, Fri-Sat; Sunday is the claim day) ----------
  // Points count real actions (not amounts of dates), so a small oasis can win. Weights are per tracked action.
  const EVT = {
    SLOTS: [{ from: 0, days: 2 }, { from: 2, days: 2 }, { from: 4, days: 2 }],
    THEMES: [
      { id: "harvest", e: "🌾", w: { harvest: 2, plant: 1, stake: 3 } },
      { id: "camels", e: "🐪", w: { collect: 4, breed: 3 } },
      { id: "missions", e: "📋", w: { mission: 6, deliver: 2 } },
      { id: "builders", e: "🏙️", w: { build: 4, craft: 1, deliver: 3 } },
      { id: "palm", e: "🌴", w: { tap: 1, golden: 5 } },
      { id: "merge", e: "🧩", w: { merge: 2 } },
    ],
    MIN: 10, // points needed to qualify for a prize
    CLAIM_DAYS: 7,
    // dates are a flat amount; pct = extra points added once to the claimer's own weekly score (only in the same week)
    PRIZES: [{ from: 1, to: 1, dates: 30000, pct: 10 }, { from: 2, to: 2, dates: 18000, pct: 6 }, { from: 3, to: 3, dates: 12000, pct: 6 },
      { from: 4, to: 10, dates: 6000, pct: 3 }, { from: 11, to: 30, dates: 2500, pct: 1 }],
    prize: (p) => EVT.PRIZES.find((b) => p >= b.from && p <= b.to) || null,
  };
  const DAY_MS = 86400000;
  // The event of a given week and slot (ids look like "<weekStartMs>-<slot>")
  function evAt(wk, k) {
    const sl = EVT.SLOTS[k];
    if (!sl) return null;
    const theme = EVT.THEMES[(Math.floor(wk / (7 * DAY_MS)) * 3 + k) % EVT.THEMES.length];
    return { id: wk + "-" + k, wk, slot: k, theme: theme.id, e: theme.e, start: wk + sl.from * DAY_MS, end: wk + (sl.from + sl.days) * DAY_MS };
  }
  const evById = (id) => {
    const m = /^(\d{10,14})-([0-2])$/.exec(String(id));
    if (!m) return null;
    const wk = Number(m[1]);
    return weekId(wk) === wk ? evAt(wk, Number(m[2])) : null;
  };
  // { cur: running event or null, next: the following one, last: finished ones (newest first, within the claim window) }
  function evNow(t) {
    const wk = weekId(t), all = [];
    for (const w of [wk - 7 * DAY_MS, wk, wk + 7 * DAY_MS]) for (let k = 0; k < 3; k++) all.push(evAt(w, k));
    all.sort((a, b) => a.start - b.start);
    const cur = all.find((x) => t >= x.start && t < x.end) || null;
    const next = all.find((x) => x.start > t) || null;
    const last = all.filter((x) => x.end <= t && t - x.end < EVT.CLAIM_DAYS * DAY_MS).reverse();
    return { cur, next, last };
  }
  let EV_NOW = 0;
  function evAdd(s, k, amount) {
    if (!EV_NOW) return;
    const wk = weekId(EV_NOW), off = (EV_NOW - wk) / DAY_MS;
    const slot = EVT.SLOTS.findIndex((x) => off >= x.from && off < x.from + x.days);
    if (slot < 0) return;
    const ev = evAt(wk, slot), w = EVT.THEMES.find((x) => x.id === ev.theme).w[k];
    if (!w) return;
    if (!s.ev || s.ev.id !== ev.id) s.ev = { id: ev.id, pts: 0 };
    s.ev.pts += Math.floor(w * Math.max(0, Number(amount) || 0));
  }

  // Memberships. "partner" is never sold: Jerry Development grants it to its partners.
  // Bonuses give more dates but never count toward the weekly ranking (see earn()).
  const TIERS = [
    { id: "free", slots: 3, boost: 0, camels: 6, daily: 1 },
    { id: "bronze", price: 1, days: 120, slots: 5, boost: 0.1, camels: 8, daily: 2 },
    { id: "silver", price: 1, days: 60, slots: 10, boost: 0.2, camels: 12, daily: 3 },
    { id: "gold", price: 1, days: 30, slots: 15, boost: 0.35, camels: 20, daily: 5 },
    { id: "partner", slots: 20, boost: 0.5, camels: 30, daily: 10 },
  ];
  // Memberships are all 1 Pi; the cheaper tiers last longer (same value per Pi as before: bronze 0.25/30d, silver 0.5/30d, gold 1/30d)
  const tierDays = (t) => (t && t.days) || 30;
  const tierRate = (t) => t.price / tierDays(t);
  const tierIndex = (id) => Math.max(0, TIERS.findIndex((x) => x.id === id));
  const C = {
    PLOTS: 9, FREE_SLOTS: 3, VIP_SLOTS: 10, VIP_BOOST: 0.2, MIN_STAKE: 10,
    MAX_STAKE: 1e9, DAILY: 25, START_DATES: 50, AD_MIN_LEFT: 20,
  };

  // The Date Palm: hit it to knock dates down. Energy refills with time; levels give more per hit.
  const P = { E_BASE: 60, E_STEP: 10, REGEN_MS: 4000, MAX_LV: 1e6, MAX_BATCH: 15, CRIT_EVERY: 10, CRIT: 3,
    upCost: (lv) => Math.min(1e300, Math.round(60 * Math.pow(1.55, lv))), perHit: (lv, pb) => 1 + lv + (pb || 0), maxEnergy: (lv, ec) => 60 + 10 * lv + (ec || 0),
    // energy comes back 10% faster per refill step bought with Pi (0 to 5 steps)
    regenMs: (rg) => 400 * (10 - Math.min(5, Math.max(0, Math.floor(Number(rg) || 0)))) };
  // Pi upgrades for the palm (checked again on the server): extra dates per hit, bigger energy tank, instant refill. Bought dates from hits count for the ranking.
  const PALMPI = { HIT_MAX: 500, EC_MAX: 5000, RG_MAX: 5, PL_MAX: 5, FILL_WAIT_MS: 3600000, FILL_PRICE: 1,
    HIT: [{ id: "h1", price: 1, add: 5 }, { id: "h2", price: 2, add: 10 }, { id: "h5", price: 5, add: 30 }, { id: "h10", price: 10, add: 70 }],
    CAP: [{ id: "c1", price: 1, add: 15 }, { id: "c2", price: 2, add: 35 }, { id: "c5", price: 5, add: 100 }, { id: "c10", price: 10, add: 250 }, { id: "c20", price: 20, add: 550 }],
    REGEN_PRICE: 3, LVL_PRICE: 2,
    hitPack: (id) => PALMPI.HIT.find((x) => x.id === id) || null, capPack: (id) => PALMPI.CAP.find((x) => x.id === id) || null };
  // Extra granary slots bought with Pi: 1 Pi each, any number up to MAX, on top of the membership slots. Permanent.
  const STAKEPI = { PRICE: 1, MAX: 200, cost: (n) => Math.round(n * STAKEPI.PRICE * 1e7) / 1e7, ok: (n) => Number.isInteger(n) && n >= 1 && n <= STAKEPI.MAX };
  // Cap pass: one granary deposit holds at most 1 billion dates; each pass step (5 Pi, permanent, repeatable) adds another billion
  const STAKECAP = { BASE: 1e9, STEP_PI: 5, MAX_STEPS: 10, ok: (n) => Number.isInteger(n) && n >= 1 && n <= STAKECAP.MAX_STEPS, cost: (n) => n * STAKECAP.STEP_PI, cap: (s) => STAKECAP.BASE * (1 + Math.max(0, Math.floor(Number(s && s.sc) || 0))) };
  // Daily stake allowance: 5 stakes a day are free (UTC day). More are bought with Pi as a bank that is used up once
  // (1 Pi = 20, 5 Pi = 100, 10 Pi = 200). The free ones are always used first. This sits on top of the granary slots.
  const STAKEDAY = { FREE: 5, BANK_MAX: 100000,
    PACKS: [{ id: "s20", price: 1, n: 20 }, { id: "s100", price: 5, n: 100 }, { id: "s200", price: 10, n: 200 }],
    pack: (id) => STAKEDAY.PACKS.find((x) => x.id === id) || null,
    // today's counters (used resets every UTC day, the bank stays)
    today: (s, now) => { const d = Math.floor(now / 86400000), o = (s && s.sd) || {}; return { used: o.day === d ? Math.max(0, Math.floor(Number(o.used) || 0)) : 0, bank: Math.max(0, Math.floor(Number(o.bank) || 0)) }; },
    left: (s, now) => { const t = STAKEDAY.today(s, now); return Math.max(0, STAKEDAY.FREE - t.used) + t.bank; } };
  // Jerry Assistant: 5 Pi for 30 days (stacks up to 90 days). It only does chores for you; whatever it does never adds weekly-ranking points
  const ASSIST = { PRICE: 5, DAYS: 30, MAX_DAYS: 90 };
  const stakeSlots = (s, tier) => TIERS[tier || 0].slots + Math.max(0, Math.floor(Number(s && s.xs) || 0));
  const freshPalm = (now) => ({ lv: 0, energy: P.E_BASE, eAt: now, hits: 0, tapAt: 0 });
  const palmEnergy = (p, now) => Math.min(P.maxEnergy(p.lv, p.ec), p.energy + Math.floor(Math.max(0, now - p.eAt) / P.regenMs(p.rg)));
  // Yield multipliers (bought with Pi): they multiply the oasis income and the Kombat profit
  const MULT = [
    { id: "x2", f: 2, price: 10, days: 60 },
    { id: "x3", f: 3, price: 20, days: 30 },
    { id: "x10", f: 10, price: 100, days: 30 },
  ];
  const multById = (id) => MULT.find((x) => x.id === id) || null;
  // Weeks start Monday 00:00 UTC
  function weekId(t) {
    const d = new Date(t);
    const day = (d.getUTCDay() + 6) % 7;
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day);
  }
  const dayId = (t) => Math.floor(t / 86400000);

  function fresh(now) {
    return { v: 1, dates: C.START_DATES, plots: Array(C.PLOTS).fill(null), stakes: [], week: { id: weekId(now), score: 0 }, palm: freshPalm(now), lastDaily: -1, rare: 0, animals: [], nextAnimal: 1, city: freshCity(now), sd: { day: 0, used: 0, bank: 0 } };
  }

  function normalize(s, now) {
    if (!s || s.v !== 1) s = fresh(now);
    if (s.week.id !== weekId(now)) s.week = { id: weekId(now), score: 0 };
    if (!s.palm) {
      s.palm = freshPalm(now);
      // the old crop plots are gone: whatever was planted is paid out once (not counted for the ranking)
      (s.plots || []).forEach((pl) => { const sd = pl && SEEDS.find((x) => x.id === pl.seed); if (sd) s.dates += sd.yield; });
      s.plots = Array(C.PLOTS).fill(null);
    }
    s.xs = Math.min(STAKEPI.MAX, Math.max(0, Math.floor(Number(s.xs) || 0)));
    s.as = Math.max(0, Math.floor(Number(s.as) || 0));
    s.sg = s.sg ? 1 : 0; // set once by the server for players who bought stake slots before the daily allowance existed: they keep unlimited daily stakes
    { const o = s.sd || {}; s.sd = { day: Math.floor(Number(o.day) || 0), used: Math.max(0, Math.floor(Number(o.used) || 0)), bank: Math.min(STAKEDAY.BANK_MAX, Math.max(0, Math.floor(Number(o.bank) || 0))) }; }
    s.sc = Math.min(STAKECAP.MAX_STEPS, Math.max(0, Math.floor(Number(s.sc) || 0)));
    s.palm.pb = Math.min(PALMPI.HIT_MAX, Math.max(0, Math.floor(Number(s.palm.pb) || 0))); s.palm.ec = Math.min(PALMPI.EC_MAX, Math.max(0, Math.floor(Number(s.palm.ec) || 0)));
    s.palm.rg = Math.min(PALMPI.RG_MAX, Math.max(0, Math.floor(Number(s.palm.rg) || 0))); s.palm.pl = Math.min(PALMPI.PL_MAX, Math.max(0, Math.floor(Number(s.palm.pl) || 0)));
    if (!s.merge || !Array.isArray(s.merge.grid)) s.merge = MG.fresh(now);
    if (s.merge.wk.id !== weekId(now)) s.merge.wk = { id: weekId(now), n: 0 };
    if (!s.garage || typeof s.garage.own !== "object") s.garage = { own: {} };
    if (!s.garage.sale || typeof s.garage.sale !== "object") s.garage.sale = {}; // luxury cars listed in the car market
    if (!Array.isArray(s.animals)) { s.animals = []; s.nextAnimal = 1; }
    if (!s.city) s.city = freshCity(now);
    if (!s.missions || s.missions.day !== Math.floor(now / 86400000)) s.missions = newMissions(s.missions, now);
    return s;
  }

  class GameError extends Error {
    constructor(code, vars) { super(code); this.code = code; this.vars = vars; }
  }
  const fail = (code, vars) => { throw new GameError(code, vars); };
  const int = (x) => (Number.isInteger(x) ? x : NaN);

  // n counts toward the weekly score; bonus (from a membership) only adds dates
  function earn(s, n, bonus) { s.dates += n + (bonus || 0); s.week.score += n; s.xp = (s.xp || 0) + n; }

  // Harvest levels: XP = dates earned honestly (no bonuses, purchases or prizes). No maximum level.
  const LV = {
    ICONS: ["🌱", "🌿", "🌴", "🧺", "🐪", "🏺", "🏙️", "👑", "💎", "🌟", "♾️"], // one per 3 levels, the last one from level 31
    _n: [0, 0, 120],
    need(l) { // total XP needed to reach level l
      if (l <= 1) return 0;
      while (this._n.length <= l) { const i = this._n.length; this._n.push(Math.round(this._n[i - 1] * (i <= 30 ? 1.6 : 1.5))); }
      return this._n[l];
    },
    level(xp) { let l = 1; while (l < 1500 && this.need(l + 1) <= (xp || 0)) l++; return l; },
    tier(l) { return Math.min(Math.floor((l - 1) / 3), this.ICONS.length - 1); },
    icon(l) { return this.ICONS[this.tier(l)]; },
    reward(l) { return l < 2 ? null : { dates: 100 * l, jry: l % 5 === 0 ? l : 0, spins: l % 5 === 0 ? 1 : 0 }; },
    view(xp) { const lv = this.level(xp), a = this.need(lv), b = this.need(lv + 1); return { lv, xp: xp || 0, cur: (xp || 0) - a, span: b - a, next: b }; },
  };

  // 🚗 Garage: cars bought with dates (a date sink). Each car gives a small bonus on camel collection, palm hits and the daily gift
  // (bonus dates never count for the ranking or the level); the total is capped. All brands are invented.
  const GARAGE = {
    CAP: 0.3, MAXLV: 1e6, TAX: 0.1, // no real maximum level: each level above 3 adds +0.1 to the multiplier and costs 1.6x more
     // TAX: the shop keeps 10% of every luxury car resale
    LV: [1, 1.25, 1.5],
    mult(lv) { return lv < 1 ? 0 : lv <= 3 ? this.LV[lv - 1] : 1.5 + 0.1 * (lv - 3); },
    CARS: [
      { id: "g1", price: 50000, b: 0.005, type: "hatch", color: "#f4b400" },
      { id: "g2", price: 120000, b: 0.01, type: "pickup", color: "#8d6e63" },
      { id: "g3", price: 300000, b: 0.015, type: "suv", color: "#43a047" },
      { id: "g4", price: 700000, b: 0.02, type: "sedan", color: "#1e88e5" },
      { id: "g5", price: 1500000, b: 0.03, type: "suv", color: "#212121" },
      { id: "g6", price: 3000000, b: 0.04, type: "coupe", color: "#e53935" },
      { id: "g7", price: 6000000, b: 0.05, type: "sedan", color: "#37474f" },
      { id: "g8", price: 12000000, b: 0.06, type: "limo", color: "#111827" },
      { id: "g9", price: 25000000, b: 0.08, type: "coupe", color: "#8e24aa" },
      { id: "g10", price: 50000000, b: 0.1, type: "limo", color: "#d4af37" },
    ],
    byId(id) { return this.CARS.find((c) => c.id === id) || LUXE.CARS.find((c) => c.id === id) || null; },
    upCost(c, lv) { return Math.min(1e300, Math.round(c.price * (lv === 1 ? 0.5 : lv === 2 ? 1 : Math.pow(1.6, lv - 2)))); }, // price to go from level lv to lv + 1
    bonus(s) {
      const o = (s.garage && s.garage.own) || {}; let b = 0;
      for (const c of this.CARS) if (o[c.id]) b += c.b * this.mult(o[c.id]);
      for (const c of LUXE.CARS) if (o[c.id]) b += c.b * this.mult(o[c.id]);
      for (const m of LUXE.MODELS) if (m.cols.every((_, j) => o[m.id + "c" + (j + 1)])) b += LUXE.SET; // all paints of one model
      return Math.min(this.CAP, b);
    },
  };
  // 🚘 Luxury collection (photos): 6 invented models x 4 paints, bought with dates. A copy in another paint is another car; owning all 4 paints of a model
  // gives a small set bonus (still inside the garage cap) and all 24 give the Grand Collector title with a one-time dates gift (never counted for ranking or level).
  const LUXE = {
    SET: 0.01, CROWN: 200000000, MAX_OPEN: 10, MIN: { dates: 1000, coins: 1000, jry: 1 }, MAX: { dates: 1e12, coins: 1e12, jry: 1e8 }, CURS: ["dates", "coins", "jry", "pi"], 
    MODELS: [
      { id: "m1", img: "urus", price: 10000000, b: 0.02, cols: ["solar", "orange", "green", "violet"] },
      { id: "m2", img: "g63", price: 20000000, b: 0.025, cols: ["ivory", "forest", "crimson", "azure"] },
      { id: "m3", img: "porsche", price: 35000000, b: 0.03, cols: ["ruby", "cobalt", "emerald", "gold"] },
      { id: "m4", img: "bentley", price: 55000000, b: 0.035, cols: ["sapphire", "emerald", "crimson", "amber"] },
      { id: "m5", img: "rangerover", price: 75000000, b: 0.04, cols: ["slate", "forest", "midnight", "burgundy"] },
      { id: "m6", img: "phantom", price: 100000000, b: 0.05, cols: ["onyx", "royal", "emerald", "burgundy"] },
    ],
    CARS: [],
    photo(id) { const c = this.CARS.find((x) => x.id === id); return c ? "cars/" + c.img + "-" + c.col + ".webp" : null; },
  };
  for (const m of LUXE.MODELS) m.cols.forEach((col, j) => LUXE.CARS.push({ id: m.id + "c" + (j + 1), model: m.id, img: m.img, col, price: m.price, b: j ? Math.round(m.b * 500) / 1000 : m.b, luxe: true }));
  // 🏎️ Collector cars: cards sold for Pi (fixed contents, numbered, limited, Kombat profit perk). Invented brands, no real car makers.
  const CARS = {
    TIERS: [
      { n: 1, price: 3, max: 5000, perk: 0.02, type: "hatch", color: "#fb8c00" },
      { n: 2, price: 5, max: 5000, perk: 0.03, type: "sedan", color: "#1e88e5" },
      { n: 3, price: 8, max: 3000, perk: 0.04, type: "suv", color: "#2e7d32" },
      { n: 4, price: 12, max: 3000, perk: 0.05, type: "coupe", color: "#e53935" },
      { n: 5, price: 18, max: 2000, perk: 0.06, type: "sedan", color: "#455a64" },
      { n: 6, price: 25, max: 1000, perk: 0.08, type: "suv", color: "#111827" },
      { n: 7, price: 40, max: 500, perk: 0.1, type: "coupe", color: "#8e24aa" },
      { n: 8, price: 60, max: 300, perk: 0.13, type: "limo", color: "#0d47a1" },
      { n: 9, price: 80, max: 100, perk: 0.16, type: "coupe", color: "#f9a825" },
      { n: 10, price: 100, max: 50, perk: 0.2, type: "limo", color: "#d4af37" },
    ],
    PHOTO: ["m1c2", "m2c2", "m3c2", "m4c2", "m1c3", "m5c2", "m2c3", "m5c3", "m6c2", "m6c1"], // picture of each collector card (cards n1..n10)
    of(n) { return this.TIERS.find((t) => t.n === n) || null; },
    bundle(n) { const t = this.of(n); return { dates: t.price * 500, jry: t.price * 2, spins: Math.floor(t.price / 10) + 1 }; }, // fixed, shown before buying
  };

  // 📦 Black Boxes: bought with 1-10 Pi. The contents are fixed for each box (nothing is random), a numbered card (up to 1,000,000 copies) comes with it.
  const BBOX = {
    MAX: 1000000, BURN: 0.2, // burning a card pays back 20% of the box's dates
    TIERS: [
      { p: 1, dates: 1500, coins: 100000, jry: 5, spins: 1, camel: 0, mult: 0, vipc: 0 },
      { p: 2, dates: 3500, coins: 250000, jry: 12, spins: 2, camel: 0, mult: 0, vipc: 0 },
      { p: 3, dates: 6500, coins: 500000, jry: 22, spins: 3, camel: 0, mult: 0, vipc: 0 },
      { p: 4, dates: 11000, coins: 900000, jry: 40, spins: 3, camel: 1, mult: 0, vipc: 0 },
      { p: 5, dates: 17000, coins: 1500000, jry: 70, spins: 4, camel: 2, mult: 3, vipc: 0 },
      { p: 6, dates: 26000, coins: 2400000, jry: 110, spins: 4, camel: 2, mult: 5, vipc: 1 },
      { p: 7, dates: 38000, coins: 3600000, jry: 170, spins: 5, camel: 3, mult: 7, vipc: 2 },
      { p: 8, dates: 55000, coins: 5200000, jry: 250, spins: 6, camel: 3, mult: 10, vipc: 3 },
      { p: 9, dates: 78000, coins: 7500000, jry: 380, spins: 7, camel: 3, mult: 15, vipc: 5 },
      { p: 10, dates: 110000, coins: 11000000, jry: 550, spins: 8, camel: 3, mult: 20, vipc: 7 },
    ], // camel: 1 rare, 2 epic, 3 legendary; mult: days of x2; vipc: days of the VIP Club
    of(p) { return this.TIERS.find((x) => x.p === p) || null; },
  };

  // 🏆 Seasons: 4 weeks. Season points (SP) are summed from the weekly results of every game.
  const SEASON = {
    DAYS: 28,
    id(now) { return Math.floor((weekId(now) - 4 * 86400000) / (28 * 86400000)); },
    start(id) { return id * 28 * 86400000 + 4 * 86400000; },
    TIERS: [
      { sp: 50, dates: 2000 }, { sp: 150, jry: 20, spins: 1 }, { sp: 400, dates: 10000 }, { sp: 900, jry: 50 },
      { sp: 1800, dates: 30000, spins: 2 }, { sp: 3500, jry: 100 }, { sp: 6000, dates: 80000 }, { sp: 10000, jry: 300, spins: 3 },
    ],
    PRIZES: [1000, 600, 400, 150, 150, 150, 150, 150, 150, 150], // extra JRY points for the top 10 of the general ranking
    DIVS: ["bronze", "silver", "gold", "diamond", "champion"], ZONE: 0.2, MIN_ZONE: 5, // top 20% go up, bottom 20% go down (only when a division has 5+ active players)
    reward(o, d) { return o === "up" ? { dates: 5000 * (d + 1), jry: 20 * (d + 1) } : o === "stay" ? { dates: 500 * (d + 1), jry: 0 } : { dates: 200, jry: 0 }; },
  };

  // 🔥 Daily login streak and achievements (checked and paid by the server only)
  const STREAK7 = { DATES: [100, 150, 200, 300, 400, 500, 1000], JRY7: 20, SPINS7: 1, LOYAL_STEP: 10, LOYAL_MAX: 100 };
  // loyalty bonus on the dates: +10% for every full week of the streak, up to +100%
  const loyalPct = (n) => Math.min(STREAK7.LOYAL_MAX, Math.floor(Math.max(0, n - 1) / 7) * STREAK7.LOYAL_STEP);
  const ACH = [
    { id: "lv5", e: "🌱", t: (f) => f.level >= 5 }, { id: "lv10", e: "🌴", t: (f) => f.level >= 10 }, { id: "lv20", e: "👑", t: (f) => f.level >= 20 },
    { id: "merge1", e: "🐎", t: (f) => f.merges >= 1 }, { id: "merge50", e: "🐴", t: (f) => f.merges >= 50 }, { id: "mbest5", e: "🦄", t: (f) => f.mbest >= 5 }, { id: "mbest10", e: "🐉", t: (f) => f.mbest >= 10 },
    { id: "palm5", e: "🌴", t: (f) => f.palm >= 5 }, { id: "palm20", e: "🌟", t: (f) => f.palm >= 20 },
    { id: "camels5", e: "🐪", t: (f) => f.camels >= 5 }, { id: "legend", e: "🐫", t: (f) => f.legend },
    { id: "streak3", e: "🔥", t: (f) => f.streak >= 3 }, { id: "streak7", e: "🔥", t: (f) => f.streak >= 7 }, { id: "streak30", e: "🏅", t: (f) => f.streak >= 30 },
    { id: "house", e: "🏛️", t: (f) => f.house }, { id: "supporter", e: "💛", t: (f) => f.supporter },
  ].map((a) => ({ ...a, jry: 10 }));
  const achFacts = (s, x) => ({ level: LV.level(s.xp || 0), merges: (s.merge && s.merge.merges) || 0, mbest: (s.merge && s.merge.best) || 1, palm: (s.palm && s.palm.lv) || 0, camels: (s.animals || []).length, legend: (s.animals || []).some((a) => a.rarity === 3), streak: x.streak || 0, house: !!x.house, supporter: !!x.supporter });

  // 🐎 Horse Merge: two equal horses make the next level, with no maximum level. Lives inside the main state (uses the same dates).
  const MG = {
    CELLS: 20, STORE_H: 6, BASE: 30, SELL: 15,
    ICONS: ["🐴", "🐎", "🏇", "🦄", "🐪", "🐫", "🦓", "🦌", "🐉", "🔥", "⭐", "🌌"], // levels 1-12, then ♾️
    icon(l) { return l <= 12 ? this.ICONS[l - 1] : "♾️"; },
    rate(l) { return Math.round(6 * Math.pow(1.8, l - 1)); },                  // dates per hour
    cost(best) { return Math.round(this.BASE * Math.pow(1.25, Math.max(0, best - 1))); }, // price of a level-1 horse
    value(l) { return Math.pow(2, l - 1); },                                    // ranking points of a horse of that level
    sellPrice(l) { return this.SELL * Math.pow(2, l - 1); },
    milestone(l) { return l >= 5 && l % 5 === 0; },                             // JRY points: level x 2 (+1 spin)
    reward(l) { return { jry: l * 2, spins: 1 }; },
    weekPrize(p) { const b = p === 1 ? [20000, 200] : p === 2 ? [12000, 120] : p === 3 ? [8000, 80] : p <= 10 ? [3000, 30] : p <= 30 ? [1000, 10] : p <= 100 ? [400, 0] : [0, 0]; return { dates: b[0], jry: b[1] }; },
    fresh(now) { return { grid: Array(20).fill(0), best: 1, merges: 0, at: now, wk: { id: weekId(now), n: 0 } }; },
    perHour(m) { return m.grid.reduce((a, l) => a + (l ? this.rate(l) : 0), 0); },
    ready(m, now) { return Math.floor(this.perHour(m) * Math.min(Math.max(0, now - m.at), this.STORE_H * 3600e3) / 3600e3); },
  };

  function addAnimal(s, rarity, now, from) {
    const a = { id: s.nextAnimal++, rarity, born: now, lastCollect: now, lastBred: 0, from: from || "market" };
    s.animals.push(a);
    return a;
  }
  // Dates waiting to be collected from one camel
  function animalReady(a, now) {
    const hours = Math.min(now - a.lastCollect, A.STORE_HOURS * 3600000) / 3600000;
    return Math.floor(RARITY[a.rarity].rate * A.lvMult(a.lv) * hours);
  }
  const maxAnimals = (tier) => TIERS[tier || 0].camels;

  const seedById = (id) => SEEDS.find((x) => x.id === id);
  const stakeById = (id) => STAKES.find((x) => x.id === id);
  // Daily oasis events: the same for everyone, a new one each day (UTC)
  const EVENTS = [
    { id: "calm", e: "☀️" },
    { id: "rain", e: "🌧️", grow: 0.5 },      // crops planted today grow twice as fast
    { id: "market", e: "🛍️", orders: 1.5 },  // city orders pay +50%
    { id: "festival", e: "🐪", camels: 1.5 }, // camels give +50%
    { id: "harvest", e: "🌴", yield: 1.25 },  // harvests give +25%
  ];
  const eventOf = (t) => {
    const d = dayId(t);
    let x = (d * 2654435761) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822507) >>> 0; x ^= x >>> 13;
    return EVENTS[(x >>> 0) % EVENTS.length];
  };
  const readyAt = (p) => p.plantedAt + seedById(p.seed).time * 1000 * (p.g || 1);

  // Applies one action. Returns { s, msg } where msg = { key, vars } for the UI.
  // ctx: { now, tier (index in TIERS), adVerified, rand }
  function apply(state, a, ctx) {
    const now = ctx.now;
    const rand = ctx.rand || Math.random;
    const tier = ctx.tier || 0, perks = TIERS[tier];
    const mult = Math.max(1, Number(ctx.mult) || 1);
    const s = normalize(JSON.parse(JSON.stringify(state)), now);
    a = a || {};
    EV_NOW = now;
    tickCity(s, now, rand);
    // Jerry Kombat actions (kombat-logic.js)
    if (typeof a.type === "string" && /^k[A-Z]/.test(a.type) && root.KombatLogic) return root.KombatLogic.applyTo(s, a, { now, rand, boost: perks.boost + (ctx.hold || 0), member: perks.boost > 0, cityLevel, refs: ctx.refs || 0, adVerified: !!ctx.adVerified }, fail);
    switch (a.type) {
      case "pTap": {
        const p = s.palm, max = P.maxEnergy(p.lv, p.ec);
        const want = int(a.n);
        if (!(want >= 1)) fail("badAction");
        const e = palmEnergy(p, now);
        if (e <= 0) fail("noEnergy");
        // no faster than 10 hits a second, whatever the phone sends
        const fastest = Math.max(1, Math.floor((now - (p.tapAt || 0)) / 100));
        const k = Math.min(want, P.MAX_BATCH, e, fastest);
        const rms = P.regenMs(p.rg), gained = Math.floor(Math.max(0, now - p.eAt) / rms);
        p.eAt = e >= max ? now : p.eAt + gained * rms;
        p.energy = e - k; p.tapAt = now;
        if (p.energy < max && e >= max) p.eAt = now;
        let got = 0, gold = 0;
        for (let i = 0; i < k; i++) {
          p.hits++;
          const crit = p.hits % P.CRIT_EVERY === 0;
          if (crit) gold++;
          got += P.perHit(p.lv, p.pb) * (crit ? P.CRIT : 1);
        }
        earn(s, got, Math.floor(got * (perks.boost + mult - 1 + GARAGE.bonus(s))));
        track(s, "tap", k);
        if (gold) track(s, "golden", gold);
        return { s, msg: { key: "t.palmHit", vars: { n: got } }, palm: { hits: k, got, gold } };
      }
      case "pUp": {
        const p = s.palm;
        if (p.lv >= P.MAX_LV) fail("badAction");
        const c = P.upCost(p.lv);
        if (s.dates < c) fail("notEnough");
        s.dates -= c; p.lv++;
        return { s, msg: { key: "t.palmUp", vars: { n: p.lv } } };
      }
      case "gBuy": {
        const c = GARAGE.byId(String(a.id));
        if (!c || s.garage.own[c.id]) fail("badAction");
        if (s.dates < c.price) fail("notEnough");
        s.dates -= c.price; s.garage.own[c.id] = 1;
        return { s, msg: { key: "t.gBuy", vars: { n: c.price } } };
      }
      case "gCrown": {
        if (s.garage.crown || !LUXE.CARS.every((c) => s.garage.own[c.id])) fail("badAction");
        s.garage.crown = 1; s.dates += LUXE.CROWN;
        return { s, msg: { key: "t.gCrown", vars: { n: LUXE.CROWN } } };
      }
      case "gUp": {
        const c = GARAGE.byId(String(a.id)), lv = c && s.garage.own[c.id];
        if (!c || !lv || lv >= GARAGE.MAXLV || (s.garage.sale && s.garage.sale[c.id])) fail("badAction");
        const cost = GARAGE.upCost(c, lv);
        if (s.dates < cost) fail("notEnough");
        s.dates -= cost; s.garage.own[c.id] = lv + 1;
        return { s, msg: { key: "t.gUp", vars: { n: lv + 1 } } };
      }
      case "mgBuy": {
        const m = s.merge, i = m.grid.indexOf(0);
        if (i < 0) fail("mg.full");
        const c = MG.cost(m.best);
        if (s.dates < c) fail("notEnough");
        if (MG.ready(m, now) > 0) earn(s, MG.ready(m, now)); m.at = now;
        s.dates -= c; m.grid[i] = 1;
        return { s, msg: { key: "t.mgBuy", vars: { c } } };
      }
      case "mgDrop": {
        const m = s.merge, f = int(a.from), t = int(a.to);
        if (!(f >= 0 && f < 20 && t >= 0 && t < 20) || f === t || !m.grid[f]) fail("badAction");
        if (MG.ready(m, now) > 0) { earn(s, MG.ready(m, now)); } m.at = now; // collect first so rates change cleanly
        const a1 = m.grid[f], b1 = m.grid[t];
        if (b1 === a1) {
          m.grid[t] = a1 + 1; m.grid[f] = 0; m.merges++; m.wk.n += MG.value(a1 + 1);
          if (a1 + 1 > m.best) m.best = a1 + 1;
          track(s, "merge", 1);
          return { s, msg: { key: "t.mgMerge", vars: { n: a1 + 1 } } };
        }
        m.grid[t] = a1; m.grid[f] = b1;
        return { s, msg: { key: "t.mgMove" } };
      }
      case "mgSell": {
        const m = s.merge, i = int(a.cell);
        if (!(i >= 0 && i < 20) || !m.grid[i]) fail("badAction");
        if (MG.ready(m, now) > 0) earn(s, MG.ready(m, now)); m.at = now;
        const v = MG.sellPrice(m.grid[i]); m.grid[i] = 0; s.dates += v;
        return { s, msg: { key: "t.mgSell", vars: { v } } };
      }
      case "mgCollect": {
        const m = s.merge, n = MG.ready(m, now);
        if (n < 1) fail("nothingYet");
        earn(s, n); m.at = now;
        return { s, msg: { key: "t.mgCollect", vars: { n } } };
      }
      case "plant": {
        const i = int(a.plot), seed = seedById(a.seed);
        if (!(i >= 0 && i < C.PLOTS) || !seed) fail("badAction");
        if (s.plots[i]) fail("badAction");
        if (s.dates < seed.cost) fail("notEnough");
        s.dates -= seed.cost;
        const ev = eventOf(now);
        s.plots[i] = ev.grow ? { seed: seed.id, plantedAt: now, g: ev.grow } : { seed: seed.id, plantedAt: now };
        track(s, "plant", 1);
        return { s, msg: { key: "t.planted", vars: { seed: seed.id } } };
      }
      case "harvest": {
        const i = int(a.plot), p = s.plots[i];
        if (!p) fail("badAction");
        if (readyAt(p) > now) fail("notReady");
        const seed = seedById(p.seed);
        s.plots[i] = null;
        const got = Math.floor(seed.yield * (eventOf(now).yield || 1));
        earn(s, got);
        track(s, "harvest", 1);
        return { s, msg: { key: "t.harvested", vars: { n: got } } };
      }
      case "speedup": {
        const i = int(a.plot), p = s.plots[i];
        if (!p || tier > 0 || !ctx.adVerified) fail("badAction");
        if ((readyAt(p) - now) / 1000 <= C.AD_MIN_LEFT) fail("badAction");
        p.plantedAt = now - seedById(p.seed).time * 1000 * (p.g || 1);
        return { s, msg: { key: "t.adDone" } };
      }
      case "stake": {
        const o = stakeById(a.opt), amt = int(a.amount);
        if (!o || !(amt >= C.MIN_STAKE)) fail("minStake", { n: C.MIN_STAKE });
        if (!ctx.owner && amt > STAKECAP.cap(s)) fail("stakeCap", { n: STAKECAP.cap(s) });
        if (amt > s.dates) fail("notEnough");
        if (s.stakes.length >= perks.slots + (s.xs || 0)) fail(tier ? "slotsFull" : "slotsFullFree");
        if (!s.sg) { // players who bought slots before the allowance (s.sg) are only limited by their slots, as before
          const sdT = STAKEDAY.today(s, now);
          if (sdT.used >= STAKEDAY.FREE && sdT.bank < 1) fail("stakeDayLimit", { n: STAKEDAY.FREE });
          s.sd = { day: Math.floor(now / 86400000), used: sdT.used + 1, bank: sdT.used >= STAKEDAY.FREE ? sdT.bank - 1 : sdT.bank };
        }
        const base = Math.floor(amt * o.rate);
        const profit = Math.floor(amt * o.rate * (1 + perks.boost));
        s.dates -= amt;
        s.stakes.push({ amt, profit, base, opt: o.id, end: now + o.secs * 1000 });
        track(s, "stake", 1);
        return { s, msg: { key: "t.staked", vars: { a: amt, b: amt + profit } } };
      }
      case "claim": {
        const i = int(a.index), st = s.stakes[i];
        if (!st) fail("badAction");
        if (st.end > now) fail("notReady");
        s.stakes.splice(i, 1);
        s.dates += st.amt; // the locked amount itself doesn't count toward the score
        const base = st.base == null ? st.profit : Math.min(st.base, st.profit);
        earn(s, base, st.profit - base);
        if (st.opt === "w1") {
          if (s.animals.length < maxAnimals(tier) && rand() < A.STAKE_CAMEL_CHANCE) {
            addAnimal(s, 1, now, "stake");
            return { s, msg: { key: "t.returnedCamel", vars: { n: st.amt + st.profit } } };
          }
          s.rare++;
        }
        return { s, msg: { key: "t.returned", vars: { n: st.amt + st.profit } } };
      }
      case "daily": {
        if (s.lastDaily === dayId(now)) fail("dailyDone");
        s.lastDaily = dayId(now);
        const n = C.DAILY * perks.daily;
        earn(s, C.DAILY, n - C.DAILY + Math.floor(C.DAILY * GARAGE.bonus(s)));
        return { s, msg: { key: "t.daily", vars: { n } } };
      }
      case "buyCamel": {
        if (s.animals.length >= maxAnimals(tier)) fail(tier ? "herdFull" : "herdFullFree");
        if (s.dates < A.BUY_COST) fail("notEnough");
        s.dates -= A.BUY_COST;
        addAnimal(s, 0, now, "market");
        return { s, msg: { key: "t.camelBought" } };
      }
      case "collect": {
        // Only the first camels (the free herd size) count toward the ranking
        let total = 0, scored = 0;
        s.animals.forEach((an, i) => {
          const n = Math.floor(animalReady(an, now) * (eventOf(now).camels || 1));
          if (n > 0) { total += n; if (i < TIERS[0].camels) scored += n; an.lastCollect = now; }
        });
        if (!total) fail("notReady");
        earn(s, scored, total - scored + Math.floor(total * (mult - 1)) + Math.floor(total * GARAGE.bonus(s)));
        track(s, "collect", 1);
        return { s, msg: { key: "t.collected", vars: { n: total } } };
      }
      case "breed": {
        const pa = s.animals.find((x) => x.id === int(a.a)), pb = s.animals.find((x) => x.id === int(a.b));
        if (!pa || !pb || pa === pb) fail("badAction");
        for (const x of [pa, pb]) if (x.lastBred && now - x.lastBred < A.BREED_COOLDOWN * 1000) fail("camelTired");
        if (s.animals.length >= maxAnimals(tier)) fail(tier ? "herdFull" : "herdFullFree");
        if (s.dates < A.BREED_COST) fail("notEnough");
        s.dates -= A.BREED_COST;
        pa.lastBred = pb.lastBred = now;
        let r = Math.min(pa.rarity, pb.rarity, A.MAX_BRED_RARITY);
        if (r < A.MAX_BRED_RARITY && rand() < A.UPGRADE_CHANCE) r++;
        const baby = addAnimal(s, r, now, "bred");
        track(s, "breed", 1);
        return { s, msg: { key: "t.babyCamel", vars: { r: RARITY[baby.rarity].id } } };
      }
      case "camelMerge": {
        const pa = s.animals.find((x) => x.id === int(a.a)), pb = s.animals.find((x) => x.id === int(a.b));
        if (!pa || !pb || pa === pb || pa.rarity !== pb.rarity || (pa.lv || 1) !== (pb.lv || 1)) fail("badAction");
        const lv = pa.lv || 1, cost = A.MERGE_COST * lv;
        if (s.dates < cost) fail("notEnough");
        s.dates -= cost;
        pa.lv = lv + 1; pa.lastCollect = Math.min(pa.lastCollect, pb.lastCollect);
        s.animals.splice(s.animals.indexOf(pb), 1);
        track(s, "breed", 1);
        return { s, msg: { key: "t.camelMerged", vars: { n: pa.lv } } };
      }
      case "mission": {
        const i = int(a.index), m = s.missions.list[i];
        if (!m || m.c) fail("badAction");
        if (m.p < m.n) fail("missionNotDone");
        m.c = true;
        const bonus = Math.floor(m.r * perks.boost);
        earn(s, m.r, bonus);
        track(s, "mission", 1);
        if (s.missions.list.every((x) => x.c) && !s.missions.done) {
          s.missions.done = true;
          s.missions.streak++;
          const sb = Math.min(s.missions.streak, STREAK.MAX) * STREAK.BONUS, sbb = Math.floor(sb * perks.boost);
          earn(s, sb, sbb);
          return { s, msg: { key: "t.streakBonus", vars: { n: m.r + bonus + sb + sbb, s: s.missions.streak } } };
        }
        return { s, msg: { key: "t.missionDone", vars: { n: m.r + bonus } } };
      }
      // ---------- Oasis City ----------
      case "cityTick":
        return { s, msg: null };
      case "cityBuild": {
        const city = s.city, i = int(a.tile), def = buildingById(a.b);
        if (!(i >= 0 && i < CITY.TILES) || !def || city.tiles[i]) fail("badAction");
        if (def.unlock > cityLevel(city.xp)) fail("cityLocked", { n: def.unlock });
        if (s.dates < def.cost[0]) fail("notEnough");
        settleTax(city, now);
        s.dates -= def.cost[0];
        city.tiles[i] = def.kind === "work" ? { b: def.id, lvl: 1, job: null } : { b: def.id, lvl: 1 };
        const up = addXp(city, 5);
        track(s, "build", 1);
        return { s, msg: up ? { key: "t.levelUp", vars: { n: cityLevel(city.xp) } } : { key: "t.built", vars: { bld: def.id } } };
      }
      case "cityUpgrade": {
        const city = s.city, i = int(a.tile), t = city.tiles[i];
        if (!t) fail("badAction");
        const def = buildingById(t.b);
        if (def.unlock > cityLevel(city.xp)) fail("cityLocked", { n: def.unlock });
        const price = lvlCost(def, t.lvl);
        if (s.dates < price) fail("notEnough");
        settleTax(city, now);
        s.dates -= price;
        t.lvl++;
        const up = addXp(city, 8);
        track(s, "build", 1);
        return { s, msg: up ? { key: "t.levelUp", vars: { n: cityLevel(city.xp) } } : { key: "t.upgraded", vars: { bld: def.id, n: t.lvl } } };
      }
      case "cityDemolish": {
        const city = s.city, i = int(a.tile), t = city.tiles[i];
        if (!t) fail("badAction");
        if (t.job) fail("cityBusy");
        const def = buildingById(t.b);
        const spent = spentOn(def, t.lvl);
        settleTax(city, now);
        city.tiles[i] = null;
        const refund = Math.floor(spent * CITY.SELL_REFUND);
        s.dates += refund; // a refund of what you already paid: not an earning, so no score
        return { s, msg: { key: "t.demolished", vars: { n: refund } } };
      }
      case "cityCraft": {
        const city = s.city, i = int(a.tile), t = city.tiles[i];
        if (!t) fail("badAction");
        const def = buildingById(t.b);
        if (def.kind !== "work") fail("badAction");
        if (t.job) fail("cityBusy");
        const qty = a.qty === undefined ? 1 : int(a.qty);
        if (!(qty >= 1 && qty <= CITY.MAX_QTY)) fail("badAction");
        const cap = goodCap(cityLevel(city.xp));
        if ((city.goods[def.good] || 0) + qty > cap) fail("warehouseFull", { n: cap });
        const price = def.craftCost * qty;
        if (s.dates < price) fail("notEnough");
        s.dates -= price;
        t.job = { g: def.good, qty, end: now + jobMs(def, t.lvl, qty) };
        track(s, "craft", qty);
        return { s, msg: { key: "t.crafting", vars: { good: def.good, n: qty } } };
      }
      case "cityCollect":
      case "cityCollectAll": {
        const city = s.city;
        const idx = a.type === "cityCollect" ? [int(a.tile)] : city.tiles.map((_, k) => k);
        let got = 0, xp = 0;
        for (const i of idx) {
          const t = city.tiles[i];
          if (!t || !t.job || t.job.end > now) continue;
          city.goods[t.job.g] = (city.goods[t.job.g] || 0) + t.job.qty;
          got += t.job.qty; xp += 2 * t.job.qty;
          t.job = null;
        }
        if (!got) fail("notReady");
        const up = addXp(city, xp);
        return { s, msg: up ? { key: "t.levelUp", vars: { n: cityLevel(city.xp) } } : { key: "t.goodsCollected", vars: { n: got } } };
      }
      case "cityTax": {
        const city = s.city;
        settleTax(city, now);
        const base = Math.floor(city.taxStore);
        if (base < 1) fail("notReady");
        city.taxStore -= base;
        const bonus = Math.floor(base * perks.boost);
        earn(s, base, bonus);
        return { s, msg: { key: "t.taxCollected", vars: { n: base + bonus } } };
      }
      case "cityDeliver": {
        const city = s.city, i = int(a.slot), o = city.orders[i];
        if (!o || !o.need) fail("badAction");
        for (const g in o.need) if ((city.goods[g] || 0) < o.need[g]) fail("cityMissing");
        for (const g in o.need) city.goods[g] -= o.need[g];
        const reward = Math.floor(o.reward * (eventOf(now).orders || 1));
        const bonus = Math.floor(reward * (perks.boost + mult - 1));
        earn(s, reward, bonus);
        city.orders[i] = { wait: now + CITY.ORDER_COOLDOWN * 1000 };
        track(s, "deliver", 1);
        const up = addXp(city, o.xp);
        return { s, msg: up ? { key: "t.levelUp", vars: { n: cityLevel(city.xp) } } : { key: "t.orderDone", vars: { n: reward + bonus } } };
      }
      default:
        fail("badAction");
    }
  }

  // Date shop: 5000 dates per 1 Pi (prices owned by the server)
  const PACKS = [
    { id: "d5k", price: 1, dates: 5000 },
    { id: "d10k", price: 2, dates: 10000 },
    { id: "d25k", price: 5, dates: 25000 },
  ];
  // Level-up packs: dates + Kombat coins (+ wheel spins, JRY, a legendary camel for the biggest).
  // Bought points never count toward the weekly rankings.
  const LEVEL_PACKS = [
    { id: "l1", e: "🥉", price: 1, dates: 10000, coins: 200000, spins: 3 },
    { id: "l5", e: "🥈", price: 5, dates: 60000, coins: 1200000, spins: 10 },
    { id: "l20", e: "🥇", price: 20, dates: 250000, coins: 5000000, jry: 1000, spins: 25 },
    { id: "l100", e: "👑", price: 100, dates: 1400000, coins: 30000000, jry: 6000, spins: 100, camel: 3 },
  ];
  // Royal cards: 4 tiers × 500 numbered copies, bought with Pi. Every copy is unique (its number
  // and its signature perk), and the buyer sees exactly which copy and perks they get before paying:
  // nothing is left to chance. Perks: Kombat profit, Derby races, a daily gift. Holders compete
  // in the Grand Royal Final (skill, not luck): it opens once all 2,000 copies are sold and lasts
  // FINAL_DAYS; the 10 holders who earn the most Kombat coins in it share the prizes (1 billion for #1).
  const ROYAL = {
    MAX: 500,
    TIERS: [
      { id: "r10", e: "🥉", price: 10, boost: 0.05, races: 1, gift: { dates: 300, coins: 20000, jry: 2 }, color: "#c98a4b" },
      { id: "r25", e: "🥈", price: 25, boost: 0.1, races: 2, gift: { dates: 800, coins: 60000, jry: 5 }, color: "#9aa7b8" },
      { id: "r50", e: "🥇", price: 50, boost: 0.18, races: 3, gift: { dates: 1800, coins: 150000, jry: 12 }, color: "#e2a918" },
      { id: "r100", e: "💎", price: 100, boost: 0.3, races: 5, gift: { dates: 4000, coins: 400000, jry: 30 }, color: "#7c5cff" },
      // Premium cards: bigger perks and daily gifts (in-game only). They do not delay the Grand Final.
      { id: "r500", e: "🔮", price: 500, boost: 0.8, races: 10, gift: { dates: 30000, coins: 3000000, jry: 250 }, color: "#d6336c", premium: true },
      { id: "r1000", e: "👑", price: 1000, boost: 1.6, races: 15, gift: { dates: 80000, coins: 8000000, jry: 600 }, color: "#0ca678", premium: true },
      { id: "r5000", e: "🌟", price: 5000, boost: 6, races: 25, gift: { dates: 600000, coins: 60000000, jry: 4000 }, color: "#111827", premium: true },
    ],
    RESALE_TAX: 0.1, RESALE_MIN: 1, RESALE_MAX: 100000, // owners may resell a card; the app keeps 10% of the price
    FINAL_TIERS: ["r10", "r25", "r50", "r100"],          // the Grand Final opens when these 4 sell out (2,000 cards)
    // One signature perk per copy, all of similar value
    SIGS: [
      { id: "moon", e: "🌙", spins: 1 },          // +1 wheel spin with the daily gift
      { id: "sun", e: "☀️", dates: 0.5 },         // +50% dates in the daily gift
      { id: "wind", e: "🌪️", races: 1 },          // +1 Derby race a day
      { id: "caravan", e: "🐪", boost: 0.03 },    // +3% Kombat profit
      { id: "spring", e: "💧", feed: 1 },         // +1 golden feed with the daily gift
      { id: "flame", e: "🔥", coins: 0.5 },       // +50% coins in the daily gift
      { id: "gem", e: "💠", jry: 1 },             // +100% JRY in the daily gift
    ],
    BOOST_MAX: 8,
    PRIZES: [1e9, 3e8, 1e8, 2e7, 2e7, 2e7, 2e7, 2e7, 2e7, 2e7], // Grand Royal Final, Kombat coins
    FINAL_DAYS: 30,
  };
  ROYAL.tierById = (id) => ROYAL.TIERS.find((x) => x.id === id) || null;
  ROYAL.priceOf = (tid) => (ROYAL.tierById(tid) || {}).price;
  // The signature of copy #ed of a tier: fixed for ever, the same on every phone
  ROYAL.sigOf = (tid, ed) => { let h = 2166136261; for (const c of tid + ":" + ed) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return ROYAL.SIGS[h % ROYAL.SIGS.length]; };
  // Month id (UTC): 202611 for November 2026
  ROYAL.monthId = (t) => { const d = new Date(t); return d.getUTCFullYear() * 100 + d.getUTCMonth() + 1; };
  ROYAL.monthStart = (m) => Date.UTC(Math.floor(m / 100), (m % 100) - 1, 1);
  ROYAL.prevMonth = (m) => (m % 100 === 1 ? (Math.floor(m / 100) - 1) * 100 + 12 : m - 1);
  // Daily gift of one card (with its signature)
  ROYAL.giftOf = (tid, ed) => {
    const t = ROYAL.tierById(tid), s = ROYAL.sigOf(tid, ed), g = t.gift;
    return { dates: Math.round(g.dates * (1 + (s.dates || 0))), coins: Math.round(g.coins * (1 + (s.coins || 0))), jry: Math.round(g.jry * (1 + (s.jry || 0))), spins: s.spins || 0, feed: s.feed || 0 };
  };
  // Founding supporters: support the development of the games. A thank-you, not an investment:
  // no return and no profit, only in-game rewards and a lasting badge on the honor wall.
  const SUPPORTER = [
    { id: "s10", lvl: 1, e: "💚", price: 10, jry: 2000, camel: 1 },
    { id: "s50", lvl: 2, e: "💙", price: 50, jry: 12000, camel: 2 },
    { id: "s200", lvl: 3, e: "💎", price: 200, jry: 60000, camel: 3 },
  ];
  // Jerry Development services: we build Pi apps for clients. Prices start "from" these amounts;
  // the client sends a request and the owner answers (no payment on this page).
  const SERVICES = {
    PACKS: [
      { id: "site", e: "🌱", from: 10000, weeks: "2" },
      { id: "game", e: "🎮", from: 50000, weeks: "3-4" },
      { id: "custom", e: "🛠️", from: 100000, weeks: "" },
      { id: "care", e: "🔧", from: 3000, monthly: true },
    ],
    NAME: 60, IDEA: 1000, BUDGET: 120, CONTACT: 120, OPEN: 3,
    STATUS: ["new", "talking", "done", "closed"],
  };
  // Free support (any whole amount from 1 Pi): per Pi 100 JRY + 1,000 dates, a 🤍 badge, and once a
  // month the surprise of the month. The surprise is the same for every supporter of that month
  // (nothing random), it only changes from month to month.
  const SUPPORT_FREE = {
    MIN: 1, MAX: 10000, JRY: 100, DATES: 1000,
    SURPRISES: [
      { id: "camel", e: "🐪", camel: 1 },        // a rare camel
      { id: "spins", e: "🎡", spins: 5 },        // 5 wheel spins
      { id: "feed", e: "🌾", feed: 10 },         // 10 golden feed for the Derby
      { id: "coins", e: "🪙", coins: 300000 },   // 300,000 Kombat coins
      { id: "jry", e: "💠", jry: 300 },          // 300 JRY
      { id: "dates", e: "🌴", dates: 20000 },    // 20,000 dates
    ],
  };
  SUPPORT_FREE.surpriseOf = (monthId) => SUPPORT_FREE.SURPRISES[monthId % SUPPORT_FREE.SURPRISES.length];
  // Points market: players sell dates / Kombat coins to each other for Pi at their own price.
  // The buyer's Pi goes to the app wallet; the seller's share shows in their sales balance and
  // can be withdrawn from MIN_WITHDRAW Pi. TAX is kept by the app on every sale.
  const MARKET = { TAX: 0.25, MIN_WITHDRAW: 5, MIN_PI: 1, MAX_PI: 1000, MIN: { dates: 1000, coins: 20000 }, MAX_OPEN: 5, HOLD_MS: 10 * 60000 };
  // Lucky wheel: one free spin a day; SPINS more for PRICE Pi. Prizes are in-game only (never Pi).
  // t: dates | coins | jry | respin | energy | camel ; w: chance in %
  const WHEEL = { PRICE: 1, SPINS: 20, PRIZES: [
    { t: "dates", n: 100, w: 18 }, { t: "coins", n: 40000, w: 6 }, { t: "jry", n: 10, w: 8 }, { t: "dates", n: 300, w: 12 },
    { t: "coins", n: 3000, w: 18 }, { t: "camel", n: 1, w: 1 }, { t: "respin", n: 1, w: 10 }, { t: "dates", n: 1000, w: 7 },
    { t: "coins", n: 10000, w: 12 }, { t: "jry", n: 50, w: 2.5 }, { t: "energy", n: 1, w: 5 }, { t: "vipc", n: 3, w: 0.5 },
  ] };
  // Earn page: watch rewarded Pi ads for points (which can be sold on the points market).
  // DATES[i] = reward of the (i+1)th ad of the day; BONUS at the 5th and 10th ad; GAP between ads.
  // LEVELS: viewer level by lifetime ads watched (x = extra dates per ad). STREAK: days in a row
  // with STREAK_ADS ads; the streak bonus is STREAK_DATES × days (up to STREAK_MAX days).
  // AFTER: reward of every ad after the first 10 of the day (no daily limit)
  const EARN = { GAP: 45000, AFTER: 50, DATES: [50, 60, 70, 80, 100, 100, 120, 120, 150, 200], BONUS: { 5: { spins: 1 }, 10: { coins: 20000, jry: 5 } },
    LEVELS: [{ id: "bronze", n: 0, x: 0 }, { id: "silver", n: 25, x: 0.1 }, { id: "gold", n: 100, x: 0.2 }, { id: "diamond", n: 300, x: 0.35 }, { id: "legend", n: 1000, x: 0.5 }],
    STREAK_ADS: 5, STREAK_DATES: 100, STREAK_MAX: 7 };
  const earnLevel = (ads) => { let i = 0; EARN.LEVELS.forEach((l, j) => { if (ads >= l.n) i = j; }); return i; };
  // Jerry Arcade: free skill games. Dates for each game, PLAYS rewarded games per game a day.
  const ARCADE = { PLAYS: 5,
    memory: { pairs: 8, minMs: 8000, reward: (moves) => Math.max(40, 200 - Math.max(0, moves - 8) * 10) },
    catcher: { ms: 30000, maxScore: 150, reward: (score) => Math.min(300, Math.max(0, score) * 3) } };
  // Business showcase: Pi businesses pay Pi to be shown (reviewed by the owner first).
  const SPONSOR = { PLANS: [{ id: "d1", days: 1, price: 1 }, { id: "d7", days: 7, price: 5 }, { id: "d30", days: 30, price: 15 }],
    CATS: ["shop", "food", "services", "apps", "education", "travel", "other"], NAME: 40, DESC: 160 };
  // Games still in the works: each one opens when the game reaches this many players
  // Weekly ranking: 100 winners. share = part of the Pi prize pool (adds up to 100%), dates = in-game prize.
  // 🃏 Card board: place collectible cards on a board; each earns dates and board points per hour by rarity and level.
  // Two cards of the same design and level merge into one of the next level (the other copy is burned). Board dates are bonus dates (never counted for ranking or level).
  const BOARD = {
    MAXLV: 1e6, MULT: 2.5, CAP_H: 12, START_SLOTS: 6, // no real maximum: levels and slots keep growing
    DATES: { common: 40, rare: 120, epic: 400, legendary: 1400, mythic: 5000, box: 200, car: 800 }, // per hour at level 1
    PTS: { common: 1, rare: 3, epic: 8, legendary: 20, mythic: 60, box: 5, car: 12 }, // weekly ranking points per hour at level 1
    slots(accountLevel) { return this.START_SLOTS + Math.floor((accountLevel || 1) / 5); },
    rate(r, lv) { return Math.min(1e300, Math.round((this.DATES[r] || 0) * Math.pow(this.MULT, (lv || 1) - 1))); },
    pts(r, lv) { return (this.PTS[r] || 0) * (lv || 1) * (lv || 1); },
  };
  // Partner card: the top membership is no longer free; it is bought once for PARTNER_PI Pi and kept.
  const PARTNER_PI = 5;
  // Crypto support: players without Pi can send crypto to the project's own wallets and get the same in-game rewards as a Pi support of the same value.
  // USD_PER_PI is only the exchange rate the owner chose for converting a crypto amount into "Pi worth" rewards; change it here.
  const CRYPTO = {
    USD_PER_PI: 1, MAX_PENDING: 5, MIN_USD: 1, MAX_USD: 100000,
    EVM: "0xa8546C678c33B9d2277EB015072Ce0A31a90326f", BTC: "bc1pp887c7z2pp9eqf7xywstd3u9au805tp9cdrpppqqj62755asgc6sv6ajpf",
    NETS: [{ id: "bsc", addr: "EVM", name: "BNB Smart Chain (BEP20)", sym: "BNB / USDT" }, { id: "eth", addr: "EVM", name: "Ethereum (ERC20)", sym: "ETH / USDT" }, { id: "btc", addr: "BTC", name: "Bitcoin", sym: "BTC" }],
    txOk(net, tx) { return net === "btc" ? /^[0-9a-fA-F]{64}$/.test(tx) : /^0x[0-9a-fA-F]{64}$/.test(tx); },
  };
  // Pi Fireside posts: a player posts about the game in Pi's Fireside Forum and submits the post link; the owner reviews it. Approved posts pay once (in-game only)
  // and feed a weekly ranking (max one post a day).
  const FIRESIDE = {
    DATES: 1000, COINS: 5000, PER_DAY: 3, WEEK_CAP: 21, N: 50, MAX_PENDING: 3, // each valid post pays at once; up to PER_DAY a day
    REVIEW_RATE: 0.2, DAILY_CAP: 3000, STRIKES_MAX: 2, BAR_DAYS: 30, // about 20% of paid posts are checked by the owner; 2 fake posts = manual approval only for 30 days
    CHANNEL: "Pioasis1", CHANNEL_URL: "https://fireside.pinet.com/channels/Pioasis1", JOIN_COINS: 5000, EXAMPLE: "https://fireside.pinet.com/posts/6b0c29643c81cae991045d1f",
    weekPrize(p) { const b = p === 1 ? [60000, 600] : p === 2 ? [40000, 400] : p === 3 ? [25000, 250] : p <= 10 ? [12000, 120] : p <= 25 ? [6000, 60] : p <= 50 ? [3000, 30] : [0, 0]; return { dates: b[0], jry: b[1] }; },
    urlOk(u) { u = String(u || "").trim(); return /^https:\/\/fireside\.pinet\.com\/posts\/[0-9a-f]{24}$/i.test(u) && u.toLowerCase() !== this.EXAMPLE; },
  };
  // Withdrawing weekly Pi prizes by hand (while the app's outgoing wallet is not approved): minimum amount
  const PI_WITHDRAW_MIN = 5;
  // Referral race: weekly ranking of invited friends who really played (2 days). Top 50 win in-game prizes. At most CAP counted per week.
  const REFRACE = {
    N: 50, CAP: 200,
    weekPrize(p) { const b = p === 1 ? [100000, 1000] : p === 2 ? [60000, 600] : p === 3 ? [40000, 400] : p <= 10 ? [20000, 200] : p <= 25 ? [10000, 100] : p <= 50 ? [5000, 50] : [0, 0]; return { dates: b[0], jry: b[1] }; },
  };
  const WEEK100 = {
    N: 100,
    BANDS: [{ from: 1, to: 1, share: 0.2, dates: 50000, jry: 500 }, { from: 2, to: 2, share: 0.12, dates: 30000, jry: 300 }, { from: 3, to: 3, share: 0.08, dates: 20000, jry: 200 },
      { from: 4, to: 10, share: 0.03, dates: 10000, jry: 100 }, { from: 11, to: 30, share: 0.01, dates: 5000, jry: 50 }, { from: 31, to: 100, share: 0.19 / 70, dates: 2000, jry: 20 }],
    band: (p) => WEEK100.BANDS.find((b) => p >= b.from && p <= b.to) || null,
    share: (p) => (WEEK100.band(p) || { share: 0 }).share,
    dates: (p) => (WEEK100.band(p) || { dates: 0 }).dates,
    jry: (p) => (WEEK100.band(p) || { jry: 0 }).jry,
  };
  const FUTURE = [{ id: "falcon", e: "🦅", players: 1000 }, { id: "quiz", e: "🧠", players: 2500 }, { id: "chess", e: "♟️", players: 5000 },
    { id: "kart", e: "🏎️", players: 10000 }, { id: "hunt", e: "🗺️", players: 25000 }, { id: "world", e: "🌍", players: 100000 }];
  // The Court: titles by rank of the total of completed real Pi payments (in-game titles, no money moves between players)
  const COURT = {
    TITLES: [
      { id: "emperor", rank: 1, e: "👑", mult: 3, coins: 10000 },
      { id: "prince", rank: 2, e: "🤴", mult: 2, coins: 6000 },
      { id: "vizier", rank: 3, e: "🎩", mult: 1.5, coins: 4000 },
      { id: "emir", rank: 0, e: "🛡️", mult: 1, coins: 2000 }, // ranks 4-10
    ],
    SEATS: 10,
    notable: { id: "notable", e: "✨", mult: 1, coins: 0 }, citizen: { id: "citizen", e: "🌴", mult: 1, coins: 0 },
    HOUSE: { FEE: 10, FEE_SUPPORTER: 1, SUPPORTER_MIN: 10, LEAVE_WAIT: 24 * 3600e3, DAILY_COINS: 1000, MAX_MEMBERS: 50 },
    VOTE: { CAP: 500, POLL_DAYS: 3, MIN_OPTS: 2, MAX_OPTS: 5 },
    PARLIAMENT: { SEATS: 15, COINS: 1000, SPEAKER_COINS: 2000, CANDIDACY: [1, 7], VOTING: [8, 14], RESULTS_FROM: 15 },
  };
  // Title of a player from his rank (1-based, among the paying players) and total paid
  COURT.titleOf = (rank, paid) => (rank >= 1 && rank <= COURT.SEATS ? (rank <= 3 ? COURT.TITLES[rank - 1] : COURT.TITLES[3]) : paid > 0 ? COURT.notable : COURT.citizen);
  COURT.voteWeight = (paid) => 1 + Math.min(COURT.VOTE.CAP, Math.max(0, Number(paid) || 0));
  COURT.phase = (t) => { const d = new Date(t).getUTCDate(), P = COURT.PARLIAMENT; return d >= P.RESULTS_FROM ? "results" : d >= P.VOTING[0] ? "voting" : "candidacy"; };
  const api = { STAKEDAY, tierDays, tierRate, EVT, evAt, evById, evNow, lvlCost, popAt, happyAt, spentOn, craftFactor, loyalPct, STAKEPI, STAKECAP, ASSIST, stakeSlots, PALMPI, GARAGE, LUXE, CARS, REFRACE, BOARD, FIRESIDE, PI_WITHDRAW_MIN, PARTNER_PI, CRYPTO, BBOX, SEASON, LV, MG, STREAK7, ACH, achFacts, COURT, P, MULT, multById, palmEnergy, freshPalm, SERVICES, SUPPORT_FREE, ROYAL, SUPPORTER, LEVEL_PACKS, WEEK100, FUTURE, ARCADE, SPONSOR, EARN, earnLevel, MARKET, WHEEL, EVENTS, eventOf, PACKS, MISSION_POOL, STREAK, GOODS, BUILDINGS, CITY, buildingById, goodById, cityLevel, xpFor, goodCap, cityStats, taxPending, jobMs, tickCity, SEEDS, STAKES, C, A, TIERS, tierIndex, RARITY, addAnimal, animalReady, maxAnimals, weekId, dayId, fresh, normalize, apply, readyAt, seedById, stakeById, GameError };
  root.OasisLogic = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
