// Jerry Kombat's own weekly Pi prizes: separate pool, shares, rollover, no double payment. Fresh harness.
const B = "http://localhost:3457";
const post = (p, b, h = {}) => fetch(B + p, { method: "POST", headers: { "Content-Type": "application/json", ...h }, body: typeof b === "string" ? b : JSON.stringify(b) }).then((r) => r.json());
const get = (p, h = {}) => fetch(B + p, { headers: h }).then((r) => r.json());
const sql = (q) => fetch(B + "/__test/sql", { method: "POST", body: q }).then((r) => r.json()).then((r) => { const { s, ...rest } = r; return Object.values(rest); });
const exec = (q) => fetch(B + "/__test/exec", { method: "POST", body: q });
const pay = (o) => fetch(B + "/__test/pay", { method: "POST", body: JSON.stringify(o) });
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || x === undefined ? "" : " -> " + JSON.stringify(x))); c ? pass++ : fail++; };
const H = async (tok) => ({ Authorization: "Bearer " + (await post("/api/auth", { accessToken: tok })).session });
const HA = await H("tokA"), HB = await H("tokB"), HC = await H("tokC");
const uid = async (n) => (await sql(`SELECT uid FROM users WHERE username='${n}'`))[0][0].uid ?? (await sql(`SELECT uid FROM users WHERE username='${n}'`))[0].uid;
const U = {}; for (const n of ["alice", "bob", "carol"]) { const r = await sql(`SELECT uid FROM users WHERE username='${n}'`); U[n] = (r[0].uid ?? r[0][0].uid); }
const weekId = (t) => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); };
const now = Date.now(), thisW = weekId(now), lastW = weekId(now - 7 * 86400000);
const farmPool = async () => Number((await sql("SELECT COALESCE(SUM(prize_pool),0) AS n FROM weeks"))[0].n);
const kPool = async () => Number((await sql("SELECT COALESCE(SUM(pool),0) AS n FROM kombat_pool"))[0].n);

let q = await get("/api/kombat/pi", HA);
ok(q.pool === 0 && q.n === 20 && q.rank === null && q.estimate === 0, "starts empty: no pool, no rank", q);

const f0 = await farmPool();
await pay({ id: "kp1", uid: "uC", amount: 1, type: "kcoins", pack: "c200k", txid: "t1" });
await post("/api/payments/approve", { paymentId: "kp1" }, HC);
await post("/api/payments/complete", { paymentId: "kp1", txid: "t1" }, HC);
const k1 = await kPool();
ok(k1 > 0.1 && k1 < 0.16, "a Kombat coin pack feeds the Kombat pool (about 15% of the net)", k1);
ok((await farmPool()) === f0, "and not the farm's weekly pool (independent)");

await pay({ id: "kp2", uid: "uC", amount: 1, type: "dates", pack: (await get("/api/me", HC)).packs?.[1]?.id || "d2", txid: "t2" });
const before = await kPool();
await post("/api/payments/approve", { paymentId: "kp2" }, HC); await post("/api/payments/complete", { paymentId: "kp2", txid: "t2" }, HC);
ok((await kPool()) === before, "a farm purchase (dates) does not touch the Kombat pool");

// weekly close: ranking of last week and a pool of 1 Pi
await exec(`INSERT OR REPLACE INTO kombat_pool (week_id, pool, paid) VALUES (${lastW}, 1.0, 0);
 INSERT OR REPLACE INTO kombat_weeks (week_id, uid, earned, updated_at) VALUES (${lastW}, '${U.alice}', 900, 1), (${lastW}, '${U.bob}', 500, 2), (${lastW}, '${U.carol}', 100, 3);`);
await fetch(B + "/__test/cron");
const pr = await sql(`SELECT uid, amount, memo FROM payouts WHERE kind='prize' AND ref='k${lastW}' ORDER BY amount DESC`);
const amt = (u) => Number((pr.find((r) => (r.uid ?? r[0]) === u) || {}).amount ?? 0);
ok(pr.length === 3 && Math.abs(amt(U.alice) - 0.22) < 1e-6 && Math.abs(amt(U.bob) - 0.14) < 1e-6 && Math.abs(amt(U.carol) - 0.10) < 1e-6, "places 1, 2, 3 get 22%, 14%, 10% of the Kombat pool", pr);
ok(Number((await sql(`SELECT paid FROM kombat_pool WHERE week_id=${lastW}`))[0].paid) === 1, "the week is marked paid");
const roll = Number((await sql(`SELECT pool FROM kombat_pool WHERE week_id=${thisW}`))[0].pool);
ok(Math.abs(roll - (k1 + 0.54)) < 1e-6, "what nobody took (54%) rolls into this week's Kombat pool", roll);
await fetch(B + "/__test/cron");
ok(Number((await sql(`SELECT COUNT(*) AS n FROM payouts WHERE kind='prize' AND ref='k${lastW}'`))[0].n) === 3, "closing twice pays nobody twice");
ok(Number((await sql(`SELECT COUNT(*) AS n FROM payouts WHERE kind='prize' AND ref='${lastW}'`))[0].n) === 0, "farm prizes are not mixed with Kombat prizes (different ref)");

q = await get("/api/kombat/pi", HA);
ok(q.last && Math.abs(q.last.pi - 0.22) < 1e-6 && ["waiting", "sent"].includes(q.last.status), "alice sees last week's 0.22 Pi (waiting or sent)", q.last);
await exec(`INSERT OR REPLACE INTO kombat_weeks (week_id, uid, earned, updated_at) VALUES (${thisW}, '${U.bob}', 700, 5), (${thisW}, '${U.alice}', 300, 6)`);
q = await get("/api/kombat/pi", HA);
ok(q.rank === 2 && Math.abs(q.estimate - Math.round(q.pool * 0.14 * 1e7) / 1e7) < 1e-6, "this week: alice is #2 with an estimate of 14% of the pool", q);
ok((await fetch(B + "/api/kombat/pi").then((r) => r.status)) === 401, "no sign-in, no data");
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
