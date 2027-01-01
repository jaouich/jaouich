// Daily stake allowance: 5 free per UTC day, bought stakes are a bank used up once. Fresh harness.
const B = "http://localhost:3457";
const post = (p, b, tok) => fetch(B + p, { method: "POST", headers: { "Content-Type": "application/json", ...(tok ? { Authorization: "Bearer " + tok } : {}) }, body: typeof b === "string" ? b : JSON.stringify(b) }).then((r) => r.text()).then((x) => { try { return JSON.parse(x); } catch { return x; } });
const get = (p, tok) => fetch(B + p, { headers: tok ? { Authorization: "Bearer " + tok } : {} }).then((r) => r.json());
const sql = (q) => post("/__test/sql", q);
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || x === undefined ? "" : " -> " + JSON.stringify(x))); c ? pass++ : fail++; };
global.window = global; await import("../public/logic.js"); const L = globalThis.OasisLogic, SD = L.STAKEDAY;

// --- logic ---
const now = Date.UTC(2026, 11, 29, 10), DAY = 86400000;
let s = L.fresh(now); s.dates = 1e6; s.xs = 50;
const stake = (x, t) => L.apply(x, { type: "stake", opt: L.STAKES[0].id, amount: L.C.MIN_STAKE }, { now: t, tier: 0, rand: () => 0.5 });
for (let i = 0; i < 5; i++) s = stake(s, now).s;
ok(s.sd.used === 5 && s.sd.bank === 0 && SD.left(s, now) === 0, "5 free stakes used");
let err = null; try { stake(s, now); } catch (e) { err = e; }
ok(err && err.code === "stakeDayLimit", "the 6th is refused", err && err.code);
ok(s.stakes.length === 5 && s.dates === 1e6 - 50, "a refused stake changes nothing");
s.sd.bank = 2;
s = stake(s, now).s; s = stake(s, now).s;
ok(s.sd.bank === 0 && s.sd.used === 7, "bought stakes are used after the free ones, one each");
err = null; try { stake(s, now); } catch (e) { err = e; }
ok(err && err.code === "stakeDayLimit", "bank used up: refused again");
const s2 = L.normalize ? null : null;
s.sd.bank = 3;
const t2 = now + DAY;
s = stake(s, t2).s;
ok(s.sd.day === Math.floor(t2 / DAY) && s.sd.used === 1 && s.sd.bank === 3, "next UTC day: free stakes come back, the bank is kept", s.sd);
let s3 = L.fresh(now); s3.dates = 100; s3.xs = 0;
for (let i = 0; i < 3; i++) s3 = stake(s3, now).s;
err = null; try { stake(s3, now); } catch (e) { err = e; }
ok(err && err.code === "slotsFullFree" && s3.sd.used === 3, "a stake refused for another reason does not use the allowance", s3.sd);
ok(SD.PACKS.map((p) => p.price + ":" + p.n).join() === "1:20,5:100,10:200", "packs: 1 Pi = 20, 5 Pi = 100, 10 Pi = 200");

// --- server ---
const A = (await post("/api/auth", { accessToken: "tokA" })).session;
const uid = (await sql("SELECT uid FROM users WHERE username='alice'"))[0].uid;
await get("/api/me", A);
const st = async () => JSON.parse((await sql(`SELECT json FROM state WHERE uid='${uid}'`))[0].json);
let n = 0;
const pay = async (pack, amount) => {
  const id = "sd" + ++n;
  await fetch(B + "/__test/pay", { method: "POST", body: JSON.stringify({ id, uid, amount, type: "stakes", pack, txid: "t" + id }) });
  const a = await post("/api/payments/approve", { paymentId: id }, A); if (a.error) return a;
  const c = await post("/api/payments/complete", { paymentId: id, txid: "t" + id }, A); c.id = id; return c;
};
ok((await pay("s20", 0.5)).error === "badPayment", "wrong amount refused");
ok((await pay("nope", 1)).error === "badPayment", "unknown pack refused");
let r = await pay("s20", 1);
ok(!r.error && (await st()).sd.bank === 20, "1 Pi: +20 stakes", r.error || (await st()).sd);
await post("/api/payments/complete", { paymentId: r.id, txid: "t" + r.id }, A);
ok((await st()).sd.bank === 20, "completing twice credits once");
r = await pay("s100", 5); ok((await st()).sd.bank === 120, "5 Pi: +100 stakes");
r = await pay("s200", 10); ok((await st()).sd.bank === 320, "10 Pi: +200 stakes");
// through the real game: 5 free, then the bank
await sql(`UPDATE state SET json = json_set(json, '$.dates', 1000000, '$.xs', 50) WHERE uid='${uid}'`);
let last = null;
for (let i = 0; i < 8; i++) last = await post("/api/action", { action: { type: "stake", opt: L.STAKES[0].id, amount: 10 } }, A);
const sdNow = (await st()).sd;
ok(!last.error && sdNow.used === 8 && sdNow.bank === 317, "8 stakes: 5 free + 3 from the bank", sdNow);
// --- grandfathered buyers (state.sg): slots bought before the allowance keep unlimited daily stakes ---
{
  let g = L.fresh(now); g.dates = 1e6; g.xs = 20; g.sg = 1;
  let e2 = null; try { for (let i = 0; i < 12; i++) g = stake(g, now).s; } catch (e) { e2 = e; }
  ok(!e2 && g.stakes.length === 12 && g.sd.used === 0, "sg: 12 stakes in one day, allowance untouched", e2 && e2.code);
  let n2 = L.fresh(now); n2.dates = 1e6; n2.xs = 20; // bought slots but NOT grandfathered
  e2 = null; try { for (let i = 0; i < 12; i++) n2 = stake(n2, now).s; } catch (e) { e2 = e; }
  ok(e2 && e2.code === "stakeDayLimit" && n2.stakes.length === 5, "no sg: still 5 a day", e2 && e2.code);
  ok(L.normalize(Object.assign(L.fresh(now), { sg: 1 }), now).sg === 1 && L.normalize(L.fresh(now), now).sg === 0, "normalize keeps sg, default 0");
}
await sql(`UPDATE state SET json = json_set(json, '$.sg', 1) WHERE uid='${uid}'`);
r = await pay("s20", 1);
ok((await st()).sg === 1, "sg survives a stakes pack payment (the sd rewrite)", (await st()).sg);
await post("/api/action", { action: { type: "stake", opt: L.STAKES[0].id, amount: 10 } }, A);
ok((await st()).sg === 1, "sg survives a saved action");
const mig = await sql("SELECT COUNT(*) AS c FROM osc_cfg WHERE k='stake_sg_v1'");
ok(Number(mig[0].c) === 1, "migration marker written once", mig);
console.log(`== ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
