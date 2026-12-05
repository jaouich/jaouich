// Jerry Fortress: Worker + D1. The server is the authority for the castle, battles (replayed from the action log), payments and prizes.
import * as L from "../public/logic.js";
import { B } from "../public/battle.js";

const PI_API = "https://api.minepi.com/v2";
class HttpError extends Error { constructor(status, code, vars) { super(code); this.status = status; this.code = code; this.vars = vars; } }
const bad = (code, status = 400, vars) => { throw new HttpError(status, code, vars); };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

// ---------- database ----------
const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS players (uid TEXT PRIMARY KEY, username TEXT NOT NULL, ver INTEGER NOT NULL DEFAULT 0, s TEXT NOT NULL, wallet TEXT, created_at INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS players_user ON players(username)",
  "CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, uid TEXT NOT NULL, exp INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS week_scores (week_id INTEGER NOT NULL, uid TEXT NOT NULL, score REAL NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, PRIMARY KEY (week_id, uid))",
  "CREATE INDEX IF NOT EXISTS ws_rank ON week_scores(week_id, score DESC, updated_at)",
  "CREATE TABLE IF NOT EXISTS payments (id TEXT PRIMARY KEY, uid TEXT NOT NULL, item TEXT NOT NULL, amount REAL NOT NULL, status TEXT NOT NULL, granted INTEGER NOT NULL DEFAULT 0, txid TEXT, created_at INTEGER NOT NULL, completed_at INTEGER, week_id INTEGER)",
  "CREATE TABLE IF NOT EXISTS weeks (id INTEGER PRIMARY KEY, paid_in REAL NOT NULL, treasury REAL NOT NULL, settled_at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS payouts (week_id INTEGER NOT NULL, uid TEXT NOT NULL, rank INTEGER NOT NULL, amount REAL NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', wallet TEXT, txid TEXT, req_at INTEGER, sent_at INTEGER, PRIMARY KEY (week_id, uid))",
];
const ready = new WeakSet();
async function ensureSchema(env) { if (ready.has(env.DB)) return; for (const q of SCHEMA) await env.DB.prepare(q).run(); ready.add(env.DB); }
const one = (env, sql, ...p) => env.DB.prepare(sql).bind(...p).first();
const all = async (env, sql, ...p) => (await env.DB.prepare(sql).bind(...p).all()).results || [];
const run = (env, sql, ...p) => env.DB.prepare(sql).bind(...p).run();

