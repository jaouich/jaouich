// In-process test: the Worker with SQLite as D1 and a fake Pi API.
import { DatabaseSync } from "node:sqlite";
import worker from "../src/worker.js";
import { DAY } from "../public/shared.js";
const db = new DatabaseSync(":memory:");
const mk = (sql, p = []) => ({ bind: (...b) => mk(sql, b), first: async () => db.prepare(sql).get(...p) ?? null, all: async () => ({ results: db.prepare(sql).all(...p) }), run: async () => { const r = db.prepare(sql).run(...p); return { meta: { changes: Number(r.changes) } }; } });
const env = { DB: { prepare: (s) => mk(s) }, PI_API_KEY: "KEY", PAYMENTS_LIVE: "1", ASSETS: { fetch: async () => new Response("x") } };
const users = { tA: { uid: "uA", username: "alice" }, tB: { uid: "uB", username: "bob" } };
const pays = {};
globalThis.fetch = async (url, o = {}) => {
  const u = String(url), J = (x, s = 200) => new Response(JSON.stringify(x), { status: s });
  if (u.endsWith("/v2/me")) { const t = String(o.headers?.Authorization || "").replace("Bearer ", ""); return users[t] ? J(users[t]) : J({}, 401); }
  if (o.headers?.Authorization !== "Key KEY") return J({}, 401);
  let m;
  if ((m = u.match(/payments\/([^/]+)\/approve$/))) { pays[m[1]].status.developer_approved = true; return J(pays[m[1]]); }
  if ((m = u.match(/payments\/([^/]+)\/complete$/))) { pays[m[1]].status.developer_completed = true; return J(pays[m[1]]); }
  if ((m = u.match(/payments\/([^/]+)$/))) return pays[m[1]] ? J(pays[m[1]]) : J({}, 404);
  return J({}, 404);
};
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const call = async (method, path, body, token, e = env) => { const r = await worker.fetch(new Request("https://x" + path, { method, headers: token ? { authorization: "Bearer " + token } : {}, body: body ? JSON.stringify(body) : undefined }), e); return { s: r.status, ...(await r.json()) }; };
const login = async (t) => (await call("POST", "/api/auth", { accessToken: t })).token;
const mkPay = (id, uid, item, amount) => { pays[id] = { identifier: id, user_uid: uid, amount, direction: "user_to_app", metadata: { item }, status: { developer_approved: false, developer_completed: false }, transaction: { txid: "a".repeat(60) + id.padEnd(4, "0") } }; };
const buy = async (tok, id, uid, item, amount, e = env) => { mkPay(id, uid, item, amount); const a = await call("POST", "/api/payments/approve", { paymentId: id }, tok, e); if (a.s !== 200) return a; return call("POST", "/api/payments/complete", { paymentId: id, txid: pays[id].transaction.txid }, tok, e); };

ok((await call("POST", "/api/auth", { accessToken: "bad" })).s === 401, "bad token refused");
const A = await login("tA"); ok(!!A, "login");
{ const rk = await worker.fetch(new Request("https://x/validation-key.txt"), { ...env, VALIDATION_KEY: "abc" }); ok((await rk.text()) === "abc", "validation key served"); const r0 = await worker.fetch(new Request("https://x/validation-key.txt"), env); ok(r0.status === 404, "no key -> 404"); }
const cfg = await call("GET", "/api/config"); ok(cfg.catalog.empire.price === 3, "config has catalog");

