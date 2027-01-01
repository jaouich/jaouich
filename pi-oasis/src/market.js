// Oasis Market: a real player-to-player exchange inside Pi Oasis.
// Players trade their REAL in-game Dates and Kombat coins for Oasis Coin (OSC). OSC is virtual: it is never bought with, paid out in, or converted to Pi.
// Goods move in lots (1 lot = 1,000 dates or 10,000 Kombat coins), atomically inside the game state, so nothing can be created or lost.
// Money is kept in cents (1 OSC = 100) and quantities are whole numbers, so balances never drift.
// The server is the only authority: matching, balances, fees, price bands and limits all happen here.

export const GOODS = [
  { id: "dates", base: 1800, lot: 1000, path: "$.dates" },
  { id: "coins", base: 450, lot: 10000, path: "$.kombat.coins" },
  { id: "jry", base: 1000, lot: 100, user: true }, // JRY points live in users.jry_pts; 1 lot = 100 points
];
// Starting reference prices, lined up with the Pi packs: 1 Pi = 100 OSC = 1,000 JRY points (so 1 lot of 100 points = 10 OSC),
// and the game swap values (1 point = 220 Kombat coins = 5.5 dates) give 1 coins lot = 4.5 OSC and 1 dates lot = 18.2 OSC. Prices stay free afterwards.
// Packs of OSC bought with Pi (price in Pi, osc in whole OSC). OSC is one-way: it is never sold back for Pi.
export const OSC_PACKS = [{ id: "o1", price: 1, osc: 100 }, { id: "o5", price: 5, osc: 550 }, { id: "o10", price: 10, osc: 1200 }];
// the game swaps 1 JRY point for 220 Kombat coins or 5.5 dates (KL.JRYP): the market price of JRY may never go below that value, or swapping would be free money
const SWAP = { coins: 220, dates: 5.5 };
export const CFG = {
  START: 0, DAILY: 0, LESSON: 500, LESSONS: 3, // no free OSC: it comes only from selling real goods (the grants are tiny on purpose)
  FEE_BP: 100,            // 1% of the seller's proceeds, burned
  MIN_AGE_JRY: 86400000, // JRY trading needs a 1-day-old account (same rule as gifts)
  MAXQ: 500, MAXOPEN: 20, PER_MIN: 20, PER_DAY: 300,
  BOT_DAY_CAP: 100000,    // the Oasis Bot buys at most 1,000 OSC of goods per player per day
  DAY_BUY: { dates: 200, coins: 50 }, // most lots one player can buy per day from other players
  BOT_LEVEL_QTY: 30, PAIR_MAX: 6, MIN_AGE: 30 * 60000,
  FLOOR: 0.2, CEIL: 5,    // value anchor: the bot never quotes below 20% or above 500% of a good's base value
  BUCKET: 15 * 60000, CANDLES: 48,
};
const DAY = 86400000;
const BY = Object.fromEntries(GOODS.map((g) => [g.id, g]));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export const MARKET_SCHEMA = [
  "CREATE TABLE IF NOT EXISTS osc_players ( uid TEXT PRIMARY KEY, osc INTEGER NOT NULL DEFAULT 0 CHECK (osc >= 0), daily INTEGER NOT NULL DEFAULT 0, lessons INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL )",
  "CREATE TABLE IF NOT EXISTS osc_inv ( uid TEXT NOT NULL, good TEXT NOT NULL, qty INTEGER NOT NULL CHECK (qty >= 0), PRIMARY KEY (uid, good) )",
  "CREATE TABLE IF NOT EXISTS osc_books ( good TEXT PRIMARY KEY, ver INTEGER NOT NULL DEFAULT 0, last INTEGER NOT NULL, day INTEGER NOT NULL, open_px INTEGER NOT NULL )",
  "CREATE TABLE IF NOT EXISTS osc_orders ( id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL, good TEXT NOT NULL, side TEXT NOT NULL, price INTEGER NOT NULL, qty INTEGER NOT NULL, filled INTEGER NOT NULL DEFAULT 0, escrow INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL, at INTEGER NOT NULL, key TEXT NOT NULL, UNIQUE (uid, key) )",
  "CREATE INDEX IF NOT EXISTS osc_orders_book ON osc_orders (good, status, side, price, id)",
  "CREATE INDEX IF NOT EXISTS osc_orders_uid ON osc_orders (uid, status, at)",
  "CREATE TABLE IF NOT EXISTS osc_trades ( id INTEGER PRIMARY KEY AUTOINCREMENT, good TEXT NOT NULL, price INTEGER NOT NULL, qty INTEGER NOT NULL, buyer TEXT NOT NULL, seller TEXT NOT NULL, fee INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL )",
  "CREATE INDEX IF NOT EXISTS osc_trades_good ON osc_trades (good, at)",
  "CREATE INDEX IF NOT EXISTS osc_trades_buyer ON osc_trades (buyer, at)",
  "CREATE INDEX IF NOT EXISTS osc_trades_seller ON osc_trades (seller, at)",
  "CREATE TABLE IF NOT EXISTS osc_candles ( good TEXT NOT NULL, t INTEGER NOT NULL, o INTEGER NOT NULL, h INTEGER NOT NULL, l INTEGER NOT NULL, c INTEGER NOT NULL, v INTEGER NOT NULL, PRIMARY KEY (good, t) )",
  "CREATE TABLE IF NOT EXISTS osc_botuse ( uid TEXT NOT NULL, day INTEGER NOT NULL, cents INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (uid, day) )",
  "CREATE TABLE IF NOT EXISTS osc_cfg ( k TEXT PRIMARY KEY, v INTEGER NOT NULL DEFAULT 0 )",
  "CREATE TABLE IF NOT EXISTS osc_audit ( at INTEGER NOT NULL, uid TEXT, act TEXT NOT NULL, info TEXT )",
  "CREATE TABLE IF NOT EXISTS osc_guard ( x TEXT NOT NULL )", // a row with NULL can never be inserted: used to abort a whole batch when a check fails
];