// ---------- Pi ----------
async function pi(env, path, init = {}) {
  const r = await fetch(PI_API + path, { ...init, headers: { Authorization: `Key ${env.PI_API_KEY}`, "Content-Type": "application/json" } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) bad("piError", r.status >= 500 ? 502 : 400);
  return d;
}
async function verifyPiUser(token) {
  const r = await fetch(`${PI_API}/me`, { headers: { Authorization: `Bearer ${token}` } });
  const me = await r.json().catch(() => ({}));
  if (!r.ok || !me.uid || !me.username) bad("session", r.status >= 500 ? 502 : 401);
  return { uid: String(me.uid), username: String(me.username) };
}

// ---------- sessions and state ----------
const rand = () => crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
// Inside Pi Oasis: the Pi Oasis Worker already signed the player in and forwards the request with the shared secret LINK_KEY.
// The identity then comes from its headers (same Pi uid, same wallet). Without the right key the headers mean nothing.
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const linked = (req, env) => { const k = String(env.LINK_KEY || ""); return k.length >= 16 && same(k, String(req.headers.get("x-link-key") || "")); };
async function authLinked(req, env) {
  const uid = String(req.headers.get("x-oasis-uid") || ""), name = String(req.headers.get("x-oasis-username") || "");
  if (!uid || !name || uid.length > 64 || name.length > 64) bad("session", 401);
  const now = Date.now(), w = String(req.headers.get("x-oasis-wallet") || "");
  await run(env, "INSERT OR IGNORE INTO players (uid, username, s, created_at) VALUES (?, ?, ?, ?)", uid, name, JSON.stringify(L.newState(now)), now);
  await run(env, "UPDATE players SET username = ? WHERE uid = ? AND username != ?", name, uid, name);
  if (L.isWallet(w)) await run(env, "UPDATE players SET wallet = ? WHERE uid = ? AND (wallet IS NULL OR wallet != ?)", w, uid, w);
  return one(env, "SELECT * FROM players WHERE uid = ?", uid);
}
async function auth(req, env) {
  if (linked(req, env)) return authLinked(req, env);
  const t = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
  if (!t) bad("session", 401);
  const s = await one(env, "SELECT uid, exp FROM sessions WHERE token = ?", t);
  if (!s || s.exp < Date.now()) bad("session", 401);
  const u = await one(env, "SELECT * FROM players WHERE uid = ?", s.uid);
  if (!u) bad("session", 401);
  return u;
}
const isAdmin = (env, u) => String(env.ADMIN_USERNAMES || "").split(",").map((x) => x.trim().toLowerCase()).includes(String(u.username).toLowerCase());
async function admin(req, env) {
  if (env.ADMIN_TOKEN && req.headers.get("x-admin-token") === env.ADMIN_TOKEN) return null;
  const u = await auth(req, env).catch(() => null);
  if (!u || !isAdmin(env, u)) bad("forbidden", 403);
  return u;
}
// Compare-and-set: two requests at once can never both write from the same old state.
async function mutate(env, uid, fn) {
  for (let i = 0; i < 6; i++) {
    const row = await one(env, "SELECT ver, s FROM players WHERE uid = ?", uid);
    if (!row) bad("session", 401);
    const s = { ...L.newState(Date.now()), ...JSON.parse(row.s) };
    const out = await fn(s);
    const r = await run(env, "UPDATE players SET s = ?, ver = ver + 1 WHERE uid = ? AND ver = ?", JSON.stringify(s), uid, row.ver);
    if (r.meta.changes === 1) return { s, out };
  }
  bad("busy", 503);
}
// Weekly Siege score = the player's BEST run of the week (a better run replaces it; ties keep the earlier one)
async function bestScore(env, uid, wk, score, now) {
  if (!(score > 0)) return;
  await run(env, "INSERT INTO week_scores (week_id, uid, score, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(week_id, uid) DO UPDATE SET score = excluded.score, updated_at = excluded.updated_at WHERE excluded.score > week_scores.score", wk, uid, score, now);
}
const view = L.view;

// ---------- weekly treasury ----------
async function paidIn(env, wk) { return (await one(env, "SELECT COALESCE(SUM(amount), 0) AS x FROM payments WHERE status = 'completed' AND week_id = ?", wk)).x; }
// Closes every finished week once: treasury = 10% of the Pi paid that week, shares to the top 30, nothing if no Pi was paid.
async function settle(env, now) {
  const cur = L.weekId(now);
  const last = (await one(env, "SELECT MAX(id) AS m FROM weeks")).m;
  const first = await one(env, "SELECT MIN(week_id) AS m FROM payments");
  const from = last == null ? (first?.m ?? cur) : last + 1;
  for (let wk = from; wk < cur; wk++) {
    const paid = await paidIn(env, wk), treasury = L.floor4(paid * L.TREASURY_PCT);
    const claim = await run(env, "INSERT OR IGNORE INTO weeks (id, paid_in, treasury, settled_at) VALUES (?, ?, ?, ?)", wk, paid, treasury, now);
    if (claim.meta.changes !== 1 || treasury <= 0) continue;
    const top = await all(env, "SELECT uid, score FROM week_scores WHERE week_id = ? AND score > 0 ORDER BY score DESC, updated_at ASC LIMIT ?", wk, L.TOP_N);
    for (let i = 0; i < top.length; i++) {
      const amount = L.prizeFor(i + 1, treasury);
      if (amount > 0) await run(env, "INSERT OR IGNORE INTO payouts (week_id, uid, rank, amount) VALUES (?, ?, ?, ?)", wk, top[i].uid, i + 1, amount);
    }
  }
}
async function board(env, wk) {
  return all(env, "SELECT w.uid, p.username, w.score FROM week_scores w JOIN players p ON p.uid = w.uid WHERE w.week_id = ? AND w.score > 0 ORDER BY w.score DESC, w.updated_at ASC LIMIT ?", wk, L.TOP_N);
}

// ---------- payments ----------
async function checkPayment(env, p, uid) {
  const item = String(p.metadata?.item || "");
  const price = L.priceOf(item);
  if (price == null) bad("badItem");
  if (String(p.user_uid) !== String(uid)) bad("notYours", 403);
  if (Math.abs(Number(p.amount) - price) > 1e-9) bad("badAmount");
  if (p.direction && p.direction !== "user_to_app") bad("badItem");
  return { item, price };
}
async function completePayment(env, id, txid, uid) {
  const p = await pi(env, `/payments/${encodeURIComponent(id)}`);
  const owner = await one(env, "SELECT uid FROM payments WHERE id = ?", id);
  if (!owner) bad("badPayment", 404);
  if (uid && owner.uid !== uid) bad("notYours", 403);
  const real = p.transaction?.txid;
  if (!real || (txid && real !== txid)) bad("badPayment");
  if (!p.status?.developer_approved) bad("badPayment");
  const { item, price } = await checkPayment(env, p, owner.uid);
  if (!p.status?.developer_completed) await pi(env, `/payments/${encodeURIComponent(id)}/complete`, { method: "POST", body: JSON.stringify({ txid: real }) });
  const now = Date.now();
  await run(env, "UPDATE payments SET status = 'completed', txid = ?, completed_at = COALESCE(completed_at, ?), week_id = COALESCE(week_id, ?) WHERE id = ?", real, now, L.weekId(now), id);
  // claim first, grant second: one payment can only ever be granted once; a failed grant is released so a retry can finish it
  const claim = await run(env, "UPDATE payments SET granted = 1 WHERE id = ? AND granted = 0", id);
  if (claim.meta.changes !== 1) return { item, again: true };
  try { await mutate(env, owner.uid, (s) => { if (!L.grant(s, item, now)) bad("badItem"); }); }
  catch (e) { await run(env, "UPDATE payments SET granted = 0 WHERE id = ?", id); throw e; }
  return { item, price };
}

// ---------- link with Pi Oasis (one wallet) ----------
// The wallet a player saved in Pi Oasis is copied here once, server to server, by the username Pi verified. Off unless LINK_KEY and OASIS_URL are set.
async function linkWallet(env, u) {
  if (u.wallet || !env.LINK_KEY || !env.OASIS_URL) return u;
  try {
    const r = await fetch(`${String(env.OASIS_URL).replace(/\/$/, "")}/api/internal/wallet?username=${encodeURIComponent(u.username)}`, { headers: { "x-link-key": env.LINK_KEY }, signal: AbortSignal.timeout(3000) });
    const d = r.ok ? await r.json().catch(() => null) : null;
    if (d && L.isWallet(d.wallet)) {
      const w = await run(env, "UPDATE players SET wallet = ? WHERE uid = ? AND wallet IS NULL", d.wallet, u.uid);
      if (w.meta.changes === 1) return { ...u, wallet: d.wallet, walletFrom: "oasis" };
    }
  } catch {}
  return u;
}

// ---------- routes ----------
const routes = {
  "GET /api/config": async (req, env) => ({ payOpen: env.PAYMENTS_LIVE !== "0", tiers: L.TIERS, shop: L.SHOP, aid: L.AID, build: L.BUILD, shares: L.SHARES, treasuryPct: L.TREASURY_PCT, reservePct: L.RESERVE_PCT, topN: L.TOP_N, minWithdraw: L.MIN_WITHDRAW, subDays: L.SUB_DAYS, base: L.BASE, chapters: L.CHAPTERS }),

  "POST /api/auth": async (req, env, body) => {
    if (env.STANDALONE === "0") bad("notFound", 404); // the castle lives inside Pi Oasis: one sign-in, one uid
    if (!body.accessToken || typeof body.accessToken !== "string") bad("session", 401);
    const me = await verifyPiUser(body.accessToken), now = Date.now();
    const had = await one(env, "SELECT uid FROM players WHERE uid = ?", me.uid);
    if (!had) await run(env, "INSERT OR IGNORE INTO players (uid, username, s, created_at) VALUES (?, ?, ?, ?)", me.uid, me.username, JSON.stringify(L.newState(now)), now);
    else await run(env, "UPDATE players SET username = ? WHERE uid = ?", me.username, me.uid);
    const token = rand();
    await run(env, "INSERT INTO sessions (token, uid, exp) VALUES (?, ?, ?)", token, me.uid, now + 30 * L.DAY);
    await run(env, "DELETE FROM sessions WHERE exp < ?", now);
    const u = await linkWallet(env, await one(env, "SELECT * FROM players WHERE uid = ?", me.uid));
    return { token, user: { username: u.username, wallet: u.wallet || null, walletFrom: u.walletFrom || null, admin: isAdmin(env, u) }, state: view({ ...L.newState(now), ...JSON.parse(u.s) }, now) };
  },
  "GET /api/me": async (req, env) => {
    const u = await auth(req, env), now = Date.now();
    await settle(env, now);
    const s = { ...L.newState(now), ...JSON.parse(u.s) };
    const mine = await one(env, "SELECT score FROM week_scores WHERE week_id = ? AND uid = ?", L.weekId(now), u.uid);
    return { user: { username: u.username, wallet: u.wallet || null, walletFrom: linked(req, env) ? "oasis" : null, admin: isAdmin(env, u) }, state: view(s, now), score: mine?.score || 0, week: L.weekId(now), siegeMap: L.endlessMap(L.weekId(now)) };
  },
  "POST /api/collect": async (req, env) => { const u = await auth(req, env), now = Date.now(); const { s, out } = await mutate(env, u.uid, (s) => { L.settle(s, now); return L.collect(s, now); }); return { got: out, state: view(s, now) }; },
  "POST /api/daily": async (req, env) => { const u = await auth(req, env), now = Date.now(); const { s, out } = await mutate(env, u.uid, (s) => L.daily(s, now)); if (!out.ok) bad(out.error); return { ...out, state: view(s, now) }; },
  "POST /api/build": async (req, env, body) => { const u = await auth(req, env), now = Date.now(); const { s, out } = await mutate(env, u.uid, (s) => L.upgrade(s, String(body.b || ""), now)); if (!out.ok) bad(out.error); return { ok: true, state: view(s, now) }; },
  "POST /api/battle/start": async (req, env, body) => {
    const u = await auth(req, env), now = Date.now();
    const { s, out } = await mutate(env, u.uid, (s) => L.startBattle(s, Number(body.ch) | 0, body.endless === true, now));
    if (!out.ok) bad(out.error);
    return { ok: true, ch: out.ch, endless: out.endless, mods: out.mods, week: L.weekId(now), state: view(s, now) };
  },
  // The phone sends the list of its actions; the server plays the same game and decides the result.
  "POST /api/battle/finish": async (req, env, body) => {
    const u = await auth(req, env), now = Date.now();
    const { s, out } = await mutate(env, u.uid, (s) => {
      const bt = s.bt; if (!bt) bad("noBattle");
      if (now - bt.at > L.BASE.BATTLE_MAX_MS) { s.bt = null; bad("battleExpired"); }
      const g = B.simulate(bt.ch, body.log, bt.endless, bt.mods);
      if (g.error) { s.bt = null; bad("badLog"); }
      const r = L.endBattle(s, g, now); r.wk = L.weekId(bt.at); return r;
    });
    if (out.endless) await bestScore(env, u.uid, out.wk, out.score, now);
    return { ...out, state: view(s, now) };
  },

  "GET /api/leaderboard": async (req, env) => {
    const now = Date.now(), wk = L.weekId(now); await settle(env, now);
    const paid = await paidIn(env, wk), treasury = L.floor4(paid * L.TREASURY_PCT);
    const top = await board(env, wk);
    return { week: wk, endsAt: L.weekEnd(wk), paidIn: paid, treasury, top: top.map((r, i) => ({ rank: i + 1, username: r.username, score: Math.floor(r.score), prize: L.prizeFor(i + 1, treasury) })), siegeMap: L.endlessMap(wk) };
  },
  "GET /api/week/mine": async (req, env) => {
    const u = await auth(req, env), now = Date.now(); await settle(env, now);
    const rows = await all(env, "SELECT week_id, rank, amount, status FROM payouts WHERE uid = ? ORDER BY week_id DESC LIMIT 12", u.uid);
    const sum = (st) => L.floor4(rows.filter((r) => st.includes(r.status)).reduce((a, r) => a + r.amount, 0));
    const cur = await one(env, "SELECT score FROM week_scores WHERE week_id = ? AND uid = ?", L.weekId(now), u.uid);
    let rank = null;
    if (cur?.score > 0) rank = 1 + (await one(env, "SELECT COUNT(*) AS n FROM week_scores WHERE week_id = ? AND score > 0 AND (score > ? OR (score = ? AND updated_at < (SELECT updated_at FROM week_scores WHERE week_id = ? AND uid = ?)))", L.weekId(now), cur.score, cur.score, L.weekId(now), u.uid)).n;
    return { score: cur?.score || 0, rank, waiting: sum(["waiting"]), requested: sum(["requested"]), sent: sum(["sent"]), history: rows };
  },
  "POST /api/wallet": async (req, env, body) => {
    const u = await auth(req, env);
    if (linked(req, env)) bad("oasisWallet"); // inside Pi Oasis the wallet is the one saved in Pi Oasis
    const w = String(body.wallet || "").trim();
    if (!L.isWallet(w)) bad("badWallet");
    await run(env, "UPDATE players SET wallet = ? WHERE uid = ?", w, u.uid);
    return { ok: true, wallet: w };
  },
  "POST /api/payout/request": async (req, env) => {
    const u = await auth(req, env), now = Date.now();
    if (!u.wallet) bad("needWallet");
    const sum = (await one(env, "SELECT COALESCE(SUM(amount), 0) AS x FROM payouts WHERE uid = ? AND status = 'waiting'", u.uid)).x;
    if (sum < L.MIN_WITHDRAW) bad("minWithdraw", 400, { min: L.MIN_WITHDRAW });
    const r = await run(env, "UPDATE payouts SET status = 'requested', wallet = ?, req_at = ? WHERE uid = ? AND status = 'waiting'", u.wallet, now, u.uid);
    return { ok: true, rows: r.meta.changes, amount: L.floor4(sum) };
  },

  // ----- payments -----
  "POST /api/payments/approve": async (req, env, body) => {
    const u = await auth(req, env), now = Date.now();
    const id = String(body.paymentId || ""); if (!id) bad("badPayment");
    const p = await pi(env, `/payments/${encodeURIComponent(id)}`);
    const { item, price } = await checkPayment(env, p, u.uid);
    if (env.PAYMENTS_LIVE === "0") bad("payClosed", 403);
    const s = { ...L.newState(now), ...JSON.parse(u.s) };
    const why = L.canBuy(s, item, now); if (why) bad(why);
    await run(env, "INSERT OR IGNORE INTO payments (id, uid, item, amount, status, created_at) VALUES (?, ?, ?, ?, 'pending', ?)", id, u.uid, item, price, now);
    if ((await one(env, "SELECT uid FROM payments WHERE id = ?", id)).uid !== u.uid) bad("notYours", 403);
    if (!p.status?.developer_approved) await pi(env, `/payments/${encodeURIComponent(id)}/approve`, { method: "POST", body: "{}" });
    await run(env, "UPDATE payments SET status = 'approved' WHERE id = ? AND status = 'pending'", id);
    return { ok: true };
  },
  "POST /api/payments/complete": async (req, env, body) => {
    const u = await auth(req, env), now = Date.now();
    if (!body.paymentId || !body.txid) bad("badPayment");
    await completePayment(env, String(body.paymentId), String(body.txid), u.uid);
    const fresh = await one(env, "SELECT s FROM players WHERE uid = ?", u.uid);
    return { ok: true, state: view({ ...L.newState(now), ...JSON.parse(fresh.s) }, now) };
  },
  // A payment that did not finish before (connection lost): re-checked with Pi and our own records
  "POST /api/payments/incomplete": async (req, env, body) => {
    const id = body.payment?.identifier; if (!id) return { ok: false };
    const own = await one(env, "SELECT uid FROM payments WHERE id = ?", String(id));
    if (!own) return { ok: false };
    const p = await pi(env, `/payments/${encodeURIComponent(String(id))}`);
    if (!p.transaction?.txid) return { ok: false };
    await completePayment(env, String(id), String(p.transaction.txid), null);
    return { ok: true };
  },

  // ----- public proof of payouts -----
  "GET /api/transparency": async (req, env) => {
    await settle(env, Date.now());
    const sum = async (st) => (await one(env, `SELECT COALESCE(SUM(amount), 0) AS x FROM payouts WHERE status IN (${st.map(() => "?").join(",")})`, ...st)).x;
    const recent = await all(env, "SELECT p.rank, p.amount, p.wallet, p.txid, p.sent_at, p.week_id, u.username FROM payouts p JOIN players u ON u.uid = p.uid WHERE p.status = 'sent' ORDER BY p.sent_at DESC LIMIT 20");
    return {
      paidIn: L.floor4((await one(env, "SELECT COALESCE(SUM(amount), 0) AS x FROM payments WHERE status = 'completed'")).x),
      won: L.floor4(await sum(["waiting", "requested", "sent"])), sent: L.floor4(await sum(["sent"])), requested: L.floor4(await sum(["requested"])), waiting: L.floor4(await sum(["waiting"])),
      recent: recent.map((r) => ({ week: r.week_id, rank: r.rank, username: r.username, amount: r.amount, to: L.shortAddr(r.wallet), at: r.sent_at, txid: L.isTx(r.txid) ? r.txid : null, url: L.isTx(r.txid) ? `https://blockexplorer.minepi.com/mainnet/transactions/${r.txid}` : null })),
    };
  },

  // ----- owner -----
  "GET /api/owner/payouts": async (req, env) => {
    await admin(req, env); await settle(env, Date.now());
    const rows = await all(env, "SELECT p.week_id, p.uid, p.rank, p.amount, p.status, p.wallet, p.req_at, u.username, u.s FROM payouts p JOIN players u ON u.uid = p.uid WHERE p.status = 'requested' ORDER BY p.req_at");
    const now = Date.now(), by = {};
    for (const r of rows) {
      const g = (by[r.uid] ||= { username: r.username, wallet: r.wallet, total: 0, weeks: [], priority: !!L.tierOf({ ...L.newState(now), ...JSON.parse(r.s) }, now)?.priority, reqAt: r.req_at });
      g.total = L.floor4(g.total + r.amount); g.weeks.push(r.week_id);
    }
    const waiting = (await one(env, "SELECT COALESCE(SUM(amount), 0) AS x FROM payouts WHERE status = 'waiting'")).x;
    return { players: Object.values(by).sort((a, b) => Number(b.priority) - Number(a.priority) || a.reqAt - b.reqAt), toSend: L.floor4(Object.values(by).reduce((a, g) => a + g.total, 0)), waiting: L.floor4(waiting) };
  },
  "POST /api/owner/sent": async (req, env, body) => {
    await admin(req, env);
    const txid = body.txid ? String(body.txid).trim().toLowerCase() : null;
    if (txid && !L.isTx(txid)) bad("badTx");
    if (!txid && body.noProof !== true) bad("txRequired");
    const u = await one(env, "SELECT uid FROM players WHERE username = ?", String(body.username || ""));
    if (!u) bad("noUser", 404);
    const r = await run(env, "UPDATE payouts SET status = 'sent', txid = ?, sent_at = ? WHERE uid = ? AND status = 'requested'", txid, Date.now(), u.uid);
    return { ok: true, rows: r.meta.changes };
  },
  "POST /api/owner/unrequest": async (req, env, body) => {
    await admin(req, env);
    const u = await one(env, "SELECT uid FROM players WHERE username = ?", String(body.username || "")); if (!u) bad("noUser", 404);
    const r = await run(env, "UPDATE payouts SET status = 'waiting', wallet = NULL, req_at = NULL WHERE uid = ? AND status = 'requested'", u.uid);
    return { ok: true, rows: r.meta.changes };
  },
};

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname === "/validation-key.txt") return new Response(env.VALIDATION_KEY || "", { headers: { "Content-Type": "text/plain" } });
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    const handler = routes[`${req.method} ${url.pathname}`];
    if (!handler) return json({ error: "notFound" }, 404);
    try {
      await ensureSchema(env);
      let body = {};
      if (req.method === "POST") { const text = await req.text(); if (text.length > 20000) bad("badRequest"); if (text) body = JSON.parse(text); }
      return json(await handler(req, env, body));
    } catch (e) {
      if (e instanceof HttpError) return json(e.vars ? { error: e.code, vars: e.vars } : { error: e.code }, e.status);
      if (e instanceof SyntaxError) return json({ error: "badRequest" }, 400);
      console.error(e && e.stack);
      return json({ error: "server" }, 500);
    }
  },
  async scheduled(event, env) { await ensureSchema(env); await settle(env, Date.now()); },
};
