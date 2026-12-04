// VIP Club: 5 Pi a month, Hall of Glory, Sultan's Caravan, free entry (codes / grant / wheel / podium). Fresh harness.
const B = "http://localhost:3457";
const post = (p, b, h = {}) => fetch(B + p, { method: "POST", headers: { "Content-Type": "application/json", ...h }, body: JSON.stringify(b) }).then(async (r) => { const j = await r.json().catch(() => ({})); j.s = r.status; return j; });
const get = (p, h) => fetch(B + p, { headers: h }).then((r) => r.json());
const exec = (q) => fetch(B + "/__test/exec", { method: "POST", body: q });
const sql = (q) => fetch(B + "/__test/sql", { method: "POST", body: q }).then((r) => r.json());
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || x === undefined ? "" : " -> " + JSON.stringify(x))); c ? pass++ : fail++; };
const H = async (tok) => ({ Authorization: "Bearer " + (await post("/api/auth", { accessToken: tok })).session });
const HA = await H("tokA"), HB = await H("tokB"), HC = await H("tokC"), HD = await H("tokD");
global.window = global; await import("../public/vip-logic.js"); const V = globalThis.VipLogic;
const buy = async (h, uid, id, amount) => { await fetch(B + "/__test/pay", { method: "POST", body: JSON.stringify({ id, uid, amount, type: "vipclub", txid: "t" + id }) }); const a = await post("/api/payments/approve", { paymentId: id }, h); if (a.error) return a; return post("/api/payments/complete", { paymentId: id, txid: "t" + id }, h); };

