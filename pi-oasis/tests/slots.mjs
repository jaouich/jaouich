// Extra granary slots (1 Pi each): price checks, grant once, the cap, and the slot limit in the game logic. Fresh harness.
const B = "http://localhost:3457";
const post = (p, b, tok) => fetch(B + p, { method: "POST", headers: { "Content-Type": "application/json", ...(tok ? { Authorization: "Bearer " + tok } : {}) }, body: typeof b === "string" ? b : JSON.stringify(b) }).then((r) => r.json());
const get = (p, tok) => fetch(B + p, { headers: tok ? { Authorization: "Bearer " + tok } : {} }).then((r) => r.json());
const sql = (q) => post("/__test/sql", q);
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || x === undefined ? "" : " -> " + JSON.stringify(x))); c ? pass++ : fail++; };
global.window = global; await import("../public/logic.js"); const L = globalThis.OasisLogic, SP = L.STAKEPI;
const A = (await post("/api/auth", { accessToken: "tokA" })).session;
const uid = (await sql("SELECT uid FROM users WHERE username='alice'"))[0].uid;
await get("/api/me", A);
const st = async () => JSON.parse((await sql(`SELECT json FROM state WHERE uid='${uid}'`))[0].json);
let n = 0;
const pay = async (count, amount) => {
  const id = "sl" + ++n;
  await fetch(B + "/__test/pay", { method: "POST", body: JSON.stringify({ id, uid, amount, type: "slots", n: count, txid: "t" + id }) });
  const a = await post("/api/payments/approve", { paymentId: id }, A); if (a.error) return a;
  return post("/api/payments/complete", { paymentId: id, txid: "t" + id }, A);
};
// the logic: the limit is the membership slots plus the bought ones
let s = L.fresh(Date.now()); s.dates = 10000; s.xs = 0;
const stake = (x, tier) => L.apply(x, { type: "stake", opt: L.STAKES[0].id, amount: L.C.MIN_STAKE }, { now: Date.now(), tier: tier || 0, rand: () => 0.5 });
for (let i = 0; i < 3; i++) s = stake(s).s;
let full = null; try { stake(s); } catch (e) { full = e; }
ok(L.stakeSlots(s, 0) === 3 && full && /slotsFull/.test(String(full.code || full.message)), "free tier: 3 slots, the 4th is refused");
s.xs = 2; let s5 = s; for (let i = 0; i < 2; i++) s5 = stake(s5).s;
ok(s5.stakes.length === 5 && L.stakeSlots(s5, 0) === 5, "2 bought slots allow 2 more");
ok(SP.ok(1) && SP.ok(200) && !SP.ok(0) && !SP.ok(201) && !SP.ok(1.5) && SP.cost(7) === 7, "pack size checks and price (1 Pi each)");
// payments
ok((await pay(5, 4)).error === "badPayment", "wrong amount is refused");
ok((await pay(0, 0)).error === "badPayment", "zero slots is refused");
ok((await pay(201, 201)).error === "badPayment", "more than the cap is refused");
ok(!((await st()).xs), "nothing granted by refused payments");
let r = await pay(5, 5); ok(!r.error, "5 slots for 5 Pi are paid", r);
ok((await st()).xs === 5, "xs = 5");
const again = await post("/api/payments/complete", { paymentId: "sl" + n, txid: "tsl" + n }, A);
ok((await st()).xs === 5, "completing the same payment again grants nothing more", again);
r = await pay(10, 10); ok(!r.error && (await st()).xs === 15, "slots stack: 5 + 10 = 15", r);
ok((await pay(190, 190)).error === "slotsMax", "going over the cap is refused before any Pi moves");
r = await pay(185, 185); ok(!r.error && (await st()).xs === 200, "exactly up to the cap works");
const me = await get("/api/me", A);
ok(me.state && me.state.xs === 200, "the game state shows the bought slots");
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
