// Robot Invasion: logic caps and the server routes. Fresh harness.
const B = "http://localhost:3457";
const post = (p, b, tok) => fetch(B + p, { method: "POST", headers: { "Content-Type": "application/json", ...(tok ? { Authorization: "Bearer " + tok } : {}) }, body: typeof b === "string" ? b : JSON.stringify(b) }).then((r) => r.json());
const get = (p, tok) => fetch(B + p, { headers: tok ? { Authorization: "Bearer " + tok } : {} }).then((r) => r.json());
const sql = (q) => post("/__test/sql", q);
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || x === undefined ? "" : " -> " + JSON.stringify(x))); c ? pass++ : fail++; };
global.window = global; await import("../public/robots-logic.js"); const R = globalThis.RobotsLogic;
const code = (f) => { try { f(); return null; } catch (e) { return e.code || String(e.message); } };
// ---- logic
let s = { dates: 100000 }, rb = R.fresh(0);
ok(R.power(rb) === 0 && R.total(rb) === 0, "fresh oasis has no defenders");
ok(code(() => R.build({ dates: 5 }, R.fresh(0), "guard", 1)) === "notEnough", "cannot build without the dates");
R.build(s, rb, "guard", 10); ok(rb.u.guard === 10 && s.dates < 100000 && R.cost(rb, "guard") > 200, "building spends dates and raises the next price");
const back = R.sell(s, rb, "guard", 1); ok(back > 0 && back < 200 * 1.04 ** 9 && rb.u.guard === 9, "selling pays back half the price");
ok(code(() => R.build(s, rb, "nope", 1)) === "badAction" && code(() => R.build(s, rb, "guard", 0)) === "badAction", "bad unit / amount refused");
ok(code(() => R.build({ dates: 1e12 }, R.normalize({ u: { guard: 299 } }, 0), "guard", 2)) === "rbMax", "unit limit");
// waves: tutorial never costs, loss is capped and never below the floor, a shield follows
let t = { dates: 1000000 }, r2 = R.fresh(0);
R.catchUp(t, r2, R.WAVE_MS * 3, "x"); ok(t.dates === 1000000 && r2.lost === 0 && r2.n === 3, "the first waves are a tutorial: nothing lost");
const before = t.dates; R.catchUp(t, r2, R.WAVE_MS * 4, "x");
ok(before - t.dates > 0 && before - t.dates <= before * 0.05 && r2.lost === 1 && r2.sh > 0, "a lost wave costs at most 5% and gives a shield", { lost: before - t.dates });
const t2 = { dates: 250 }, r3 = R.fresh(0); r3.n = 10; R.catchUp(t2, r3, R.WAVE_MS * 1, "y"); ok(t2.dates >= 200 || t2.dates === 250, "never below the 200 floor");
const t3 = { dates: 50 }, r4 = R.fresh(0); r4.n = 10; R.catchUp(t3, r4, R.WAVE_MS, "z"); ok(t3.dates === 50, "a poor oasis loses nothing");
const t4 = { dates: 10 }, r5 = R.fresh(0); r5.w = 0; R.catchUp(t4, r5, R.WAVE_MS * 100, "m"); ok(r5.n === R.CATCHUP, "only the last 4 missed waves count");
// winning gives bounded loot
const t5 = { dates: 1e9 }, r6 = R.fresh(0); R.build(t5, r6, "tower", 50); r6.n = 20; const d0 = t5.dates; R.catchUp(t5, r6, R.WAVE_MS * 2, "w"); ok(t5.dates - d0 > 0 && r6.win >= 1, "a strong defence wins loot");
ok(r6.loot <= R.LOOT_DAY_MAX, "daily loot cap");
// raids
const t6 = { dates: 1e6 }, r7 = R.fresh(0); R.build(t6, r7, "tower", 30);
ok(code(() => R.raid(t6, R.fresh(0), 1, 1e9, "a")) === "rbNoUnits", "raid needs units");
const rr = R.raid(t6, r7, 1, 1e9, "a"); ok(rr.win && rr.d > 0 && r7.u.tower < 30 && r7.rp === 15, "a raid wins loot, costs a few units, gives points", rr);
ok(code(() => R.raid(t6, r7, 1, 1e9 + 1000, "a")) === "rbWait", "raid cooldown");
ok(code(() => R.raid(t6, r7, 9, 2e9, "a")) === "badAction", "bad camp refused");
// alliance bonus: strengthens the defence, capped at 10%
ok(R.ALLY_MAX === 10, "alliance bonus is capped at 10%");
const rbA = R.fresh(0); rbA.u.guard = 50;
ok(R.raid({ dates: 0 }, JSON.parse(JSON.stringify(rbA)), 1, 1e9, "z", 999).win, "a huge bonus value is clamped, raid still works");
// buildings: queue, effects
const tb = { dates: 1e6 }, rbb = R.fresh(0); const c0 = R.cost(rbb, "guard");
R.upgrade(tb, rbb, "work", 1000); ok(rbb.q && rbb.q.id === "work" && tb.dates < 1e6, "upgrade starts and takes dates");
ok(code(() => R.upgrade(tb, rbb, "wall", 2000)) === "rbBusy", "one upgrade at a time");
R.settle(rbb, 1000 + 20 * 60000); ok(rbb.b.work === 1 && !rbb.q && R.cost(rbb, "guard") < c0, "finished: workshop level 1 lowers prices");
ok(code(() => R.upgrade({ dates: 1 }, rbb, "wall", 1e9)) === "notEnough", "not enough dates");
for (let i = 0; i < 4; i++) { rbb.b.work = 5; }
ok(code(() => R.upgrade(tb, rbb, "work", 3e9)) === "rbMaxLv", "max level refused");
ok(code(() => R.upgrade(tb, rbb, "x", 1)) === "badAction", "bad building refused");
const w10 = R.fresh(0); w10.b.wall = 10; ok(Math.abs(R.wallMul(w10) - 1.3) < 1e-9, "wall level 10 = +30%");
const h5 = R.fresh(0); h5.b.hosp = 5; h5.u.guard = 100; R.raid({ dates: 0 }, h5, 1, 1e9, "q"); ok(h5.u.guard >= 100 - Math.max(1, Math.floor(100 * 0.15 * 0.6)), "hospital cuts raid losses");
// ---- server
const A = (await post("/api/auth", { accessToken: "tokA" })).session;
const uid = (await sql("SELECT uid FROM users WHERE username='alice'"))[0].uid;
await get("/api/me", A);
await sql(`UPDATE state SET json = json_set(json, '$.dates', 500000) WHERE uid='${uid}'`);
const stj = async () => JSON.parse((await sql(`SELECT json FROM state WHERE uid='${uid}'`))[0].json);
let v = await get("/api/robots", A); ok(v.robots && v.robots.power === 0 && v.robots.camps.length === 6, "GET /api/robots works", v);
const wk = (await stj()).week.score;
v = await post("/api/robots/act", { type: "build", id: "tower", n: 5 }, A); ok(!v.error && v.robots.power === 350 && v.res.spent > 0, "build over the API", v);
ok((await stj()).dates === 500000 - v.res.spent, "dates saved in the player's state");
v = await post("/api/robots/act", { type: "build", id: "tower", n: 5000 }, A); ok(v.error === "badAction", "absurd amount refused", v);
v = await post("/api/robots/act", { type: "raid", k: 1 }, A); ok(!v.error && v.res.win && v.res.d > 0, "raid over the API", v);
v = await post("/api/robots/act", { type: "raid", k: 1 }, A); ok(v.error === "rbWait", "second raid waits", v);
ok((await stj()).week.score === wk, "robots never add to the weekly (prize) ranking");
await sql(`UPDATE state SET json = json_set(json, '$.rb.w', ${R.waveOf(Date.now()) - 3}) WHERE uid='${uid}'`);
v = await get("/api/robots", A); ok(v.missed.length === 3 && v.robots.log.length >= 3, "missed waves are worked out on opening (3)", v.missed);
const al = await get("/api/robots/alliances", A); ok(Array.isArray(al.top) && al.mine === null && al.bonus === 0 && al.max === 10, "alliances route (no tribe yet)", al);
await sql(`INSERT INTO tribes (name, emoji, owner, created_at) VALUES ('Nomads', '🐪', '${uid}', 1)`); const tid = (await sql("SELECT id FROM tribes"))[0].id; await sql(`INSERT INTO tribe_members (uid, tribe_id, joined_at) VALUES ('${uid}', ${tid}, 1)`); await sql(`INSERT INTO tribe_members (uid, tribe_id, joined_at) VALUES ('friend1', ${tid}, 1)`); await sql(`INSERT INTO robot_rank (uid, name, rp, power, updated_at) VALUES ('friend1', 'friend1', 5, 100, ${Date.now()})`);
const al2 = await get("/api/robots/alliances", A); ok(al2.mine && al2.mine.name === "Nomads" && al2.bonus === 1 && al2.top.length === 1 && al2.top[0].members === 2, "one active ally = +1%", al2);
const vv = await get("/api/robots", A); ok(vv.robots.ally === 1, "the bonus is applied on the screen", vv.robots.ally);
const top = await get("/api/robots/top", A); ok(top.top.length === 2 && top.top[0].name === "alice" && top.top[0].rp >= 15, "Robot War ranking is separate", top);
v = await post("/api/robots/act", { type: "upgrade", id: "wall" }, A); ok(!v.error && v.robots.q && v.robots.q.id === "wall", "upgrade over the API", v);
v = await post("/api/robots/act", { type: "upgrade", id: "hosp" }, A); ok(v.error === "rbBusy", "queue busy over the API", v);
const mp = await get("/api/robots/map", A); ok(mp.oases.length >= 1 && mp.oases[0].me === 1 && mp.oases[0].name === "alice" && mp.rank === 1 && !("uid" in mp.oases[0]), "oasis map lists players without their ids", mp);
v = await post("/api/robots/act", { type: "sell", id: "tower", n: 1 }, A); ok(!v.error && v.res.back > 0, "sell over the API", v);
// work shifts, scrap market, streak, boss
{
  const w = { dates: 1e6 }, q = R.fresh(0); R.build(w, q, "guard", 10);
  ok(code(() => R.work(w, q, 0, "guard", 11, 4)) === "badAction" && code(() => R.work(w, q, 0, "guard", 2, 3)) === "badAction", "work: too many units or odd hours refused");
  const pay = R.work(w, q, 0, "guard", 5, 4); ok(pay === 5 * 4 * 4 * 2 && q.u.guard === 5, "work: units leave the defence", pay);
  ok(R.collect(w, q, 3600000).got === 0 && q.u.guard === 5, "work: not back before the end");
  const d0 = w.dates, c = R.collect(w, q, 4 * 3600000); ok(c.got === pay && c.back === 5 && q.u.guard === 10 && w.dates - d0 === pay, "work: units and pay come back");
  const big = { dates: 1e9 }, bq = R.fresh(0); bq.u.tower = 100; R.work(big, bq, 0, "tower", 100, 8); ok(R.collect(big, bq, 9 * 3600000).got === R.WORK.DAY_MAX, "work: daily pay cap");
  const j = R.fresh(0); j.u.guard = 9; R.work({ dates: 0 }, j, 0, "guard", 1, 1); R.work({ dates: 0 }, j, 0, "guard", 1, 1); R.work({ dates: 0 }, j, 0, "guard", 1, 1);
  ok(code(() => R.work({ dates: 0 }, j, 0, "guard", 1, 1)) === "rbJobs", "work: three shifts at most");
  const m = { dates: 1e6 }, mq = R.fresh(0), now = 5 * 3600000;
  const p = R.scrapPrice(5); ok(p >= 24 && p <= 56 && R.scrapPrice(5) === p, "market: shared stable price in range", p);
  const cost = R.scrapBuy(m, mq, now, 100); ok(cost >= 100 * p && mq.sc === 100, "market: buying costs a little more", cost);
  const got = R.scrapSell(m, mq, now, 100); ok(got <= 100 * p && mq.sc === 0, "market: selling pays a little less", got);
  ok(code(() => R.scrapBuy(m, mq, now, 501)) === "badAction" && code(() => R.scrapSell(m, mq, now, 1)) === "badAction", "market: bad amounts refused");
  R.scrapBuy(m, mq, now, 500); ok(code(() => R.scrapBuy(m, mq, now, 1)) === "rbHold", "market: hold limit");
  const v2 = R.view(mq, m, now); ok(v2.market.hist.length === 8 && v2.market.hist[7] === p, "market: view shows the past hours only", v2.market);
  const st = { dates: 1e9 }, sq = R.fresh(0); R.build(st, sq, "tower", 50); sq.n = 20; R.catchUp(st, sq, R.WAVE_MS * 3, "s");
  ok(sq.st >= 1, "streak: wins in a row counted", sq.st);
  const bs = R.fresh(0); bs.n = 9; ok(R.view(bs, { dates: 0 }, 1).wave.boss === true, "boss: every 10th wave");
}
console.log(`\n== ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
