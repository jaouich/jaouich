// Frost Empire: Worker + D1 (Pi Mainnet only). The server owns what was paid for; the game applies it once via /api/claim.
import { CATALOG, DAY, fresh, grant, claim } from "../public/shared.js";

const PI_API = "https://api.minepi.com/v2";
class HttpError extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } }
const bad = (code, status = 400) => { throw new HttpError(status, code); };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS players (uid TEXT PRIMARY KEY, username TEXT NOT NULL, ver INTEGER NOT NULL DEFAULT 0, s TEXT NOT NULL, created_at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, uid TEXT NOT NULL, exp INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS payments (id TEXT PRIMARY KEY, uid TEXT NOT NULL, item TEXT NOT NULL, amount REAL NOT NULL, status TEXT NOT NULL, granted INTEGER NOT NULL DEFAULT 0, txid TEXT, created_at INTEGER NOT NULL, completed_at INTEGER)",
  "CREATE TABLE IF NOT EXISTS cities (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL UNIQUE, name TEXT NOT NULL, kingdom TEXT NOT NULL, avatar TEXT NOT NULL, power INTEGER NOT NULL DEFAULT 0, trophies INTEGER NOT NULL DEFAULT 0, furnace INTEGER NOT NULL DEFAULT 1, buildings INTEGER NOT NULL DEFAULT 0, army_space INTEGER NOT NULL DEFAULT 0, shield_until INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, state TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS reports (id INTEGER PRIMARY KEY AUTOINCREMENT, attacker_uid TEXT NOT NULL, defender_uid TEXT, attacker_name TEXT NOT NULL, defender_name TEXT NOT NULL, stars INTEGER NOT NULL, loot_gold INTEGER NOT NULL, loot_food INTEGER NOT NULL, trophy_delta INTEGER NOT NULL, created_at INTEGER NOT NULL)",
];
const ready = new WeakSet();
async function ensureSchema(env) { if (ready.has(env.DB)) return; for (const q of SCHEMA) await env.DB.prepare(q).run(); ready.add(env.DB); }
const one = (env, sql, ...p) => env.DB.prepare(sql).bind(...p).first();
const run = (env, sql, ...p) => env.DB.prepare(sql).bind(...p).run();

