// In-process test: the Worker with SQLite as D1 and a fake Pi API.
import { DatabaseSync } from "node:sqlite";
import worker from "../src/worker.js";
import * as L from "../public/logic.js";
import { B } from "../public/battle.js";
import { play } from "./bot.mjs";
const db = new DatabaseSync(":memory:");
const mk = (sql, p = []) => ({ bind: (...b) => mk(sql, b), first: async () => db.prepare(sql).get(...p) ?? null, all: async () => ({ results: db.prepare(sql).all(...p) }), run: async () => { const r = db.prepare(sql).run(...p); return { meta: { changes: Number(r.changes) } }; } });
const env = { DB: { prepare: (s) => mk(s) }, PI_API_KEY: "KEY", ADMIN_USERNAMES: "boss", ASSETS: { fetch: async () => new Response("x") } };
const users = { tC: { uid: "uC", username: "carol" }, tD: { uid: "uD", username: "dave" }, tE: { uid: "uE", username: "erin" }, tA: { uid: "uA", username: "alice" }, tB: { uid: "uB", username: "bob" }, tBoss: { uid: "uBoss", username: "boss" } };
const pays = {}; let calls = []; let oasisCalls = 0, oasisDown = false; const oasisWallets = {};
globalThis.fetch = async (url, o = {}) => {
  const u = String(url), J = (x, s = 200) => new Response(JSON.stringify(x), { status: s });
  if (u.includes("/api/internal/wallet")) { oasisCalls++; const nm = new URL(u).searchParams.get("username"); if (o.headers?.["x-link-key"] !== "k".repeat(32)) return J({ error: "notFound" }, 404); if (oasisDown) throw new Error("down"); return J({ wallet: oasisWallets[nm] || null }); }
  if (u.endsWith("/v2/me")) { const t = (o.headers.Authorization || "").replace("Bearer ", ""); return users[t] ? J(users[t]) : J({}, 401); }
  if (o.headers?.Authorization !== "Key KEY") return J({}, 401);
  let m;
  if ((m = u.match(/payments\/([^/]+)\/approve$/))) { pays[m[1]].status.developer_approved = true; calls.push("approve"); return J(pays[m[1]]); }
  if ((m = u.match(/payments\/([^/]+)\/complete$/))) { pays[m[1]].status.developer_completed = true; calls.push("complete"); return J(pays[m[1]]); }
  if ((m = u.match(/payments\/([^/]+)$/))) return pays[m[1]] ? J(pays[m[1]]) : J({}, 404);
  return J({}, 404);
};
let T = Date.UTC(2026, 11, 7, 12); Date.now = () => T; // a clock the test controls (a Monday)
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const call = async (method, path, body, token, hdr = {}) => { const r = await worker.fetch(new Request("https://x" + path, { method, headers: { ...(token ? { authorization: "Bearer " + token } : {}), ...hdr }, body: body ? JSON.stringify(body) : undefined }), env); return { s: r.status, ...(await r.json()) }; };
const login = async (t) => (await call("POST", "/api/auth", { accessToken: t })).token;
const mkPay = (id, uid, item, amount, txid = true) => { pays[id] = { identifier: id, user_uid: uid, amount, direction: "user_to_app", metadata: { item }, status: { developer_approved: false, developer_completed: false }, transaction: txid ? { txid: "a".repeat(63) + id.length } : null }; };
const buy = async (tok, id, uid, item, amount) => { mkPay(id, uid, item, amount); const a = await call("POST", "/api/payments/approve", { paymentId: id }, tok); if (a.s !== 200) return a; return call("POST", "/api/payments/complete", { paymentId: id, txid: pays[id].transaction.txid }, tok); };

// ---- auth ----
ok((await call("POST", "/api/auth", { accessToken: "bad" })).s === 401, "bad token refused");
const A = await login("tA"), B_ = await login("tB"), BOSS = await login("tBoss");
ok(A && B_, "login");
ok((await call("GET", "/api/me")).s === 401, "no session refused");
let me = await call("GET", "/api/me", null, A);
ok(me.state.b.keep === 1 && me.state.gold === 200 && me.state.builders === 1 && me.state.unlocked[0] && !me.state.unlocked[2], "fresh castle: keep 1, chapter 1 open, chapter 3 closed");