// ---------- the simulated "fair value" the Oasis Bot quotes around (deterministic: no cron needed) ----------
const hmemo = new Map();
function hash01(s) {
  let v = hmemo.get(s); if (v !== undefined) return v;
  let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); }
  x ^= x >>> 15; x = Math.imul(x, 2246822519); x ^= x >>> 13;
  v = (x >>> 0) / 4294967296; if (hmemo.size > 20000) hmemo.clear(); hmemo.set(s, v); return v;
}
export function fairValue(good, t) {
  const g = BY[good]; const b = Math.floor(t / 300000); let walk = 0;
  for (let i = b - 288; i <= b; i++) walk += (hash01(good + ":" + i) - 0.5) * 0.02;
  const wave = 0.08 * Math.sin(b / (180 + (hash01(good) * 120 | 0))) + 0.05 * Math.sin(b / 43 + hash01(good + "p") * 6);
  return Math.round(g.base * clamp(Math.exp(walk + wave), 0.75, 1.6));
}
export const dayOf = (t) => Math.floor(t / DAY);
// the reference price of a day: the last price when the day starts (kept inside the value anchor)
const dayRef = (good, book, now) => (book.day >= dayOf(now) ? book.open_px : clamp(book.last, Math.round(BY[good].base * CFG.FLOOR), Math.round(BY[good].base * CFG.CEIL)));

// Players set any price they want (pure supply and demand). The only floor is JRY's game swap value (1% margin): below it swapping would be free money.
export function bandFor(good, ref, lasts) {
  const b = { lo: 1, hi: 1e9 };
  if (good !== "jry") return b;
  const floor = Math.ceil(1.01 * Math.max((SWAP.coins * BY.jry.lot / BY.coins.lot) * lasts.coins, (SWAP.dates * BY.jry.lot / BY.dates.lot) * lasts.dates));
  return { lo: Math.max(b.lo, floor), hi: Math.max(b.hi, floor), floor };
}
export function botQuotes(good, last, now, band) {
  const base = BY[good].base, lo = Math.max(band.lo, Math.round(base * CFG.FLOOR)), hi = Math.min(band.hi, Math.round(base * CFG.CEIL));
  const mid = clamp(Math.round(0.6 * fairValue(good, now) + 0.4 * last), lo, hi);
  const asks = []; // the bot only BUYS real goods (it can never create dates or coins out of nothing)
  const bids = [1, 2, 3].map((i) => ({ price: clamp(Math.round(mid * (1 - i * 0.01)), lo, hi), qty: CFG.BOT_LEVEL_QTY }));
  return { mid, asks, bids };
}