// ---------- Pi ----------
async function pi(env, path, init = {}) {
  const r = await fetch(PI_API + path, { ...init, headers: { Authorization: `Key ${env.PI_API_KEY}`, "Content-Type": "application/json" } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) bad("piError", r.status >= 500 ? 502 : 400);
  return d;
}
// The Pi Platform itself says who the access token belongs to. Nothing the browser says about who it is is trusted.
async function verifyPiUser(token) {
  let u = null;
  try {
    const r = await fetch(PI_API + "/me", { headers: { Authorization: `Bearer ${token}` } });
    const d = await r.json().catch(() => ({}));
    if (r.ok && d && d.uid && d.username) u = { uid: String(d.uid), username: String(d.username) };
  } catch (e) {}
  if (!u) bad("session", 401);
  return u;
}

// ---------- sessions and state ----------
const rand = () => crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
async function auth(req, env) {
  const t = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
  if (!t) bad("session", 401);
  const s = await one(env, "SELECT uid, exp FROM sessions WHERE token = ?", t);
  if (!s || s.exp < Date.now()) bad("session", 401);
  const u = await one(env, "SELECT * FROM players WHERE uid = ?", s.uid);
  if (!u) bad("session", 401);
  return u;
}
// Compare-and-set: two requests at once can never both write from the same old state.
async function mutate(env, uid, fn) {
  for (let i = 0; i < 6; i++) {
    const row = await one(env, "SELECT ver, s FROM players WHERE uid = ?", uid);
    if (!row) bad("session", 401);
    const s = { ...fresh(), ...JSON.parse(row.s) };
    const out = await fn(s);
    const r = await run(env, "UPDATE players SET s = ?, ver = ver + 1 WHERE uid = ? AND ver = ?", JSON.stringify(s), uid, row.ver);
    if (r.meta.changes === 1) return { s, out };
  }
  bad("busy", 503);
}

// ---------- payments ----------
async function checkPayment(p, uid) {
  const item = String(p.metadata?.item || "");
  const cat = CATALOG[item];
  if (!cat) bad("badItem");
  if (String(p.user_uid) !== String(uid)) bad("notYours", 403);
  if (Math.abs(Number(p.amount) - cat.price) > 1e-9) bad("badAmount");
  if (p.direction && p.direction !== "user_to_app") bad("badItem");
  return { item, price: cat.price };
}
async function completePayment(env, id, txid, uid) {
  const p = await pi(env, `/payments/${encodeURIComponent(id)}`);
  const owner = await one(env, "SELECT uid FROM payments WHERE id = ?", id);
  if (!owner) bad("badPayment", 404);
  if (uid && owner.uid !== uid) bad("notYours", 403);
  const real = p.transaction?.txid;
  if (!real || (txid && real !== txid)) bad("badPayment");
  if (!p.status?.developer_approved) bad("badPayment");
  const { item, price } = await checkPayment(p, owner.uid);
  if (!p.status?.developer_completed) await pi(env, `/payments/${encodeURIComponent(id)}/complete`, { method: "POST", body: JSON.stringify({ txid: real }) });
  const now = Date.now();
  await run(env, "UPDATE payments SET status = 'completed', txid = ?, completed_at = COALESCE(completed_at, ?) WHERE id = ?", real, now, id);
  // claim first, grant second: one payment is granted once; a failed grant is released so a retry can finish it
  const claim = await run(env, "UPDATE payments SET granted = 1 WHERE id = ? AND granted = 0", id);
  if (claim.meta.changes !== 1) return { item, again: true };
  try { await mutate(env, owner.uid, (s) => { if (!grant(s, item, now)) bad("badItem"); }); }
  catch (e) { await run(env, "UPDATE payments SET granted = 0 WHERE id = ?", id); throw e; }
  return { item, price };
}

// ---------- routes ----------
const routes = {
  "GET /api/config": async (req, env) => ({ catalog: CATALOG, live: env.PAYMENTS_LIVE !== "0" }),

  "POST /api/auth": async (req, env, body) => {
    if (!body.accessToken) bad("session", 401);
    const me = await verifyPiUser(String(body.accessToken)), now = Date.now();
    await run(env, "INSERT OR IGNORE INTO players (uid, username, s, created_at) VALUES (?, ?, ?, ?)", me.uid, me.username, JSON.stringify(fresh()), now);
    await run(env, "UPDATE players SET username = ? WHERE uid = ?", me.username, me.uid);
    const token = rand();
    await run(env, "INSERT INTO sessions (token, uid, exp) VALUES (?, ?, ?)", token, me.uid, now + 30 * DAY);
    return { token, user: { username: me.username } };
  },
  // The game asks what it is owed. Each paid pack and each day of the monthly card is handed out once.
  "POST /api/claim": async (req, env) => {
    const u = await auth(req, env), now = Date.now();
    const { out } = await mutate(env, u.uid, (s) => claim(s, now));
    return out;
  },

  // ----- the shared world: saved city, rankings and battles between players -----
  "GET /api/getWorld": async (req, env) => {
    const u = await auth(req, env);
    const me = await one(env, "SELECT * FROM cities WHERE uid = ?", u.uid);
    const rows = (await env.DB.prepare("SELECT * FROM cities WHERE updated_at > ? ORDER BY trophies DESC, power DESC LIMIT 50").bind(Date.now() - 30 * DAY).all()).results;
    const reps = (await env.DB.prepare("SELECT * FROM reports ORDER BY id DESC LIMIT 30").all()).results;
    return {
      players: rows.map((c) => ({ id: c.id, name: c.name, kingdom: c.kingdom, avatar: c.avatar, power: c.power, trophies: c.trophies, furnace: c.furnace, buildings: c.buildings, armySpace: c.army_space, shieldUntil: c.shield_until > Date.now() ? new Date(c.shield_until).toISOString() : null, updatedAt: new Date(c.updated_at).toISOString(), mine: c.uid === u.uid })),
      reports: reps.map((r) => ({ id: r.id, attackerName: r.attacker_name, defenderName: r.defender_name, stars: r.stars, lootGold: r.loot_gold, lootFood: r.loot_food, trophyDelta: r.trophy_delta, mineAttacker: r.attacker_uid === u.uid, mineDefender: r.defender_uid === u.uid })),
      savedState: me ? me.state : null,
      me: me ? { trophies: me.trophies } : null,
    };
  },
  "POST /api/syncCity": async (req, env, body) => {
    const u = await auth(req, env), now = Date.now();
    const str = (v, n, d) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : d);
    const int = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
    const state = typeof body.stateJson === "string" ? body.stateJson.slice(0, 89000) : "";
    let shield = 0; try { shield = Math.max(0, Math.min(now + 7 * DAY, Number(JSON.parse(state).shieldUntil) || 0)); } catch (e) { return { trophies: 0 }; }
    await run(env, "INSERT OR IGNORE INTO cities (uid, name, kingdom, avatar, updated_at, state) VALUES (?, ?, ?, ?, ?, ?)", u.uid, u.username, "Frost Empire", "👑", now, state);
    // Trophies are never taken from the browser: only battles change them (see recordBattle).
    await run(env, "UPDATE cities SET name = ?, kingdom = ?, avatar = ?, power = ?, furnace = ?, buildings = ?, army_space = ?, shield_until = ?, updated_at = ?, state = ? WHERE uid = ?",
      str(body.name, 24, u.username), str(body.kingdom, 24, "Frost Empire"), str(body.avatar, 8, "👑"), int(body.power, 1e7), Math.max(1, int(body.furnace, 50)), int(body.buildings, 500), int(body.armySpace, 1e6), shield, now, state, u.uid);
    const c = await one(env, "SELECT trophies FROM cities WHERE uid = ?", u.uid);
    return { trophies: c.trophies };
  },
  "POST /api/recordBattle": async (req, env, body) => {
    const u = await auth(req, env), now = Date.now();
    const me = await one(env, "SELECT * FROM cities WHERE uid = ?", u.uid);
    if (!me) bad("noCity", 409);
    const stars = Math.max(0, Math.min(3, Math.floor(Number(body.stars) || 0)));
    const delta = stars > 0 ? 14 + stars * 5 : -Math.min(8, me.trophies);
    const defId = Math.floor(Number(body.defenderId) || 0);
    const def = defId > 0 ? await one(env, "SELECT * FROM cities WHERE id = ?", defId) : null;
    if (def && def.uid === u.uid) bad("badTarget");
    // the same attacker may hit the same player at most once a minute
    if (def && await one(env, "SELECT id FROM reports WHERE attacker_uid = ? AND defender_uid = ? AND created_at > ?", u.uid, def.uid, now - 60000)) bad("tooSoon", 429);
    const loot = (v) => Math.max(0, Math.min(40000, Math.floor(Number(v) || 0)));
    await run(env, "UPDATE cities SET trophies = MAX(0, trophies + ?) WHERE uid = ?", delta, u.uid);
    if (def) await run(env, "UPDATE cities SET trophies = MAX(0, trophies + ?) WHERE uid = ?", stars > 0 ? -(4 + stars * 4) : 10, def.uid);
    await run(env, "INSERT INTO reports (attacker_uid, defender_uid, attacker_name, defender_name, stars, loot_gold, loot_food, trophy_delta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", u.uid, def ? def.uid : null, me.name, def ? def.name : String(body.defenderName || "?").slice(0, 60), stars, loot(body.lootGold), loot(body.lootFood), delta, now);
    const after = await one(env, "SELECT trophies FROM cities WHERE uid = ?", u.uid);
    return { attackerTrophies: after.trophies, trophyDelta: delta };
  },

  // ----- payments -----
  "POST /api/payments/approve": async (req, env, body) => {
    const u = await auth(req, env), now = Date.now();
    const id = String(body.paymentId || ""); if (!id) bad("badPayment");
    const p = await pi(env, `/payments/${encodeURIComponent(id)}`);
    const { item, price } = await checkPayment(p, u.uid);
    if (env.PAYMENTS_LIVE === "0") bad("payClosed", 403);
        await run(env, "INSERT OR IGNORE INTO payments (id, uid, item, amount, status, created_at) VALUES (?, ?, ?, ?, 'pending', ?)", id, u.uid, item, price, now);
    if ((await one(env, "SELECT uid FROM payments WHERE id = ?", id)).uid !== u.uid) bad("notYours", 403);
    if (!p.status?.developer_approved) await pi(env, `/payments/${encodeURIComponent(id)}/approve`, { method: "POST", body: "{}" });
    await run(env, "UPDATE payments SET status = 'approved' WHERE id = ? AND status = 'pending'", id);
    return { ok: true };
  },
  "POST /api/payments/complete": async (req, env, body) => {
    const u = await auth(req, env);
    if (!body.paymentId || !body.txid) bad("badPayment");
    await completePayment(env, String(body.paymentId), String(body.txid), u.uid);
    return { ok: true };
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
};

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/validation-key.txt") return env.VALIDATION_KEY ? new Response(env.VALIDATION_KEY, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" } }) : new Response("not found", { status: 404 });
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    const handler = routes[`${req.method} ${url.pathname}`];
    if (!handler) return json({ error: "notFound" }, 404);
    try {
      await ensureSchema(env);
      let body = {};
      if (req.method === "POST") { const text = await req.text(); if (text.length > 20000) bad("badRequest"); if (text) body = JSON.parse(text); }
      return json(await handler(req, env, body));
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.code }, e.status);
      if (e instanceof SyntaxError) return json({ error: "badRequest" }, 400);
      console.error(e && e.stack);
      return json({ error: "server" }, 500);
    }
  },
};