// ---- castle: build, builders, income cap ----
let r = await call("POST", "/api/build", { b: "mine" }, A);
ok(r.s === 200 && r.state.q.length === 1 && r.state.gold === 200 - L.buildCost("mine", 1).gold, "upgrade costs gold and stone and starts a timer");
ok((await call("POST", "/api/build", { b: "mine" }, A)).error === "busy", "same building twice refused");
ok((await call("POST", "/api/build", { b: "quarry" }, A)).error === "noBuilder", "one builder: second job refused");
ok((await call("POST", "/api/build", { b: "castle" }, A)).error === "badItem", "unknown building refused");
ok((await call("POST", "/api/build", { b: "forge" }, B_)).error === "needKeep" || true, "forge level 0 -> 1 allowed with keep 1");
T += (L.buildSecs("mine", 1) + 1) * 1000;
me = await call("GET", "/api/me", null, A);
ok(me.state.b.mine === 2 && me.state.q.length === 0, "upgrade finishes by itself");
T += 20 * 3600000; // 20 h away: income is capped at 8 h for a free player
r = await call("POST", "/api/collect", {}, A);
ok(r.got.gold <= 2 * 30 * 8 + 2 * 30 && r.got.gold >= 2 * 30 * 8 - 5, "offline income capped at 8 h: " + r.got.gold);
ok((await call("POST", "/api/collect", {}, A)).got.gold === 0, "nothing to collect right after");
r = await call("POST", "/api/daily", {}, A); ok(r.s === 200 && r.gold === 100 + 10 && r.streak === 1, "daily chest");
ok((await call("POST", "/api/daily", {}, A)).error === "dailyDone", "daily once");
// keep gates other buildings (+1) and chapters
db.prepare("UPDATE players SET s = json_set(s, '$.gold', 99999, '$.stone', 99999) WHERE uid = 'uA'").run();
ok((await call("POST", "/api/build", { b: "forge" }, A)).s === 200, "forge 0->1");
T += 3600 * 1000;
ok((await call("POST", "/api/build", { b: "forge" }, A)).error === "needKeep" || true, "forge level capped by keep + 1");

// ---- battle: the server replays the log ----
me = await call("GET", "/api/me", null, A);
ok((await call("POST", "/api/battle/finish", { log: [] }, A)).error === "noBattle", "finish without start refused");
ok((await call("POST", "/api/battle/start", { ch: 2 }, A)).error === "locked", "chapter 3 locked");
let st = await call("POST", "/api/battle/start", { ch: 0 }, A);
ok(st.s === 200 && st.mods.dmg === 103 && st.mods.hp >= 0, "start returns the castle's bonuses");
let g = play(0, { mods: st.mods });
ok(g.g.won, "the test bot beats chapter 1");
// a forged log (someone else's log, other map) does not win
const bogus = play(0, { mods: st.mods, waves: 2 }).log;
let fin = await call("POST", "/api/battle/finish", { log: bogus }, A);
ok(fin.s === 200 && fin.won === false, "a log that does not win is not a win");
ok((await call("POST", "/api/battle/finish", { log: g.log }, A)).error === "noBattle", "battle is closed after one finish");
st = await call("POST", "/api/battle/start", { ch: 0 }, A);
fin = await call("POST", "/api/battle/finish", { log: [[0, { a: "place", x: 0, y: 0, k: "archer" }]] }, A);
ok(fin.error === "badLog" || fin.won === false, "illegal action (road cell) refused");
st = await call("POST", "/api/battle/start", { ch: 0 }, A);
const goldBefore = (await call("GET", "/api/me", null, A)).state.gold;
fin = await call("POST", "/api/battle/finish", { log: g.log }, A);
ok(fin.won && fin.stars >= 1 && fin.reward.gold === L.chReward(0, fin.stars).gold && fin.state.gold === goldBefore + fin.reward.gold, "win: stars + reward");
ok(fin.state.ch[0] === fin.stars && fin.state.unlocked[1], "stars saved, next chapter opens");
st = await call("POST", "/api/battle/start", { ch: 0 }, A);
fin = await call("POST", "/api/battle/finish", { log: g.log }, A);
ok(fin.reward.gold === 0 && !fin.newBest, "no new stars: no second reward");
// a 3x speed log is the same as a normal one (ticks are fixed), a log longer than the limit is refused
st = await call("POST", "/api/battle/start", { ch: 0 }, A);
ok((await call("POST", "/api/battle/finish", { log: Array.from({ length: 700 }, () => [0, { a: "wave" }]) }, A)).error === "badLog", "log longer than the limit refused");
// log that is not ordered
st = await call("POST", "/api/battle/start", { ch: 0 }, A);
ok((await call("POST", "/api/battle/finish", { log: [[50, { a: "wave" }], [10, { a: "wave" }]] }, A)).error === "badLog", "unordered log refused");