// ---------- matching (pure: easy to test) ----------
// taker: { side: "b"|"s", price, qty, uid } (price is the limit, or for a market order the edge of the allowed band)
// resting: orders on the opposite side, best first (price, then id): { id, uid, price, qty, filled }
// botLv: the bot's opposite levels, best first: { price, qty }
// opt: { pair: { uid: tradesToday }, botCents }
export function matchOrder(taker, resting, botLv, opt) {
  const fills = [], pair = Object.assign({}, opt.pair), rs = resting.map((r) => ({ ...r })), bl = botLv.map((x) => ({ ...x }));
  let rem = taker.qty, ri = 0, bi = 0, botLeft = opt.botCents;
  const ok = (p) => (taker.side === "b" ? p <= taker.price : p >= taker.price);
  while (rem > 0) {
    while (ri < rs.length && (rs[ri].uid === taker.uid || (pair[rs[ri].uid] || 0) >= CFG.PAIR_MAX)) ri++; // no self-trades, no wash-trading between the same two accounts
    const r = rs[ri], b = bl[bi];
    const rOk = !!r && ok(r.price), bOk = !!b && b.qty > 0 && ok(b.price) && botLeft >= b.price;
    if (!rOk && !bOk) break;
    const useR = rOk && (!bOk || (taker.side === "b" ? r.price <= b.price : r.price >= b.price)); // players come before the bot at the same price
    if (useR) {
      const q = Math.min(rem, r.qty - r.filled);
      fills.push({ src: "o", id: r.id, uid: r.uid, price: r.price, qty: q });
      r.filled += q; rem -= q; pair[r.uid] = (pair[r.uid] || 0) + 1;
      if (r.filled >= r.qty) ri++;
    } else {
      const q = Math.min(rem, b.qty, Math.floor(botLeft / b.price));
      fills.push({ src: "bot", price: b.price, qty: q });
      b.qty -= q; rem -= q; botLeft -= q * b.price;
      if (b.qty <= 0) bi++;
    }
  }
  return { fills, rem };
}

const fee = (notional) => Math.floor((notional * CFG.FEE_BP) / 10000);
// real goods live in the player's game state (json) and are moved with json_set; the guard row aborts the whole batch on a negative or missing balance
const jl = (env, uid, delta, kind) => env.DB.prepare("INSERT INTO jry_ledger (uid, delta, kind, ref, at) VALUES (?, ?, ?, 'market', ?)").bind(uid, delta, kind, Date.now());
const takeGoods = (env, uid, good, lots) => { const g = BY[good];
  if (g.user) return [env.DB.prepare("UPDATE users SET jry_pts = jry_pts - ? WHERE uid = ?").bind(lots * g.lot, uid), env.DB.prepare("INSERT INTO osc_guard (x) SELECT NULL WHERE COALESCE((SELECT jry_pts FROM users WHERE uid = ?), -1) < 0").bind(uid), jl(env, uid, -lots * g.lot, "mk-out")];
  return [env.DB.prepare(`UPDATE state SET json = json_set(json, '${g.path}', COALESCE(json_extract(json, '${g.path}'), 0) - ?), ver = ver + 1 WHERE uid = ?`).bind(lots * g.lot, uid),
    env.DB.prepare(`INSERT INTO osc_guard (x) SELECT NULL WHERE COALESCE((SELECT json_extract(json, '${g.path}') FROM state WHERE uid = ?), -1) < 0`).bind(uid)]; };
const giveGoods = (env, uid, good, lots) => { const g = BY[good];
  if (g.user) return [env.DB.prepare("UPDATE users SET jry_pts = COALESCE(jry_pts, 0) + ? WHERE uid = ?").bind(lots * g.lot, uid), jl(env, uid, lots * g.lot, "mk-in")];
  return [env.DB.prepare(`UPDATE state SET json = json_set(json, '${g.path}', COALESCE(json_extract(json, '${g.path}'), 0) + ?), ver = ver + 1 WHERE uid = ?`).bind(lots * g.lot, uid),
    env.DB.prepare(`INSERT INTO osc_guard (x) SELECT NULL WHERE (SELECT json_extract(json, '${g.path}') FROM state WHERE uid = ?) IS NULL`).bind(uid)]; };
const addOsc = (env, uid, c) => env.DB.prepare("UPDATE osc_players SET osc = osc + ? WHERE uid = ?").bind(c, uid);
const audit = (env, uid, act, info) => env.DB.prepare("INSERT INTO osc_audit (at, uid, act, info) VALUES (?, ?, ?, ?)").bind(Date.now(), uid, act, String(info).slice(0, 300));
// the per-good lock: bump the version only if nobody else changed this book since we read it; otherwise the guard row fails and the whole batch is rolled back
const lock = (env, good, ver) => [
  env.DB.prepare("UPDATE osc_books SET ver = ver + 1 WHERE good = ? AND ver = ?").bind(good, ver),
  env.DB.prepare("INSERT INTO osc_guard (x) SELECT NULL WHERE (SELECT ver FROM osc_books WHERE good = ?) != ?").bind(good, ver + 1),
];

