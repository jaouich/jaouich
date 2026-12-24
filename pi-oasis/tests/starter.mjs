// Starter pack: 0.1 Pi, once per player; dates go to the balance only (never the ranking), plus wheel spins. Fresh harness.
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
ok(me.account.starter && me.account.starter.price === 0.1 && me.account.starter.available === true, "offer is available, 0.1 Pi");
const d0 = Number((await sql("SELECT json_extract(json,'$.dates') d FROM state WHERE uid='" + uidA + "'"))[0]?.d || 0);
const w0 = Number((await sql("SELECT wheel_spins w FROM users WHERE uid='" + uidA + "'"))[0].w || 0);

ok((await buy(HA, uidA, "s0", 0.5)).error === "badPayment", "wrong amount refused");
const r = await buy(HA, uidA, "s1", 0.1);
ok(!r.error, "alice pays 0.1 Pi", r);
me = await get("/api/me", HA);
ok(me.account.starter.available === false, "no longer available");
const d1 = Number((await sql("SELECT json_extract(json,'$.dates') d FROM state WHERE uid='" + uidA + "'"))[0].d);
const w1 = Number((await sql("SELECT wheel_spins w FROM users WHERE uid='" + uidA + "'"))[0].w);
ok(d1 - d0 === 3000, "3,000 dates added", d1 - d0);
ok(w1 - w0 === 2, "2 wheel spins added", w1 - w0);
const sc = (await sql("SELECT week_score s FROM state WHERE uid='" + uidA + "'"))[0].s;
ok(Number(sc) === 0, "ranking score unchanged", sc);
ok((await buy(HA, uidA, "s2", 0.1)).error === "starterDone", "second purchase refused");
console.log(`\n== ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