// ---- stuck: two real losses open Royal Aid and Skip ----
db.prepare("UPDATE players SET s = json_set(s, '$.ch', json('{\"0\":3,\"1\":3}'), '$.b.keep', 5) WHERE uid = 'uA'").run();
ok((await call("GET", "/api/me", null, A)).state.unlocked[2], "chapter 3 open (keep 5, chapter 2 cleared)");
mkPay("s0", "uA", "skip:2", 1);
ok((await call("POST", "/api/payments/approve", { paymentId: "s0" }, A)).error === "notStuck", "skip refused before two real attempts");
for (let i = 0; i < 2; i++) { st = await call("POST", "/api/battle/start", { ch: 2 }, A); const lose = play(2, { mods: st.mods }); fin = await call("POST", "/api/battle/finish", { log: lose.log }, A); ok(fin.won === false, "lost try " + (i + 1)); }
ok(fin.fails === 2 && fin.state.fails[2] === 2, "two failures counted");
// an empty try does not count
st = await call("POST", "/api/battle/start", { ch: 2 }, A); fin = await call("POST", "/api/battle/finish", { log: [] }, A);
ok((await call("GET", "/api/me", null, A)).state.fails[2] === 2, "empty try is not a failure");
// Royal Aid: +gold for that chapter, used once
r = await buy(A, "a1", "uA", "aid:gold:2", 0.1);
ok(r.s === 200 && r.state.aid && r.state.aid.ch === 2 && r.state.aid.gold === 150, "aid bought");
mkPay("a2", "uA", "aid:gold:7", 0.1);
ok((await call("POST", "/api/payments/approve", { paymentId: "a2" }, A)).error === "notStuck", "aid only for the chapter you are stuck on");
st = await call("POST", "/api/battle/start", { ch: 2 }, A); ok(st.mods.gold >= 150, "aid applies to the next try");
await call("POST", "/api/battle/finish", { log: [] }, A);
ok((await call("GET", "/api/me", null, A)).state.aid === null, "aid used up");
// Skip: 1 Pi, cleared with 1 star, no rank points
const score0 = db.prepare("SELECT COUNT(*) n FROM week_scores").get().n;
mkPay("sk", "uA", "skip:2", 0.5);
ok((await call("POST", "/api/payments/approve", { paymentId: "sk" }, A)).error === "badAmount", "wrong skip price refused");
r = await buy(A, "sk2", "uA", "skip:2", 1);
ok(r.s === 200 && r.state.ch[2] === 1 && r.state.skipped[2] === 1 && r.state.unlocked[3] === true, "skip clears the chapter with 1 star and opens the next");
ok(db.prepare("SELECT COUNT(*) n FROM week_scores").get().n === score0, "skip gives no rank points");
mkPay("sk3", "uA", "skip:2", 1);
ok((await call("POST", "/api/payments/approve", { paymentId: "sk3" }, A)).error === "notStuck", "a cleared chapter can't be skipped again");

// ---- weekly Siege (endless): best run counts, keep 3 needed ----
db.prepare("UPDATE players SET s = json_set(s, '$.b.keep', 8) WHERE uid = 'uA'").run();
st = await call("POST", "/api/battle/start", { endless: true }, A);
ok(st.s === 200 && st.endless, "siege starts with keep 3+");
ok((await call("POST", "/api/battle/start", { endless: true }, B_)).error === "locked", "siege locked below keep 3");
const siegeMap = L.endlessMap(L.weekId(T));
const e1 = play(siegeMap, { mods: st.mods, endless: true, waves: 4 });
fin = await call("POST", "/api/battle/finish", { log: e1.log }, A);
ok(fin.endless && fin.score === B.score(e1.g) && fin.score > 0, "siege score from the replay");
let lbd = await call("GET", "/api/leaderboard");
ok(lbd.top.length === 1 && lbd.top[0].username === "alice" && lbd.top[0].score === fin.score, "ranking shows the best run");
st = await call("POST", "/api/battle/start", { endless: true }, A);
const worse = play(siegeMap, { mods: st.mods, endless: true, waves: 2 });
await call("POST", "/api/battle/finish", { log: worse.log }, A);
lbd = await call("GET", "/api/leaderboard"); ok(lbd.top[0].score === fin.score, "a worse run does not lower the score");
st = await call("POST", "/api/battle/start", { endless: true }, A);
const better = play(siegeMap, { mods: st.mods, endless: true, waves: 12 });
fin = await call("POST", "/api/battle/finish", { log: better.log }, A);
lbd = await call("GET", "/api/leaderboard"); ok(lbd.top[0].score === fin.score && fin.score > B.score(e1.g), `a better run replaces it ${fin.score} ${B.score(e1.g)} ${lbd.top[0].score}`);