let r = await get("/api/vipc", HB);
ok(r.member === false && r.price === 5 && !r.game, "not a member: no game, price 5 Pi");
ok((await post("/api/vipc/voyage", { city: "istanbul", good: "spice", qty: 5, guards: 0 }, HB)).error === "vc.locked", "locked without membership");
ok((await buy(HB, "uB", "v0", 4)).error === "badPayment", "wrong price refused");
ok((await buy(HB, "uB", "v1", 5)).ok, "bob pays 5 Pi");
r = await get("/api/vipc", HB);
ok(r.member && Math.abs(r.until - Date.now() - 30 * 86400000) < 60000, "member for 30 days");
ok(r.game && r.game.gold === 500 && r.game.left === 3 && r.game.market.cities.length === 3, "the game starts: 500 gold, 3 voyages, today's market");
ok(r.hall.some((x) => x.username === "bob" && x.paid >= 5), "bob is on the Hall of Glory with what he paid");
// teaser for non-members: no amounts
const rc = await get("/api/vipc", HC);
ok(rc.member === false && rc.hall.every((x) => x.paid === null) && rc.hallCount >= 1, "non-members see only a teaser of the Hall");
// extend
await buy(HB, "uB", "v2", 5);
r = await get("/api/vipc", HB);
ok(Math.abs(r.until - Date.now() - 60 * 86400000) < 60000, "paying again adds 30 days");
// game
const m = r.game.market, city = m.cities[0];
const before = r.game.gold;
const exp = V.voyage({ gold: 500, profit: 0, day: V.dayId(Date.now()), used: 0 }, { city: city.id, good: "spice", qty: 10, guards: 1 }, Date.now());
let v = await post("/api/vipc/voyage", { city: city.id, good: "spice", qty: 10, guards: 1 }, HB);
ok(v.ok && v.profit === exp.profit && v.gold === before + exp.profit && v.left === 2, "voyage result is computed by the server (same rules as the phone)", v);
ok((await post("/api/vipc/voyage", { city: "paris", good: "spice", qty: 1 }, HB)).error === "badAction", "unknown city refused");
ok((await post("/api/vipc/voyage", { city: city.id, good: "gem", qty: 500, guards: 0 }, HB)).error === "vc.cap", "more than the caravan can carry");
await post("/api/vipc/voyage", { city: city.id, good: "spice", qty: 1, guards: 0 }, HB);
await post("/api/vipc/voyage", { city: city.id, good: "spice", qty: 1, guards: 0 }, HB);
ok((await post("/api/vipc/voyage", { city: city.id, good: "spice", qty: 1, guards: 0 }, HB)).error === "vc.noVoyage", "3 voyages a day");
if (exp.profit > 0) ok((await sql("SELECT COALESCE(SUM(amount),0) AS n FROM nft_credits WHERE uid='uB' AND src='vipc'"))[0].n >= exp.coins, "profit pays Kombat coins");
// rules: guards protect the cargo
const mk = V.market(V.dayId(Date.now())); const dangerous = mk.cities.find((c) => c.danger >= 2);
if (dangerous) { const a = V.voyage({ gold: 9999, profit: 0, day: V.dayId(Date.now()), used: 0 }, { city: dangerous.id, good: "silk", qty: 10, guards: 0 }, Date.now()), b = V.voyage({ gold: 9999, profit: 0, day: V.dayId(Date.now()), used: 0 }, { city: dangerous.id, good: "silk", qty: 10, guards: 3 }, Date.now()); ok(a.lossPct > 0 && b.lossPct === 0, "guards remove the loss on a dangerous road"); }
// monthly ranking
r = await get("/api/vipc", HB);
ok(Array.isArray(r.game.top), "monthly ranking is returned");
// free entry: code, grant, wheel, podium
let c = await post("/api/admin/codes", { action: "create", kind: "vipclub", amount: 7, uses: 1, code: "VIPWEEK" }, HA);
ok(!c.error, "owner makes a VIP Club code");
r = await post("/api/code/redeem", { code: "VIPWEEK" }, HC);
ok(r.ok && (await get("/api/vipc", HC)).member, "carol redeems it and gets in");
ok(Math.abs((await get("/api/vipc", HC)).until - Date.now() - 7 * 86400000) < 60000, "7 days");
ok((await post("/api/admin/vipc", { username: "dina", days: 10 }, HB)).s === 403, "only the owner can grant");
ok((await post("/api/admin/vipc", { username: "dina", days: 10 }, HA)).ok, "owner grants dina 10 days");
ok((await get("/api/vipc", HD)).member, "dina is in");
const L = (await import("../public/logic.js"), globalThis.OasisLogic);
ok(L.WHEEL.PRIZES.some((p) => p.t === "vipc" && p.n === 3), "the wheel has a 3-day VIP Club prize");
// Palace Quiz
const nm = await Promise.all([HA, HC, HD].map(async (h) => (await get("/api/vipc", h)).member)); const lk = [HA, HC, HD][nm.findIndex((m) => !m)]; ok(nm.includes(false) && (await get("/api/vipc/quiz", lk)).error === "vc.locked", "quiz: locked without membership", nm);
let qz = await get("/api/vipc/quiz", HB);
ok(qz.ids.length === 5 && qz.done === false && qz.coinsEach === 400 && !("answers" in qz), "quiz: 5 question ids today, no answers sent", qz);
ok((await post("/api/vipc/quiz", { answers: [0, 0] }, HB)).error === "badAction", "quiz: wrong number of answers refused");
const ANS = [1, 2, 1, 2, 1, 2, 2, 1, 1, 2, 1, 2];
const good = qz.ids.map((id) => ANS[id]);
const bad4 = good.map((a, i) => (i < 2 ? (a + 1) % 4 : a));
const q1 = await post("/api/vipc/quiz", { answers: bad4 }, HB);
ok(q1.ok && q1.correct === 3 && q1.coins === 1200 && q1.right.filter(Boolean).length === 3 && q1.answers.join() === good.join(), "quiz: 3 of 5 right pays 1,200 coins and reveals the answers", q1);
ok((await post("/api/vipc/quiz", { answers: good }, HB)).error === "vq.done", "quiz: only one try a day");
qz = await get("/api/vipc/quiz", HB);
ok(qz.done && qz.correct === 3 && qz.top[0].username === "bob" && qz.top[0].n === 3, "quiz: done, bob leads the month with 3", qz);
// Number puzzles (no words)
ok((await get("/api/vipc/puzzle?k=math", lk)).error === "vc.locked", "puzzle: locked without membership");
ok((await get("/api/vipc/puzzle?k=nope", HB)).error === "badAction", "puzzle: unknown game refused");
let pm = await get("/api/vipc/puzzle?k=math", HB);
ok(pm.qs.length === 5 && pm.coinsEach === 300 && pm.done === false && pm.qs.every((q) => /^[\d +\u2212\u00d7\u00f7]+$/.test(q)), "math: 5 sums today, no answers sent", pm);
const solve = (q) => Math.round(eval(q.replace(/\u2212/g, "-").replace(/\u00d7/g, "*").replace(/\u00f7/g, "/")));
const mr = await post("/api/vipc/puzzle", { k: "math", answers: pm.qs.map(solve) }, HB);
ok(mr.ok && mr.correct === 5 && mr.coins === 1500, "math: 5 of 5 right pays 1,500 coins", mr);
ok((await post("/api/vipc/puzzle", { k: "math", answers: pm.qs.map(solve) }, HB)).error === "vq.done", "math: one try a day");
const ps = await get("/api/vipc/puzzle?k=seq", HB);
ok(ps.qs.length === 5 && ps.coinsEach === 400 && ps.qs.every((q) => q.endsWith(", ?")), "patterns: 5 sequences today", ps);
const sr = await post("/api/vipc/puzzle", { k: "seq", answers: [0, 0, 0, 0, 0] }, HB);
ok(sr.ok && sr.correct === 0 && sr.coins === 0 && sr.answers.length === 5, "patterns: wrong answers pay nothing and reveal the answers", sr);
ok(sr.answers[0] === (() => { const t = ps.qs[0].replace(", ?", "").split(", ").map(Number); return t[4] + (t[1] - t[0]); })(), "patterns: the first sequence is arithmetic and the answer is the next term");
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
