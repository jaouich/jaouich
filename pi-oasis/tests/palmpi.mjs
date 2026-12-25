// Palm boosts bought with Pi: price checks, grant once, stacking and caps, numbers in the game logic, refill limit. Fresh harness.
const B = "http://localhost:3457";
const post = (p, b, tok) => fetch(B + p, { method: "POST", headers: { "Content-Type": "application/json", ...(tok ? { Authorization: "Bearer " + tok } : {}) }, body: typeof b === "string" ? b : JSON.stringify(b) }).then((r) => r.json());
const get = (p, tok) => fetch(B + p, { headers: tok ? { Authorization: "Bearer " + tok } : {} }).then((r) => r.json());
const sql = (q) => post("/__test/sql", q);
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || x === undefined ? "" : " -> " + JSON.stringify(x))); c ? pass++ : fail++; };
global.window = global; await import("../public/logic.js"); const L = globalThis.OasisLogic, P = L.P, PP = L.PALMPI;
const A = (await post("/api/auth", { accessToken: "tokA" })).session;
const uid = (await sql("SELECT uid FROM users WHERE username='alice'"))[0].uid;
await get("/api/me", A);
const st = async () => JSON.parse((await sql(`SELECT json FROM state WHERE uid='${uid}'`))[0].json);
let n = 0;
const pay = async (kind, pack, amount) => {
  const id = "pp" + ++n;
  await fetch(B + "/__test/pay", { method: "POST", body: JSON.stringify({ id, uid, amount, type: "palm", kind, pack, txid: "t" + id }) });
  const a = await post("/api/payments/approve", { paymentId: id }, A); if (a.error) return a;
  return post("/api/payments/complete", { paymentId: id, txid: "t" + id }, A);
};
ok(P.perHit(3, 5) === 9 && P.maxEnergy(2, 100) === 180 && P.perHit(3) === 4, "per hit and energy tank include the boosts");
ok((await pay("hit", "h1", 2)).error === "badPayment", "wrong price for +5 is refused");
ok((await pay("hit", "zzz", 1)).error === "badPayment", "unknown pack is refused");
ok((await pay("cap", "c5", 1)).error === "badPayment", "wrong price for the tank is refused");
ok((await pay("fill", "", 3)).error === "badPayment", "wrong refill price is refused");
let s = await st(); ok(!s.palm.pb && !s.palm.ec, "nothing was granted by refused payments", s.palm);
let r = await pay("hit", "h1", 1); ok(!r.error, "+5 per hit for 1 Pi is paid", r);
s = await st(); ok(s.palm.pb === 5, "pb = 5", s.palm);
await pay("hit", "h5", 5); s = await st(); ok(s.palm.pb === 35, "boosts stack: 5 + 30 = 35", s.palm);
// the same payment is not granted twice
const again = await post("/api/payments/complete", { paymentId: "pp" + n, txid: "t" + "pp" + n }, A); s = await st();
ok(s.palm.pb === 35, "completing the same payment again does not add again", [again, s.palm.pb]);
// energy tank
const e0 = L.palmEnergy(s.palm, Date.now());
await pay("cap", "c5", 5); s = await st();
ok(s.palm.ec === 100 && s.palm.energy >= e0 - 1 && s.palm.energy <= P.maxEnergy(0, 100), "+100 tank, energy not lost", s.palm);
await pay("cap", "c5", 5); s = await st(); ok(s.palm.ec === 200, "the tank has no top limit", s.palm.ec);
// a hit now uses the boosted value
await new Promise((r) => setTimeout(r, 150));
const before = (await st()).dates;
r = await post("/api/action", { action: { type: "pTap", n: 1 } }, A);
ok(r.state && r.state.dates - before >= 1 + 35, "a hit gives 1 + level + 35 dates", r.state && r.state.dates - before);
ok(r.state.week.score >= 36, "the extra dates count for the weekly ranking", r.state.week);
// refill
await post("/api/action", { action: { type: "pTap", n: 15 } }, A);
r = await pay("fill", "", 1); ok(!r.error, "refill is paid", r);
s = await st(); ok(L.palmEnergy(s.palm, Date.now()) >= P.maxEnergy(0, 200) - 1, "energy is full after the refill", s.palm);
r = await pay("fill", "", 1); ok(r.error === "palmFillWait", "a second refill inside the hour is refused before payment", r);
// max hit boost
await sql(`UPDATE state SET json = json_set(json, '$.palm.pb', ${PP.HIT_MAX}) WHERE uid = '${uid}'`).catch(() => {});
await fetch(B + "/__test/exec", { method: "POST", body: `UPDATE state SET json = json_set(json, '$.palm.pb', ${PP.HIT_MAX}) WHERE uid = '${uid}'` });
r = await pay("hit", "h1", 1); ok(r.error === "palmMax", "at the maximum the purchase is refused", r);
s = await st(); ok(s.palm.pb === PP.HIT_MAX, "stays at the cap", s.palm.pb);
// tampered state is clamped by the game logic
await fetch(B + "/__test/exec", { method: "POST", body: `UPDATE state SET json = json_set(json, '$.palm.pb', 99999) WHERE uid = '${uid}'` });
ok((await get("/api/me", A)).state.palm.pb === PP.HIT_MAX, "a tampered value is clamped on load");
// ---- more packs: small tanks, faster refill, level via Pi ----
await fetch(B + "/__test/exec", { method: "POST", body: `UPDATE state SET json = json_set(json, '$.palm.ec', 0, '$.palm.pb', 0) WHERE uid = '${uid}'` });
ok((await pay("cap", "c1", 2)).error === "badPayment" && (await pay("cap", "c10", 5)).error === "badPayment", "wrong price for new tank packs is refused");
await pay("cap", "c1", 1); await pay("cap", "c2", 2); await pay("cap", "c10", 10); await pay("cap", "c20", 20); s = await st();
ok(s.palm.ec === 15 + 35 + 250 + 550, "1/2/10/20 Pi tank packs add 15+35+250+550", s.palm.ec);
await pay("hit", "h10", 10); s = await st(); ok(s.palm.pb === 70, "10 Pi = +70 per hit", s.palm.pb);
await fetch(B + "/__test/exec", { method: "POST", body: `UPDATE state SET json = json_set(json, '$.palm.ec', ${PP.EC_MAX}) WHERE uid = '${uid}'` });
r = await pay("cap", "c1", 1); ok(r.error === "palmMax", "tank at its maximum refuses another pack before payment", r);
ok((await pay("regen", "", 1)).error === "badPayment" && (await pay("lvl", "", 3)).error === "badPayment", "wrong refill-speed / level prices are refused");
await pay("regen", "", 3); s = await st(); ok(s.palm.rg === 1 && P.regenMs(1) === 3600, "refill speed step 1 = 3600 ms per energy", s.palm);
for (let i = 0; i < 6; i++) await pay("regen", "", 3);
s = await st(); ok(s.palm.rg === PP.RG_MAX, "refill speed stops at 5 steps", s.palm.rg);
r = await pay("regen", "", 3); ok(r.error === "palmMax", "sixth step refused", r);
const lv0 = s.palm.lv;
await pay("lvl", "", 2); s = await st(); ok(s.palm.lv === lv0 + 1 && s.palm.pl === 1, "2 Pi = +1 palm level", s.palm);
for (let i = 0; i < 4; i++) await pay("lvl", "", 2);
s = await st(); ok(s.palm.pl === PP.PL_MAX && s.palm.lv === lv0 + 5, "five bought levels", s.palm);
r = await pay("lvl", "", 2); ok(r.error === "palmMax", "sixth bought level refused", r);
await fetch(B + "/__test/exec", { method: "POST", body: `UPDATE state SET json = json_set(json, '$.palm.rg', 99, '$.palm.pl', 99, '$.palm.ec', 99999) WHERE uid = '${uid}'` });
{ const m = (await get("/api/me", A)).state.palm; ok(m.rg === 5 && m.pl === 5 && m.ec === PP.EC_MAX, "tampered rg/pl/ec are clamped on load", m); }
console.log(`== ${pass} passed, ${fail} failed`);