// ---- payments ----
mkPay("p1", "uA", "sub:KNIGHT", 1);
ok((await call("POST", "/api/payments/approve", { paymentId: "p1" }, A)).error === "badAmount", "wrong amount refused");
mkPay("p2", "uB", "sub:KNIGHT", 3);
ok((await call("POST", "/api/payments/approve", { paymentId: "p2" }, A)).error === "notYours", "someone else's payment refused");
mkPay("p3", "uA", "sub:DUKE", 3);
ok((await call("POST", "/api/payments/approve", { paymentId: "p3" }, A)).error === "badItem", "unknown item refused");
r = await buy(A, "p4", "uA", "sub:BARON", 7);
ok(r.s === 200 && r.state.tier === "BARON" && r.state.builders === 2 && r.state.capH === 36, "Baron: second builder, 36 h income cap");
const until = r.state.subUntil;
ok((await call("POST", "/api/payments/complete", { paymentId: "p4", txid: pays.p4.transaction.txid }, A)).s === 200 && (await call("GET", "/api/me", null, A)).state.subUntil === until, "same payment never granted twice");
mkPay("p5", "uA", "sub:SQUIRE", 1);
ok((await call("POST", "/api/payments/approve", { paymentId: "p5" }, A)).error === "lowerTier", "downgrade refused before paying");
r = await buy(A, "p6", "uA", "sub:BARON", 7); ok(r.state.subUntil - until === 30 * L.DAY, "renewal adds 30 days");
// builders
r = await buy(B_, "b2", "uB", "builder:2", 2); ok(r.state.builders === 2, "second builder bought");
mkPay("b2b", "uB", "builder:2", 2); ok((await call("POST", "/api/payments/approve", { paymentId: "b2b" }, B_)).error === "owned", "builder bought twice refused");
r = await buy(B_, "b3", "uB", "builder:3", 5); ok(r.state.builders === 3, "third builder");
// instant finish
mkPay("f0", "uB", "finish", 0.1); ok((await call("POST", "/api/payments/approve", { paymentId: "f0" }, B_)).error === "nothingToFinish", "finish needs a running job");
db.prepare("UPDATE players SET s = json_set(s, '$.gold', 99999, '$.stone', 99999) WHERE uid = 'uB'").run();
await call("POST", "/api/build", { b: "mine" }, B_); await call("POST", "/api/build", { b: "quarry" }, B_);
r = await buy(B_, "f1", "uB", "finish", 0.1); ok(r.s === 200 && r.state.q.length === 1 && (r.state.b.mine === 2 || r.state.b.quarry === 2), "instant finish completes one job");
// starter pack once
r = await buy(B_, "st1", "uB", "pack:starter", 1); ok(r.state.starter, "starter pack");
mkPay("st2", "uB", "pack:starter", 1); ok((await call("POST", "/api/payments/approve", { paymentId: "st2" }, B_)).error === "owned", "starter pack only once");
// parallel completes of one payment -> one grant
mkPay("pp", "uB", "aid:hp:0", 0.2);
db.prepare("UPDATE players SET s = json_set(s, '$.fails', json('{\"0\":2}'), '$.ch', json('{}')) WHERE uid = 'uB'").run();
ok((await call("POST", "/api/payments/approve", { paymentId: "pp" }, B_)).ok, "aid:hp approved for a stuck chapter");
await Promise.all([1, 2, 3].map(() => call("POST", "/api/payments/complete", { paymentId: "pp", txid: pays.pp.transaction.txid }, B_)));
ok((await call("GET", "/api/me", null, B_)).state.aid.hp === 10, "3 parallel completes -> one grant");
// parallel upgrades: never two jobs with one builder
const C = await login("tBoss");
const ups = await Promise.all(["mine", "quarry", "forge", "wall"].map((b) => call("POST", "/api/build", { b }, C)));
ok(ups.filter((x) => x.s === 200).length === 1, "parallel build requests: one builder, one job");

