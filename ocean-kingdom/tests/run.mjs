// In-process test: the Worker with SQLite as D1 and a fake Pi API.
import { DatabaseSync } from "node:sqlite";
import worker from "../src/worker.js";
import * as L from "../public/logic.js";
const db = new DatabaseSync(":memory:");
const mk = (sql, p = []) => ({ bind: (...b) => mk(sql, b), first: async () => db.prepare(sql).get(...p) ?? null, all: async () => ({ results: db.prepare(sql).all(...p) }), run: async () => { const r = db.prepare(sql).run(...p); return { meta: { changes: Number(r.changes) } }; } });
const env = { DB: { prepare: (s) => mk(s) }, PI_API_KEY: "KEY", ADMIN_USERNAMES: "boss", ASSETS: { fetch: async () => new Response("x") } };
const users = { tA: { uid: "uA", username: "alice" }, tB: { uid: "uB", username: "bob" }, tBoss: { uid: "uBoss", username: "boss" } };
const pays = {}; let calls = [];
globalThis.fetch = async (url, o = {}) => {
  const u = String(url), J = (x, s = 200) => new Response(JSON.stringify(x), { status: s });
  if (u.endsWith("/v2/me")) { const t = (o.headers.Authorization || "").replace("Bearer ", ""); return users[t] ? J(users[t]) : J({}, 401); }
  if (o.headers?.Authorization !== "Key KEY") return J({}, 401);
  let m;
  if ((m = u.match(/payments\/([^/]+)\/approve$/))) { pays[m[1]].status.developer_approved = true; calls.push("approve"); return J(pays[m[1]]); }
  if ((m = u.match(/payments\/([^/]+)\/complete$/))) { pays[m[1]].status.developer_completed = true; calls.push("complete"); return J(pays[m[1]]); }
  if ((m = u.match(/payments\/([^/]+)$/))) return pays[m[1]] ? J(pays[m[1]]) : J({}, 404);
  return J({}, 404);
};
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const call = async (method, path, body, token, hdr = {}) => { const r = await worker.fetch(new Request("https://x" + path, { method, headers: { ...(token ? { authorization: "Bearer " + token } : {}), ...hdr }, body: body ? JSON.stringify(body) : undefined }), env); return { s: r.status, ...(await r.json()) }; };
const login = async (t) => (await call("POST", "/api/auth", { accessToken: t })).token;
const mkPay = (id, uid, item, amount, txid = true) => { pays[id] = { identifier: id, user_uid: uid, amount, direction: "user_to_app", metadata: { item }, status: { developer_approved: false, developer_completed: false }, transaction: txid ? { txid: "a".repeat(63) + id.length } : null }; };
const buy = async (tok, id, uid, item, amount) => { mkPay(id, uid, item, amount); const a = await call("POST", "/api/payments/approve", { paymentId: id }, tok); if (a.s !== 200) return a; return call("POST", "/api/payments/complete", { paymentId: id, txid: pays[id].transaction.txid }, tok); };

