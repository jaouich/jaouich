// Starter pack: 1 Pi, once per player; dates go to the balance only (never the ranking), plus wheel spins. Fresh harness.
const B = "http://localhost:3457";
const post = (p, b, h = {}) => fetch(B + p, { method: "POST", headers: { "Content-Type": "application/json", ...h }, body: typeof b === "string" ? b : JSON.stringify(b) }).then(async (r) => { const t = await r.text(); try { return JSON.parse(t); } catch { return { raw: t }; } });
const get = (p, h = {}) => fetch(B + p, { headers: h }).then((r) => r.json());
const sql = (q) => post("/__test/sql", q);
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || x === undefined ? "" : " -> " + JSON.stringify(x))); c ? pass++ : fail++; };
const H = async (tok) => ({ Authorization: "Bearer " + (await post("/api/auth", { accessToken: tok })).session });
const buy = async (h, uid, id, amount) => { await fetch(B + "/__test/pay", { method: "POST", body: JSON.stringify({ id, uid, amount, type: "starter", txid: "t" + id }) }); const a = await post("/api/payments/approve", { paymentId: id }, h); if (a.error) return a; return post("/api/payments/complete", { paymentId: id, txid: "t" + id }, h); };
const HA = await H("tokA");
const uidA = (await sql("SELECT uid FROM users WHERE username='alice'"))[0].uid;

let me = await get("/api/me", HA);
ok(me.account.starter && me.account.starter.price === 1 && me.account.starter.available === true, "offer is available, 1 Pi");
const d0 = Number((await sql("SELECT json_extract(json,'$.dates') d FROM state WHERE uid='" + uidA + "'"))[0]?.d || 0);
const w0 = Number((await sql("SELECT wheel_spins w FROM users WHERE uid='" + uidA + "'"))[0].w || 0);

ok((await buy(HA, uidA, "s0", 0.5)).error === "badPayment", "wrong amount refused");
const r = await buy(HA, uidA, "s1", 1);
ok(!r.error, "alice pays 1 Pi", r);
me = await get("/api/me", HA);
ok(me.account.starter.available === false, "no longer available");
const d1 = Number((await sql("SELECT json_extract(json,'$.dates') d FROM state WHERE uid='" + uidA + "'"))[0].d);
const w1 = Number((await sql("SELECT wheel_spins w FROM users WHERE uid='" + uidA + "'"))[0].w);
ok(d1 - d0 === 30000, "30,000 dates added", d1 - d0);
ok(w1 - w0 === 20, "20 wheel spins added", w1 - w0);
const exj = (await sql("SELECT json FROM express WHERE uid='" + uidA + "'"))[0];
ok(exj && JSON.parse(exj.json).tk === 5, "5 Camel Express tokens added", exj);
const sc = (await sql("SELECT week_score s FROM state WHERE uid='" + uidA + "'"))[0].s;
ok(Number(sc) === 0, "ranking score unchanged", sc);
ok((await buy(HA, uidA, "s2", 1)).error === "starterDone", "second purchase refused");
// two payments approved before either completes: only the first one may grant
const HB = await H("tokB"); const uidB = (await sql("SELECT uid FROM users WHERE username='bob'"))[0].uid;
for (const id of ["r1", "r2"]) await fetch(B + "/__test/pay", { method: "POST", body: JSON.stringify({ id, uid: uidB, amount: 1, type: "starter", txid: "t" + id }) });
const a1 = await post("/api/payments/approve", { paymentId: "r1" }, HB), a2 = await post("/api/payments/approve", { paymentId: "r2" }, HB);
await post("/api/payments/complete", { paymentId: "r1", txid: "tr1" }, HB); await post("/api/payments/complete", { paymentId: "r2", txid: "tr2" }, HB);
const wb = Number((await sql("SELECT wheel_spins w FROM users WHERE uid='" + uidB + "'"))[0].w);
const db = Number((await sql("SELECT json_extract(json,'$.bought') b FROM state WHERE uid='" + uidB + "'"))[0].b || 0);
ok(!a1.error, "bob first approve ok", a1);
ok(db === 30000 && wb === 20, "race: granted once only", { db, wb });
console.log(`\n== ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
