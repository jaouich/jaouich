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
ok((await call("GET", "/api/me")).s === 401, "no session refused");
const A = await login("tA"); ok(!!A, "login");
{ const rk = await worker.fetch(new Request("https://x/validation-key.txt"), { ...env, VALIDATION_KEY: "abc" }); ok((await rk.text()) === "abc", "validation key served"); const r0 = await worker.fetch(new Request("https://x/validation-key.txt"), env); ok(r0.status === 404, "no key -> 404"); }
const cfg = await call("GET", "/api/config"); ok(cfg.catalog.premium_30.price === 2, "config has catalog");

// payments
mkPay("p1", "uA", "boost", 0.1); ok((await call("POST", "/api/payments/approve", { paymentId: "p1" }, A)).error === "badAmount", "wrong amount refused");
mkPay("p2", "uB", "boost", 1); ok((await call("POST", "/api/payments/approve", { paymentId: "p2" }, A)).error === "notYours", "other user's payment refused");
mkPay("p3", "uA", "nope", 1); ok((await call("POST", "/api/payments/approve", { paymentId: "p3" }, A)).error === "badItem", "unknown item refused");
let r = await buy(A, "p4", "uA", "coins_pack", 0.5); ok(r.s === 200 && r.state.coins === 500, "coins pack grants 500");
await call("POST", "/api/payments/complete", { paymentId: "p4", txid: pays.p4.transaction.txid }, A);
ok((await call("GET", "/api/me", null, A)).state.coins === 500, "same payment never granted twice");
r = await buy(A, "p5", "uA", "premium_30", 2); const u1 = r.state.premium_until; ok(r.state.premium && u1 > Date.now() + 29 * DAY, "premium 30 days");
r = await buy(A, "p6", "uA", "premium_30", 2); ok(Math.abs(r.state.premium_until - u1 - 30 * DAY) < 5, "premium stacks");
r = await buy(A, "p7", "uA", "skin_gold", 1); ok(r.state.skin === "skin_gold", "gold skin equipped");
mkPay("p8", "uA", "skin_gold", 1); ok((await call("POST", "/api/payments/approve", { paymentId: "p8" }, A)).error === "owned", "gold skin not sold twice");
r = await buy(A, "p9", "uA", "boost", 1); ok(r.state.boosts === 5, "boost +5");
r = await buy(A, "p10", "uA", "extra_lives", 0.5); ok(r.state.extra === 3, "extra lives +3");
// closed
{ const closed = { ...env, PAYMENTS_LIVE: "0" }; r = await buy(A, "p11", "uA", "boost", 1, closed); ok(r.error === "payClosed", "PAYMENTS_LIVE 0 refuses"); }

// run
r = await call("POST", "/api/run/start", {}, A); ok(r.lives === 3 + 1 + 3 && r.state.extra === 0, "run lives: 3 + premium + 3 extra");
ok((await call("POST", "/api/run/end", { score: 1e9, coins: 1e9, boostsUsed: 99 }, A)).state.coins <= 500 + 20, "caps score/coins");
ok((await call("POST", "/api/run/end", { score: 1, coins: 1 }, A)).error === "noRun", "end without start refused");
r = await buy(A, "p12", "uA", "boost", 1); r = await call("POST", "/api/run/start", {}, A); ok(r.lives === 4, "next run without extra lives");
r = await call("POST", "/api/run/end", { score: 10, coins: 2, boostsUsed: 1 }, A); ok(r.state.boosts === 4 && r.state.best >= 10, "boost used once, best saved");
ok((await call("POST", "/api/skin", { skin: "nope" }, A)).error === "badItem", "cannot equip unowned skin");
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