// auth
ok((await call("POST", "/api/auth", { accessToken: "bad" })).s === 401, "bad token refused");
const A = await login("tA"), B = await login("tB"), BOSS = await login("tBoss");
ok(A && B, "login");
ok((await call("GET", "/api/me")).s === 401, "no session refused");
// tapping: server decides
let r = await call("POST", "/api/tap", { n: 5 }, A);
ok(r.s === 200 && r.taps >= 1 && r.taps <= 5 && r.state.pts > 0, "tap works");
const t1 = r.state.pts;
r = await call("POST", "/api/tap", { n: 60 }, A);
ok(r.taps <= 4 || r.refused, "tapping faster than a human is cut: " + r.taps);
r = await call("POST", "/api/tap", { n: 5 }, A); ok(r.state.energy <= 100, "energy never above max");
// payments: verification
mkPay("p1", "uA", "sub:ABYSS", 1);
ok((await call("POST", "/api/payments/approve", { paymentId: "p1" }, A)).error === "badAmount", "wrong amount refused");
mkPay("p2", "uB", "sub:ABYSS", 7);
ok((await call("POST", "/api/payments/approve", { paymentId: "p2" }, A)).error === "notYours", "someone else's payment refused");
mkPay("p3", "uA", "sub:FAKE", 7);
ok((await call("POST", "/api/payments/approve", { paymentId: "p3" }, A)).error === "badItem", "unknown item refused");
r = await buy(A, "p4", "uA", "sub:ABYSS", 7);
ok(r.s === 200 && r.state.tier === "ABYSS" && r.state.maxEnergy === 220 && r.state.golden === 5, "Abyss grants its perks");
const again = await call("POST", "/api/payments/complete", { paymentId: "p4", txid: pays.p4.transaction.txid }, A);
const me = await call("GET", "/api/me", null, A);
ok(again.s === 200 && me.state.subUntil === r.state.subUntil, "same payment never granted twice");
mkPay("p5", "uA", "sub:CORAL", 1);
ok((await call("POST", "/api/payments/approve", { paymentId: "p5" }, A)).error === "lowerTier", "downgrade refused before paying");
r = await buy(A, "p6", "uA", "sub:ABYSS", 7);
ok(r.state.subUntil - me.state.subUntil === 30 * L.DAY, "renewal adds 30 days");
r = await buy(A, "p7", "uA", "creature:Clownfish", 1); r = await buy(A, "p8", "uA", "creature:Clownfish", 1);
ok(r.state.creatures.Clownfish === 2 && r.state.perHour === 2 * 50 * 2, "creatures stack and Abyss doubles their income");
// parallel completions of the same payment: one grant
mkPay("p9", "uA", "creature:Octopus", 3);
await call("POST", "/api/payments/approve", { paymentId: "p9" }, A);
await Promise.all([1, 2, 3].map(() => call("POST", "/api/payments/complete", { paymentId: "p9", txid: pays.p9.transaction.txid }, A)));
ok((await call("GET", "/api/me", null, A)).state.creatures.Octopus === 1, "3 parallel completes -> 1 card");
// parallel taps: never more energy than exists
const C = await login("tB");
const rs = await Promise.all(Array.from({ length: 8 }, () => call("POST", "/api/tap", { n: 3 }, C)));
const total = rs.filter((x) => x.s === 200).reduce((a, x) => a + x.taps, 0);
ok(total <= 100 + 3, "parallel taps respect energy: " + total);
// daily, refill, coll
r = await call("POST", "/api/daily", {}, A); ok(r.s === 200 && r.pearls === 20 + 400 && r.streak === 1, "daily gives free + Abyss pearls");
ok((await call("POST", "/api/daily", {}, A)).error === "dailyDone", "daily once");
ok((await call("POST", "/api/coll", {}, B)).error === "needPearls", "coll needs pearls");
// wallet, treasury and payouts: fabricate a finished week
const wk = L.weekId(Date.now()) - 1;
db.prepare("UPDATE payments SET week_id = ?").run(wk); // all payments above count for last week
const paid = db.prepare("SELECT SUM(amount) x FROM payments WHERE status='completed'").get().x;
db.prepare("INSERT INTO week_scores (week_id, uid, score, updated_at) VALUES (?, 'uA', 500, 1), (?, 'uB', 300, 2), (?, 'uBoss', 0, 3)").run(wk, wk, wk);
const lb = await call("GET", "/api/leaderboard");
ok(lb.treasury === 0 && lb.top[0].rank === 1 && lb.top.every((x) => x.prize === 0), "no Pi paid this week: no treasury, no prizes");
const tr = await call("GET", "/api/transparency");
const treasury = L.floor4(paid * 0.1);
ok(Math.abs(tr.won - (L.prizeFor(1, treasury) + L.prizeFor(2, treasury))) < 1e-6, `won = prizes of rank 1+2 (${tr.won})`);
ok(tr.paidIn === L.floor4(paid), "paid in total shown");
const m1 = await call("GET", "/api/week/mine", null, A); ok(m1.waiting === L.prizeFor(1, treasury), "alice waits for rank 1 prize");
ok((await call("POST", "/api/payout/request", {}, A)).error === "needWallet", "withdraw needs a wallet");
ok((await call("POST", "/api/wallet", { wallet: "Gbad" }, A)).error === "badWallet", "wallet validated");
const W = "G" + "A".repeat(55);
ok((await call("POST", "/api/wallet", { wallet: W }, A)).ok, "wallet saved");
const rq = await call("POST", "/api/payout/request", {}, A);
if (L.prizeFor(1, treasury) < L.MIN_WITHDRAW) ok(rq.error === "minWithdraw", "below the minimum: refused"); else ok(rq.ok, "request ok");
// force the minimum so the owner flow can be tested
db.prepare("UPDATE payouts SET amount = 5 WHERE uid = 'uA'").run();
ok((await call("POST", "/api/payout/request", {}, A)).ok, "withdrawal requested");
ok((await call("GET", "/api/owner/payouts", null, A)).error === "forbidden", "player can't open owner list");
let ol = await call("GET", "/api/owner/payouts", null, BOSS); ok(ol.players.length === 1 && ol.players[0].wallet === W && ol.players[0].priority === false, "owner sees the address; Abyss is not priority");
ok((await call("GET", "/api/owner/payouts", null, null, { "x-admin-token": "nope" })).error === "forbidden", "wrong admin token refused");
ok((await call("POST", "/api/owner/sent", { username: "alice", txid: "zz" }, BOSS)).error === "badTx", "tx id validated");
ok((await call("POST", "/api/owner/sent", { username: "alice" }, BOSS)).error === "txRequired", "tx id required");
const tx = "b".repeat(64);
ok((await call("POST", "/api/owner/sent", { username: "alice", txid: tx }, BOSS)).rows === 1, "marked sent");
ok((await call("POST", "/api/owner/sent", { username: "alice", txid: tx }, BOSS)).rows === 0, "sent only once");
const tr2 = await call("GET", "/api/transparency");
ok(tr2.sent === 5 && tr2.recent[0].url.endsWith(tx) && tr2.recent[0].to === L.shortAddr(W) && !JSON.stringify(tr2).includes(W), "public proof: tx link, short address only");
// no Pi paid in a week -> no treasury
db.prepare("DELETE FROM weeks").run(); db.prepare("DELETE FROM payouts").run(); db.prepare("UPDATE payments SET week_id = 1").run();
await call("GET", "/api/transparency"); ok(db.prepare("SELECT COUNT(*) n FROM payouts").get().n === 0, "week without scores pays nothing");
// logic checks
ok(L.SHARES.length === 30 && Math.abs(L.RESERVE_PCT - 0.15) < 1e-9, "shares: 30 ranks, 85% paid, 15% reserve");
ok(L.prizeFor(31, 100) === 0 && L.prizeFor(1, 100) === 20 && L.prizeFor(21, 100) === 0.5, "prize table");
const s = L.newState(0); L.tap(s, 10, 10000); ok(s.taps === 10 && s.pts === 12, "golden hit on the 10th tap x3");