export function makeMarketRoutes(d) {
  const { auth, one, all, run, bad, rateLimited, admin, HttpError, settle, fresh, accountOf } = d;
  const lastsOf = (books) => ({ coins: books.find((b) => b.good === "coins").last, dates: books.find((b) => b.good === "dates").last });
  let booksReady = false;
  async function ensureBooks(env, now) {
    if (booksReady) return;
    await env.DB.batch([
      ...GOODS.map((g) => env.DB.prepare("INSERT OR IGNORE INTO osc_books (good, ver, last, day, open_px) VALUES (?, 0, ?, ?, ?)").bind(g.id, g.base, dayOf(now), g.base)),
      // one-time switch from the practice goods to the real ones: open practice orders are cancelled and the practice OSC is cleared (it was free play money)
      env.DB.prepare("UPDATE osc_orders SET status = 'cancel', escrow = 0 WHERE status = 'open' AND NOT EXISTS (SELECT 1 FROM osc_cfg WHERE k = 'real_v1')"),
      env.DB.prepare("UPDATE osc_players SET osc = 0 WHERE NOT EXISTS (SELECT 1 FROM osc_cfg WHERE k = 'real_v1')"),
      env.DB.prepare("INSERT OR IGNORE INTO osc_cfg (k, v) VALUES ('real_v1', 1)"),
      // one-time re-base of the reference prices to line up with the Pi packs: books reset to the new bases and old candles dropped.
      // Open orders are NOT touched: sell orders hold real goods in escrow, they stay until their owner cancels them.
      ...GOODS.map((g) => env.DB.prepare("UPDATE osc_books SET last = ?, open_px = ?, day = ? WHERE good = ? AND NOT EXISTS (SELECT 1 FROM osc_cfg WHERE k = 'real_v2')").bind(g.base, g.base, dayOf(now), g.id)),
      env.DB.prepare("DELETE FROM osc_candles WHERE NOT EXISTS (SELECT 1 FROM osc_cfg WHERE k = 'real_v2')"),
      env.DB.prepare("INSERT OR IGNORE INTO osc_cfg (k, v) VALUES ('real_v2', 1)"),
    ]);
    // one-time repair: an earlier build of the re-base above also cancelled open orders without giving the escrowed goods back. Exactly those orders
    // (ids up to 12 at that time, sell side, cancelled with nothing left in escrow) get their unfilled goods back here, audited, once.
    const fixed = await env.DB.prepare("SELECT 1 FROM osc_cfg WHERE k = 'real_v2_fix'").first();
    if (!fixed) {
      const rows = (await env.DB.prepare("SELECT id, uid, good, qty - filled AS rem FROM osc_orders WHERE side = 's' AND status = 'cancel' AND escrow = 0 AND id <= 12 AND qty - filled > 0").all()).results || [];
      const st = [];
      for (const r of rows) st.push(...giveGoods(env, r.uid, r.good, r.rem), audit(env, r.uid, "restore", `order ${r.id} ${r.good} x${r.rem} returned`));
      st.push(env.DB.prepare("INSERT OR IGNORE INTO osc_cfg (k, v) VALUES ('real_v2_fix', 1)"));
      await env.DB.batch(st);
    }
    booksReady = true;
  }
  async function halted(env) { const r = await one(env, "SELECT v FROM osc_cfg WHERE k = 'halt'"); return !!(r && r.v); }
  async function ensureMe(env, u, now) {
    let p = await one(env, "SELECT * FROM osc_players WHERE uid = ?", u.uid);
    if (!p) {
      await env.DB.batch([
        env.DB.prepare("INSERT OR IGNORE INTO osc_players (uid, osc, daily, lessons, created_at) VALUES (?, ?, 0, 0, ?)").bind(u.uid, CFG.START, now),
        audit(env, u.uid, "join", "start " + CFG.START),
      ]);
      p = await one(env, "SELECT * FROM osc_players WHERE uid = ?", u.uid);
    }
    return p;
  }
  async function optAuth(req, env) { try { return await auth(req, env); } catch (e) { return null; } }

  const view = async (env, u, good, now) => {
    await ensureBooks(env, now);
    const books = await all(env, "SELECT * FROM osc_books");
    const vols = await all(env, "SELECT good, SUM(qty) AS v, COUNT(*) AS n FROM osc_trades WHERE at > ? GROUP BY good", now - DAY);
    const vm = Object.fromEntries(vols.map((x) => [x.good, x]));
    const goods = GOODS.map((g) => {
      const b = books.find((x) => x.good === g.id), ref = dayRef(g.id, b, now), last = b.last;
      return { id: g.id, base: g.base, last, ref, vol: (vm[g.id] && vm[g.id].v) || 0, trades: (vm[g.id] && vm[g.id].n) || 0, ...botQuotes(g.id, last, now, bandFor(g.id, ref, lastsOf(books))) };
    });
    const sel = goods.find((g) => g.id === good) || goods[0];
    const open = await all(env, "SELECT side, price, qty - filled AS rem FROM osc_orders WHERE good = ? AND status = 'open' ORDER BY price", sel.id);
    const lv = (side) => { const m = new Map(); for (const o of open) if (o.side === side) m.set(o.price, (m.get(o.price) || 0) + o.rem); return [...m].map(([price, qty]) => ({ price, qty })); };
    const asksP = lv("s").slice(0, 6), bidsP = lv("b").reverse().slice(0, 6);
    const since = Math.floor(now / CFG.BUCKET) * CFG.BUCKET - (CFG.CANDLES - 1) * CFG.BUCKET;
    const rows = await all(env, "SELECT t, o, h, l, c, v FROM osc_candles WHERE good = ? AND t >= ? ORDER BY t", sel.id, since);
    const rm = new Map(rows.map((r) => [r.t, r]));
    const candles = []; let prev = null;
    for (let i = 0; i < CFG.CANDLES; i++) {
      const t = since + i * CFG.BUCKET, r = rm.get(t);
      if (r) { candles.push(r); prev = r.c; continue; }
      const f = clamp(Math.round(0.6 * fairValue(sel.id, t + CFG.BUCKET / 2) + 0.4 * (prev || sel.last)), Math.round(BY[sel.id].base * CFG.FLOOR), Math.round(BY[sel.id].base * CFG.CEIL));
      const o = prev == null ? f : prev;
      candles.push({ t, o, h: Math.max(o, f), l: Math.min(o, f), c: f, v: 0, sim: 1 }); prev = f;
    }
    const tape = await all(env, "SELECT price, qty, at, buyer = 'bot' AS bb, seller = 'bot' AS sb FROM osc_trades WHERE good = ? ORDER BY id DESC LIMIT 12", sel.id);
    let me = null;
    if (u) {
      const p = await ensureMe(env, u, now);
      const sr = (await one(env, "SELECT json_extract(json, '$.dates') AS d, json_extract(json, '$.kombat.coins') AS c FROM state WHERE uid = ?", u.uid)) || {};
      const jr = (await one(env, "SELECT jry_pts AS j FROM users WHERE uid = ?", u.uid)) || {};
      const bal = { dates: Math.floor(sr.d || 0), coins: Math.floor(sr.c || 0), jry: Math.floor(jr.j || 0) };
      const orders = await all(env, "SELECT id, good, side, price, qty, filled, at FROM osc_orders WHERE uid = ? AND status = 'open' ORDER BY id DESC LIMIT 30", u.uid);
      const escrow = (await one(env, "SELECT COALESCE(SUM(escrow), 0) AS e FROM osc_orders WHERE uid = ? AND status = 'open' AND side = 'b'", u.uid)).e;
      const held = { dates: Math.floor(bal.dates / BY.dates.lot), coins: Math.floor(bal.coins / BY.coins.lot), jry: Math.floor(bal.jry / BY.jry.lot) };
      const openSell = await all(env, "SELECT good, SUM(qty - filled) AS q FROM osc_orders WHERE uid = ? AND status = 'open' AND side = 's' GROUP BY good", u.uid);
      let pv = p.osc + escrow; for (const g of goods) pv += ((held[g.id] || 0) + ((openSell.find((x) => x.good === g.id) || {}).q || 0)) * g.last;
      me = { osc: p.osc, inv: held, bal, orders, portfolio: pv, canDaily: p.daily < dayOf(now), lessons: p.lessons, username: u.username, botToday: (await one(env, "SELECT cents FROM osc_botuse WHERE uid = ? AND day = ?", u.uid, dayOf(now)) || { cents: 0 }).cents };
    }
    return { now, halted: await halted(env), goods, sel: sel.id, book: { asks: asksP, bids: bidsP }, candles, tape, me, cfg: { lot: { dates: BY.dates.lot, coins: BY.coins.lot, jry: BY.jry.lot }, dayBuy: CFG.DAY_BUY, fee: CFG.FEE_BP, maxq: CFG.MAXQ, botCap: CFG.BOT_DAY_CAP, daily: CFG.DAILY, lesson: CFG.LESSON } };
  };

  async function place(env, u, body, now) {
    if (await halted(env)) bad("mk.halted");
    if (now - Number(u.created_at) < CFG.MIN_AGE) bad("mk.young");
    const good = String(body.good || ""), side = body.side === "b" || body.side === "buy" ? "b" : body.side === "s" || body.side === "sell" ? "s" : "", type = body.type === "limit" ? "limit" : "market";
    const qty = Number(body.qty), key = String(body.key || "").replace(/[^\w-]/g, "").slice(0, 40);
    if (!BY[good] || !side || !Number.isInteger(qty) || qty < 1 || qty > CFG.MAXQ || key.length < 6) bad("badAction");
    if (good === "jry" && now - Number(u.created_at) < CFG.MIN_AGE_JRY) bad("mk.youngJ");
    await ensureBooks(env, now); await ensureMe(env, u, now);
    const dup = await one(env, "SELECT id, qty, filled, status FROM osc_orders WHERE uid = ? AND key = ?", u.uid, key);
    if (dup) return { ok: true, dup: true, id: dup.id, filled: dup.filled, rest: dup.status === "open" ? dup.qty - dup.filled : 0 };
    const rc = await one(env, "SELECT SUM(at > ?) AS m, COUNT(*) AS d FROM osc_orders WHERE uid = ? AND at > ?", now - 60000, u.uid, now - DAY);
    if ((rc.m || 0) >= CFG.PER_MIN || rc.d >= CFG.PER_DAY) bad("mk.fast");
    let limitPx = 0;
    if (type === "limit") { limitPx = Number(body.price); if (!Number.isInteger(limitPx) || limitPx < 1) bad("badAction"); }
    let haveQ;
    if (good === "jry") haveQ = ((await one(env, "SELECT jry_pts AS j FROM users WHERE uid = ?", u.uid)) || {}).j || 0;
    else { const gs = await settle(env, u, now); haveQ = good === "dates" ? gs.dates : gs.kombat.coins; } // settle stores idle income first so the balance checked here is the real one
    if (side === "b") {
      const got = await one(env, "SELECT COALESCE(SUM(qty), 0) AS q FROM osc_trades WHERE buyer = ? AND good = ? AND at > ?", u.uid, good, now - DAY);
      const wait = await one(env, "SELECT COALESCE(SUM(qty - filled), 0) AS q FROM osc_orders WHERE uid = ? AND good = ? AND side = 'b' AND status = 'open'", u.uid, good);
      if (CFG.DAY_BUY[good] != null && got.q + wait.q + qty > CFG.DAY_BUY[good]) bad("mk.cap");
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      const book = await one(env, "SELECT * FROM osc_books WHERE good = ?", good);
      const ref = dayRef(good, book, now), band = bandFor(good, ref, lastsOf(await all(env, "SELECT good, last FROM osc_books")));
      if (type === "limit" && band.floor && limitPx < band.floor) bad("mk.floor");
      if (type === "limit" && limitPx > 1e7) bad("badAction");
      // a market order is protected against a huge slide: it can cross at most 20% from the last price (this protects the one placing it, it is not a limit on sellers)
      const edge = type === "limit" ? limitPx : side === "b" ? Math.ceil(book.last * 1.2) : Math.max(band.lo, Math.floor(book.last * 0.8));
      if (type === "limit") { const n = await one(env, "SELECT COUNT(*) AS n FROM osc_orders WHERE uid = ? AND status = 'open'", u.uid); if (n.n >= CFG.MAXOPEN) bad("mk.many"); }
      const me = await one(env, "SELECT osc FROM osc_players WHERE uid = ?", u.uid);
      const reserve = side === "b" ? edge * qty : 0;
      if (side === "b" && me.osc < reserve) bad("mk.funds");
      if (side === "s" && haveQ < qty * BY[good].lot) bad("mk.goods");
      const resting = await all(env, `SELECT id, uid, price, qty, filled FROM osc_orders WHERE good = ? AND status = 'open' AND side = ? AND uid != ? ORDER BY price ${side === "b" ? "ASC" : "DESC"}, id ASC LIMIT 80`, good, side === "b" ? "s" : "b", u.uid);
      const pairRows = await all(env, "SELECT CASE WHEN buyer = ?1 THEN seller ELSE buyer END AS other, COUNT(*) AS n FROM osc_trades WHERE (buyer = ?1 OR seller = ?1) AND at > ?2 GROUP BY other", u.uid, now - DAY);
      const pair = Object.fromEntries(pairRows.map((r) => [r.other, r.n]));
      const used = (await one(env, "SELECT cents FROM osc_botuse WHERE uid = ? AND day = ?", u.uid, dayOf(now))) || { cents: 0 };
      const q = botQuotes(good, book.last, now, band);
      const { fills, rem } = matchOrder({ side, price: edge, qty, uid: u.uid }, resting, side === "b" ? q.asks : q.bids, { pair, botCents: Math.max(0, CFG.BOT_DAY_CAP - used.cents) });
      // ---- build one atomic batch ----
      const st = [...lock(env, good, book.ver)];
      if (book.day < dayOf(now)) st.push(env.DB.prepare("UPDATE osc_books SET day = ?, open_px = ? WHERE good = ?").bind(dayOf(now), ref, good));
      if (side === "b") st.push(env.DB.prepare("UPDATE osc_players SET osc = osc - ? WHERE uid = ?").bind(reserve, u.uid));
      else st.push(...takeGoods(env, u.uid, good, qty));
      let spent = 0, gotNet = 0, filledQty = 0, burned = 0, botCents = 0;
      const cand = new Map(); let lastPx = null;
      for (const f of fills) {
        const n = f.price * f.qty; filledQty += f.qty; lastPx = f.price;
        const sellerIsPlayer = side === "s" ? true : f.src === "o";
        const fe = sellerIsPlayer ? fee(n) : 0; burned += fe;
        if (side === "b") { spent += n; st.push(...giveGoods(env, u.uid, good, f.qty)); } else { gotNet += n - fe; }
        if (f.src === "o") {
          st.push(env.DB.prepare("UPDATE osc_orders SET filled = filled + ?, escrow = escrow - ?, status = CASE WHEN filled + ? >= qty THEN 'done' ELSE 'open' END WHERE id = ?").bind(f.qty, side === "s" ? n : 0, f.qty, f.id));
          if (side === "b") st.push(addOsc(env, f.uid, n - fe)); else st.push(...giveGoods(env, f.uid, good, f.qty));
        } else botCents += n;
        st.push(env.DB.prepare("INSERT INTO osc_trades (good, price, qty, buyer, seller, fee, at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(good, f.price, f.qty, side === "b" ? u.uid : f.src === "o" ? f.uid : "bot", side === "s" ? u.uid : f.src === "o" ? f.uid : "bot", fe, now));
        const t = Math.floor(now / CFG.BUCKET) * CFG.BUCKET, c = cand.get(t);
        if (!c) cand.set(t, { o: f.price, h: f.price, l: f.price, c: f.price, v: f.qty }); else { c.h = Math.max(c.h, f.price); c.l = Math.min(c.l, f.price); c.c = f.price; c.v += f.qty; }
      }
      for (const [t, c] of cand) st.push(env.DB.prepare("INSERT INTO osc_candles (good, t, o, h, l, c, v) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(good, t) DO UPDATE SET h = MAX(h, excluded.h), l = MIN(l, excluded.l), c = excluded.c, v = v + excluded.v").bind(good, t, c.o, c.h, c.l, c.c, c.v));
      if (lastPx != null) st.push(env.DB.prepare("UPDATE osc_books SET last = ? WHERE good = ?").bind(lastPx, good));
      if (botCents) st.push(env.DB.prepare("INSERT INTO osc_botuse (uid, day, cents) VALUES (?, ?, ?) ON CONFLICT(uid, day) DO UPDATE SET cents = cents + excluded.cents").bind(u.uid, dayOf(now), botCents));
      if (burned) st.push(env.DB.prepare("INSERT INTO osc_cfg (k, v) VALUES ('burned', ?) ON CONFLICT(k) DO UPDATE SET v = v + excluded.v").bind(burned));
      const rests = type === "limit" && rem > 0;
      const escrowLeft = side === "b" && rests ? edge * rem : 0;
      if (side === "b") { const refund = reserve - spent - escrowLeft; if (refund > 0) st.push(addOsc(env, u.uid, refund)); }
      else { if (gotNet > 0) st.push(addOsc(env, u.uid, gotNet)); if (!rests && rem > 0) st.push(...giveGoods(env, u.uid, good, rem)); }
      const status = rem === 0 ? "done" : rests ? "open" : "cancel";
      st.push(env.DB.prepare("INSERT INTO osc_orders (uid, good, side, price, qty, filled, escrow, status, at, key) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(u.uid, good, side, edge, qty, qty - rem, escrowLeft, status, now, key));
      st.push(audit(env, u.uid, "order", `${type} ${side} ${good} x${qty} @${edge} filled ${qty - rem}`));
      try { await env.DB.batch(st); }
      catch (e) {
        if (/osc_orders.*key|UNIQUE/i.test(e.message || "")) { const d2 = await one(env, "SELECT id, qty, filled, status FROM osc_orders WHERE uid = ? AND key = ?", u.uid, key); if (d2) return { ok: true, dup: true, id: d2.id, filled: d2.filled, rest: d2.status === "open" ? d2.qty - d2.filled : 0 }; }
        if (attempt < 2) continue;
        throw new HttpError(503, "busy");
      }
      const avg = filledQty ? Math.round(fills.reduce((s, f) => s + f.price * f.qty, 0) / filledQty) : 0;
      const mine = await one(env, "SELECT id FROM osc_orders WHERE uid = ? AND key = ?", u.uid, key);
      return { ok: true, id: mine && mine.id, filled: filledQty, avg, rest: rests ? rem : 0, fee: burned, status, state: await fresh(env, u, Date.now()), ...(good === "jry" ? { account: await accountOf(env, u) } : {}) };
    }
    throw new HttpError(503, "busy");
  }

  async function cancel(env, u, body, now) {
    const id = Number(body.id);
    if (!Number.isInteger(id)) bad("badAction");
    for (let attempt = 0; attempt < 3; attempt++) {
      const o = await one(env, "SELECT * FROM osc_orders WHERE id = ? AND uid = ? AND status = 'open'", id, u.uid);
      if (!o) bad("mk.noOrder");
      const book = await one(env, "SELECT ver FROM osc_books WHERE good = ?", o.good);
      const rem = o.qty - o.filled;
      const st = [...lock(env, o.good, book.ver),
        env.DB.prepare("INSERT INTO osc_guard (x) SELECT NULL WHERE NOT EXISTS (SELECT 1 FROM osc_orders WHERE id = ? AND uid = ? AND status = 'open' AND filled = ?)").bind(id, u.uid, o.filled),
        env.DB.prepare("UPDATE osc_orders SET status = 'cancel', escrow = 0 WHERE id = ?").bind(id),
        ...(o.side === "b" ? [addOsc(env, u.uid, o.escrow)] : giveGoods(env, u.uid, o.good, rem)),
        audit(env, u.uid, "cancel", `#${id}`)];
      try { await env.DB.batch(st); return { ok: true, state: await fresh(env, u, Date.now()), ...(o.good === "jry" ? { account: await accountOf(env, u) } : {}) }; } catch (e) { if (attempt < 2) continue; throw new HttpError(503, "busy"); }
    }
  }

  return {
    "GET /api/market/state": async (req, env) => {
      const url = new URL(req.url);
      if (rateLimited(env, req, "mk", 240)) throw new HttpError(429, "busy");
      return view(env, await optAuth(req, env), url.searchParams.get("good") || "dates", Date.now());
    },
    "POST /api/market/order": async (req, env, body) => {
      const u = await auth(req, env);
      if (rateLimited(env, req, "mko", 120)) throw new HttpError(429, "busy");
      return place(env, u, body, Date.now());
    },
    "POST /api/market/cancel": async (req, env, body) => {
      const u = await auth(req, env);
      if (rateLimited(env, req, "mko", 120)) throw new HttpError(429, "busy");
      return cancel(env, u, body, Date.now());
    },
    "POST /api/market/daily": async (req, env) => {
      const u = await auth(req, env), now = Date.now();
      if (await halted(env)) bad("mk.halted");
      if (!CFG.DAILY) bad("mk.daily");
      await ensureMe(env, u, now);
      const r = await run(env, "UPDATE osc_players SET osc = osc + ?, daily = ? WHERE uid = ? AND daily < ?", CFG.DAILY, dayOf(now), u.uid, dayOf(now));
      if (!r.meta.changes) bad("mk.daily");
      await run(env, "INSERT INTO osc_audit (at, uid, act, info) VALUES (?, ?, 'daily', ?)", now, u.uid, String(CFG.DAILY));
      return { ok: true, osc: CFG.DAILY };
    },
    "POST /api/market/lesson": async (req, env, body) => {
      const u = await auth(req, env), now = Date.now(), n = Number(body.n);
      if (!Number.isInteger(n) || n < 0 || n >= CFG.LESSONS) bad("badAction");
      await ensureMe(env, u, now);
      const bit = 1 << n;
      const r = await run(env, "UPDATE osc_players SET osc = osc + ?, lessons = lessons | ? WHERE uid = ? AND (lessons & ?) = 0", CFG.LESSON, bit, u.uid, bit);
      if (!r.meta.changes) bad("mk.lesson");
      return { ok: true, osc: CFG.LESSON };
    },
    // owner kill switch: { halt: true|false } stops all orders and faucets; the market stays readable
    "POST /api/market/admin": async (req, env, body) => {
      await admin(req, env);
      const h = body.halt ? 1 : 0;
      await run(env, "INSERT INTO osc_cfg (k, v) VALUES ('halt', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", h);
      await run(env, "INSERT INTO osc_audit (at, uid, act, info) VALUES (?, NULL, 'halt', ?)", Date.now(), String(h));
      const burned = await one(env, "SELECT v FROM osc_cfg WHERE k = 'burned'");
      return { ok: true, halted: !!h, burned: burned ? burned.v : 0 };
    },
  };
}