// payments
mkPay("p1", "uA", "hero", 0.1); ok((await call("POST", "/api/payments/approve", { paymentId: "p1" }, A)).error === "badAmount", "wrong amount refused");
mkPay("p2", "uB", "hero", 1); ok((await call("POST", "/api/payments/approve", { paymentId: "p2" }, A)).error === "notYours", "other user's payment refused");
mkPay("p3", "uA", "nope", 1); ok((await call("POST", "/api/payments/approve", { paymentId: "p3" }, A)).error === "badItem", "unknown item refused");
let r = await buy(A, "p4", "uA", "gems150", 0.25); ok(r.s === 200, "gems150 paid");
await call("POST", "/api/payments/complete", { paymentId: "p4", txid: pays.p4.transaction.txid }, A);
r = await call("POST", "/api/claim", {}, A); ok(r.items.length === 1 && r.items[0] === "gems150", "claim hands out the pack once");
r = await call("POST", "/api/claim", {}, A); ok(r.items.length === 0 && r.dailyGems === 0, "second claim is empty");
await buy(A, "p5", "uA", "empire", 3); await buy(A, "p6", "uA", "starter", 0.1);
r = await call("POST", "/api/claim", {}, A); ok(r.items.join() === "empire,starter", "several packs claimed together");
// monthly card: 20 gems a day, 30 days
await buy(A, "p7", "uA", "monthly", 0.5);
r = await call("POST", "/api/claim", {}, A); ok(r.dailyGems === 20 && r.dailyLeft === 29, "monthly: first day's gems right away");
r = await call("POST", "/api/claim", {}, A); ok(r.dailyGems === 0, "monthly: not twice on the same day");
{ const real = Date.now; Date.now = () => real() + 3 * DAY; r = await call("POST", "/api/claim", {}, A); Date.now = real; ok(r.dailyGems === 60 && r.dailyLeft === 26, "monthly: 3 days later = 60 gems"); }
{ const real = Date.now; Date.now = () => real() + 29 * DAY; r = await call("POST", "/api/claim", {}, A); Date.now = real; ok(r.dailyGems === 26 * 20 && r.dailyLeft === 0, "monthly: ends after 30 days in total"); }
{ const closed = { ...env, PAYMENTS_LIVE: "0" }; r = await buy(A, "p8", "uA", "hero", 1, closed); ok(r.error === "payClosed", "PAYMENTS_LIVE 0 refuses"); }
ok((await call("POST", "/api/claim", {})).s === 401, "claim needs a session");

// world: saving, rankings, battles
const sync = (tok, over = {}) => call("POST", "/api/syncCity", { name: "Al", kingdom: "K", avatar: "👑", power: 900, trophies: 99999, furnace: 2, buildings: 12, armySpace: 20, stateJson: JSON.stringify({ gems: 5, shieldUntil: 0 }), ...over }, tok);
r = await sync(A); ok(r.trophies === 0, "trophies cannot be set by the browser");
let w = await call("GET", "/api/getWorld", null, A); ok(JSON.parse(w.savedState).gems === 5 && w.me.trophies === 0, "city is saved and loaded back");
ok((await call("GET", "/api/getWorld")).s === 401, "world needs a session");
const B = await login("tB"); await sync(B, { name: "Bo", power: 800 });
w = await call("GET", "/api/getWorld", null, A); const bob = w.players.find((p) => !p.mine);
ok(w.players.length === 2 && bob && bob.name === "Bo" && w.players.find((p) => p.mine), "ranking lists both cities");
r = await call("POST", "/api/recordBattle", { defenderId: bob.id, defenderName: "x", stars: 3, lootGold: 1e9, lootFood: 5 }, A);
ok(r.attackerTrophies === 29 && r.trophyDelta === 29, "3 stars: +29 trophies");
w = await call("GET", "/api/getWorld", null, B); ok(w.me.trophies === 0 && w.reports[0].mineDefender && w.reports[0].lootGold === 40000, "defender sees the report, loot capped");
ok((await call("POST", "/api/recordBattle", { defenderId: bob.id, stars: 1 }, A)).error === "tooSoon", "same target twice in a minute refused");
w = await call("GET", "/api/getWorld", null, A); const me = w.players.find((p) => p.mine);
ok((await call("POST", "/api/recordBattle", { defenderId: me.id, stars: 1 }, A)).error === "badTarget", "cannot attack yourself");
r = await call("POST", "/api/recordBattle", { defenderId: 0, defenderName: "Rival", stars: 0 }, A); ok(r.trophyDelta === -8 && r.attackerTrophies === 21, "lost attack on a rival: -8");
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