// ----- membership card + collector (Ocean Kingdom) -----
ok(L.cardNo("uA") === L.cardNo("uA") && L.cardNo("uA") !== L.cardNo("uB") && /^\d{4} \d{4}$/.test(L.cardNo("uA")), "card number: stable, different per player, 8 digits, not the uid");
ok(L.collCost(0) === 50 && L.collCost(1) === 92 && L.collCost(5) === 1083, "collector cost 50 x 1.85^n as in the prototype");
{ const q = L.newState(0); q.pearls = 1e6; for (let i = 0; i < 3; i++) L.upgradeColl(q); ok(q.coll === 3 && L.maxEnergy(q, 0) === 130 && L.baseTap(q) === 4, "each collector level: +1 per tap, +10 max energy"); }
db.prepare("DELETE FROM weeks").run(); db.prepare("DELETE FROM payouts").run(); db.prepare("DELETE FROM week_scores").run(); db.prepare("DELETE FROM payments").run();
const nowT = Date.now(), wkNow = L.weekId(nowT);
mkPay("c1", "uB", "sub:LAGOON", 3); await call("POST", "/api/payments/approve", { paymentId: "c1" }, B); await call("POST", "/api/payments/complete", { paymentId: "c1", txid: pays.c1.transaction.txid }, B);
db.prepare("UPDATE payments SET week_id = ? WHERE id = 'c1'").run(wkNow);
db.prepare("INSERT INTO week_scores (week_id, uid, score, updated_at) VALUES (?, 'uB', 900, 1), (?, 'uA', 100, 2)").run(wkNow, wkNow);
db.prepare("INSERT INTO payouts (week_id, uid, rank, amount, status) VALUES (1, 'uB', 1, 2, 'waiting'), (2, 'uB', 3, 1.5, 'requested'), (3, 'uB', 2, 4, 'sent')").run();
const cm = await call("GET", "/api/week/mine", null, B);
ok(cm.rank === 1 && cm.treasury === 0.3 && cm.estimate === L.prizeFor(1, 0.3), "card: rank 1 and estimate = treasury x rank share");
ok(cm.waiting === 2 && cm.requested === 1.5 && cm.sent === 4, "card balances: waiting / requested / sent");
ok(cm.card.tier === "LAGOON" && /^\d{2}\/\d{2}$/.test(cm.card.validThru) && cm.card.holder === "bob" && cm.card.no === L.cardNo("uB"), "card: tier, valid thru, holder, number");
ok(!JSON.stringify(cm.card).includes("uB"), "card never shows the player id");
const cf = await call("GET", "/api/week/mine", null, BOSS);
ok(cf.card.tier === null && cf.card.validThru === null && cf.rank === null && cf.estimate === 0, "free member: no tier, no estimate");
ok((await call("GET", "/api/week/mine", null, null)).s === 401, "card balance needs a session");
// Mainnet: first sign-in carries over Testnet progress, never what was bought with Test-Pi
{
  const tdb = new DatabaseSync(":memory:");
  tdb.exec("CREATE TABLE players (uid TEXT PRIMARY KEY, username TEXT, s TEXT)");
  tdb.prepare("INSERT INTO players VALUES (?, ?, ?)").run("uC", "carol", JSON.stringify({ pts: 500, pearls: 120, taps: 900, coll: 4, streak: 3, tier: "ROYAL", subUntil: Date.now() + 1e9, creatures: { SHARK: 5 }, spent: 99 }));
  const mkT = (sql, p = []) => ({ bind: (...b) => mkT(sql, b), first: async () => tdb.prepare(sql).get(...p) ?? null });
  const env2 = { ...env, TESTNET_DB: { prepare: (q) => mkT(q) }, MAINNET_URL: "https://main.example" };
  users.tC = { uid: "uC", username: "carol" }; users.tD = { uid: "uD", username: "dave" };
  const au = async (tok) => (await (await worker.fetch(new Request("https://x/api/auth", { method: "POST", body: JSON.stringify({ accessToken: tok }) }), env2)).json());
  const c = await au("tC");
  ok(c.state.pts === 500 && c.state.pearls === 120 && c.state.coll === 4 && c.state.streak === 3, "mainnet: testnet progress carried over");
  ok(!c.state.tier && !Object.keys(c.state.creatures).length, "mainnet: Test-Pi cards and sea friends are not carried over");
  const d = await au("tD");
  ok(d.state.pts === 0 && d.state.pearls === 0, "mainnet: player unknown on testnet starts fresh");
  const cfg = await (await worker.fetch(new Request("https://x/api/config"), env2)).json();
  ok(cfg.mainnetUrl === "https://main.example", "config shows the Mainnet link");
}
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