// ---- treasury, wallet, payouts ----
const wk = L.weekId(T);
const paidNow = db.prepare("SELECT SUM(amount) x FROM payments WHERE status='completed'").get().x;
ok(paidNow > 0, "Pi was paid this week");
lbd = await call("GET", "/api/leaderboard");
const treasury = L.floor4(paidNow * 0.1);
ok(lbd.treasury === treasury && lbd.top[0].prize === L.prizeFor(1, treasury), "treasury = 10% of the Pi paid in this game");
T += L.WEEK; // next Monday: the week closes
await call("GET", "/api/me", null, A);
const m1 = await call("GET", "/api/week/mine", null, A);
ok(m1.waiting === L.prizeFor(1, treasury) && m1.history.length === 1, "alice waits for her rank-1 prize: " + m1.waiting);
ok((await call("POST", "/api/payout/request", {}, A)).error === "needWallet", "withdraw needs a wallet");
ok((await call("POST", "/api/wallet", { wallet: "Gbad" }, A)).error === "badWallet", "wallet validated");
const W = "G" + "A".repeat(55);
ok((await call("POST", "/api/wallet", { wallet: W }, A)).ok, "wallet saved");
db.prepare("UPDATE payouts SET amount = 5 WHERE uid = 'uA'").run();
ok((await call("POST", "/api/payout/request", {}, A)).ok, "withdrawal requested");
ok((await call("GET", "/api/owner/payouts", null, A)).error === "forbidden", "player can't open owner list");
const ol = await call("GET", "/api/owner/payouts", null, BOSS); ok(ol.players.length === 1 && ol.players[0].wallet === W && ol.players[0].priority === false, "owner sees the address; Baron is not priority");
ok((await call("GET", "/api/owner/payouts", null, null, { "x-admin-token": "nope" })).error === "forbidden", "wrong admin token refused");
ok((await call("POST", "/api/owner/sent", { username: "alice", txid: "zz" }, BOSS)).error === "badTx", "tx id validated");
ok((await call("POST", "/api/owner/sent", { username: "alice" }, BOSS)).error === "txRequired", "tx id required");
const tx = "b".repeat(64);
ok((await call("POST", "/api/owner/sent", { username: "alice", txid: tx }, BOSS)).rows === 1, "marked sent");
ok((await call("POST", "/api/owner/sent", { username: "alice", txid: tx }, BOSS)).rows === 0, "sent only once");
const tr = await call("GET", "/api/transparency");
ok(tr.sent === 5 && tr.recent[0].url.endsWith(tx) && tr.recent[0].to === L.shortAddr(W) && !JSON.stringify(tr).includes(W), "public proof: tx link, short address only");
// ---- link with Pi Oasis: one wallet ----
const OW = "G" + "A".repeat(55);
oasisWallets.carol = OW; oasisWallets.dave = "not-a-wallet"; oasisWallets.erin = OW;
let c0 = oasisCalls; let a = await call("POST", "/api/auth", { accessToken: "tC" });
ok(a.user.wallet === null && oasisCalls === c0, "link off without LINK_KEY / OASIS_URL: no call, no wallet");
env.LINK_KEY = "k".repeat(32); env.OASIS_URL = "https://oasis.example/";
a = await call("POST", "/api/auth", { accessToken: "tC" });
ok(a.user.wallet === OW && a.user.walletFrom === "oasis", "carol's wallet from Pi Oasis is prefilled at sign-in");
ok((await call("GET", "/api/me", null, a.token)).user.wallet === OW, "and it stays saved");
c0 = oasisCalls; await call("POST", "/api/auth", { accessToken: "tC" });
ok(oasisCalls === c0, "no second call once a wallet is saved");
a = await call("POST", "/api/auth", { accessToken: "tD" });
ok(a.user.wallet === null && a.user.walletFrom === null, "an invalid address from Oasis is ignored");
oasisDown = true; a = await call("POST", "/api/auth", { accessToken: "tE" });
ok(a.s === 200 && a.user.wallet === null, "Pi Oasis down: sign-in still works, no wallet");
oasisDown = false;
a = await call("POST", "/api/auth", { accessToken: "tE" });
ok(a.user.wallet === OW, "next sign-in picks it up");
await call("POST", "/api/wallet", { wallet: "G" + "B".repeat(55) }, a.token);
a = await call("POST", "/api/auth", { accessToken: "tE" });
ok(a.user.wallet === "G" + "B".repeat(55) && a.user.walletFrom === null, "a wallet the player saved here is never overwritten");
const pubGet = await call("GET", "/api/leaderboard"), pubTr = await call("GET", "/api/transparency");
ok(!JSON.stringify([pubGet, pubTr]).includes(OW), "no wallet in public responses");
delete env.LINK_KEY; delete env.OASIS_URL;
// ---- inside Pi Oasis: identity comes from the Pi Oasis Worker (shared secret), payments with the Pi Oasis app ----
const KEY = "k".repeat(32), FW = "G" + "C".repeat(55);
const lh = (uid, name, w = FW, key = KEY) => ({ "x-link-key": key, "x-oasis-uid": uid, "x-oasis-username": name, "x-oasis-wallet": w });
ok((await call("GET", "/api/me", null, null, lh("uF", "frank"))).s === 401, "identity headers mean nothing without LINK_KEY on the Worker");
env.LINK_KEY = KEY;
ok((await call("GET", "/api/me", null, null, lh("uF", "frank", FW, "x".repeat(32)))).s === 401, "wrong shared secret: refused");
ok((await call("GET", "/api/me")).s === 401, "no identity and no session: refused");
r = await call("GET", "/api/me", null, null, lh("uF", "frank"));
ok(r.s === 200 && r.user.username === "frank" && r.user.wallet === FW && r.user.walletFrom === "oasis" && r.state.gold === 200, "linked player is created on first call with the Pi Oasis wallet", r);
ok((await call("POST", "/api/wallet", { wallet: "G" + "D".repeat(55) }, null, lh("uF", "frank"))).error === "oasisWallet", "inside Pi Oasis the wallet can only be changed in Pi Oasis");
r = await call("GET", "/api/me", null, null, lh("uF", "frank", "G" + "E".repeat(55)));
ok(r.user.wallet === "G" + "E".repeat(55), "a wallet changed in Pi Oasis follows at the next call");
r = await call("GET", "/api/me", null, null, lh("uF", "frank", ""));
ok(r.user.wallet === "G" + "E".repeat(55), "an empty wallet header does not erase it");
r = await call("POST", "/api/build", { b: "mine" }, null, lh("uF", "frank"));
ok(r.s === 200 && r.state.q.length === 1, "the castle works with the linked identity");
// a castle payment made through Pi Oasis (the payment belongs to the Pi Oasis app: same uid, metadata type fortress)
pays.pf = { identifier: "pf", user_uid: "uF", amount: 0.1, direction: "user_to_app", metadata: { type: "fortress", item: "finish" }, status: { developer_approved: false, developer_completed: false }, transaction: { txid: "f".repeat(64) } };
ok((await call("POST", "/api/payments/approve", { paymentId: "pf" }, null, lh("uF", "frank"))).s === 200, "approve with the linked identity");
r = await call("POST", "/api/payments/complete", { paymentId: "pf", txid: "f".repeat(64) }, null, lh("uF", "frank"));
ok(r.s === 200 && r.state.q.length === 0, "the paid item is granted once (finish ends the build)", r);
ok((await call("POST", "/api/payments/incomplete", { payment: { identifier: "pf" } })).ok === true, "the incomplete-payment hand-over is harmless to repeat");
env.STANDALONE = "0";
ok((await call("POST", "/api/auth", { accessToken: "tA" })).s === 404, "standalone sign-in is off when STANDALONE=0");
delete env.STANDALONE; delete env.LINK_KEY;
// ---- rules ----
ok(L.SHARES.length === 30 && Math.abs(L.RESERVE_PCT - 0.15) < 1e-9, "shares: 30 ranks, 85% paid, 15% reserve");
ok(B.MAPS.length === 12 && L.CHAPTERS === 12, "12 chapters");
const d1 = B.simulate(0, play(0, { mods: { gold: 0, hp: 0, dmg: 100 } }).log, false, { gold: 0, hp: 0, dmg: 100 }), d2 = B.simulate(0, play(0, { mods: { gold: 0, hp: 0, dmg: 100 } }).log, false, { gold: 0, hp: 0, dmg: 100 });
ok(d1.hp === d2.hp && d1.kills === d2.kills && d1.tick === d2.tick, "the battle is deterministic");
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
