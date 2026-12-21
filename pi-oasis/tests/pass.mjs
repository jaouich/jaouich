// Prize Pass: 1 Pi / 30 days. Pi prizes are only paid to players with an active pass (or in the grace period). Fresh harness.
const B = "http://localhost:3457";
const post = (p, b, h = {}) => fetch(B + p, { method: "POST", headers: { "Content-Type": "application/json", ...h }, body: typeof b === "string" ? b : JSON.stringify(b) }).then(async (r) => { const t = await r.text(); try { return JSON.parse(t); } catch { return t; } });
const get = (p, h = {}) => fetch(B + p, { headers: h }).then((r) => r.json());
const sql = (q) => post("/__test/sql", q);
const exec = (q) => post("/__test/exec", q);
const setEnv = (key, value) => post("/__test/env", { key, value });
const cron = () => fetch(B + "/__test/cron").then((r) => r.text());
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || x === undefined ? "" : " -> " + JSON.stringify(x))); c ? pass++ : fail++; };
const H = async (tok) => ({ Authorization: "Bearer " + (await post("/api/auth", { accessToken: tok })).session });
const buy = async (h, uid, id, amount) => { await fetch(B + "/__test/pay", { method: "POST", body: JSON.stringify({ id, uid, amount, type: "prizepass", txid: "t" + id }) }); const a = await post("/api/payments/approve", { paymentId: id }, h); if (a.error) return a; return post("/api/payments/complete", { paymentId: id, txid: "t" + id }, h); };
const weekId = (t) => { const d = new Date(t); const day = (d.getUTCDay() + 6) % 7; return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day); };
const now = Date.now(), lastWeek = weekId(now - 7 * 86400000), thisWeek = weekId(now);
const HA = await H("tokA"), HB = await H("tokB");
const uidA = (await sql("SELECT uid FROM users WHERE username='alice'"))[0].uid, uidB = (await sql("SELECT uid FROM users WHERE username='bob'"))[0].uid;

// requirement off by default: nothing changes
let me = await get("/api/me", HA);
ok(me.account.pass && me.account.pass.required === false && me.account.pass.price === 1, "off by default; price is 1 Pi");

await setEnv("PASS_REQUIRED", "1");
me = await get("/api/me", HA);
ok(me.account.pass.required === true && me.account.pass.until === 0, "required, alice has no pass");

// payment checks
ok((await buy(HB, uidB, "p0", 0.5)).error === "badPayment", "wrong amount refused");
ok((await buy(HB, uidB, "p1", 1)).ok, "bob pays 1 Pi");
me = await get("/api/me", HB);
ok(Math.abs(me.account.pass.until - Date.now() - 30 * 86400000) < 60000, "bob has 30 days");
await buy(HB, uidB, "p2", 1);
me = await get("/api/me", HB);
ok(Math.abs(me.account.pass.until - Date.now() - 60 * 86400000) < 60000, "paying again adds 30 days");

// weekly prize: both rank, only bob is paid; alice's share rolls over
await exec(`INSERT OR REPLACE INTO weeks (id, prize_pool, paid) VALUES (${lastWeek}, 1.0, 0);
  INSERT OR REPLACE INTO week_scores VALUES (${lastWeek}, '${uidA}', 300, 1), (${lastWeek}, '${uidB}', 200, 2);`);
await cron();
const prizes = await sql("SELECT uid, amount FROM payouts WHERE kind = 'prize' AND ref = '" + lastWeek + "'");
ok(prizes.length === 1 && prizes[0].uid === uidB, "only the player with a pass gets a Pi prize", prizes);
ok(Math.abs(prizes[0].amount - 0.12) < 1e-6, "bob keeps his own place's share (2nd place, 0.12 Pi)", prizes);
const pool = (await sql(`SELECT prize_pool FROM weeks WHERE id=${thisWeek}`))[0];
ok(pool && pool.prize_pool > 0.8, "alice's share and the rest roll into this week's pool", pool);

// grace period: everyone is paid for weeks that ended before PASS_GRACE_UNTIL
await exec(`DELETE FROM payouts; UPDATE weeks SET paid = 0 WHERE id = ${lastWeek}; UPDATE users SET pass_until = NULL;`);
await setEnv("PASS_GRACE_UNTIL", String(Date.now() + 10 * 86400000));
await cron();
const g = await sql("SELECT uid FROM payouts WHERE kind = 'prize' AND ref = '" + lastWeek + "'");
ok(g.length === 2, "grace period: both players are paid", g);
me = await get("/api/me", HA);
ok(me.account.pass.graceUntil > Date.now(), "the app shows the grace end date");

// switch off again
await setEnv("PASS_REQUIRED", "0");
me = await get("/api/me", HA);
ok(me.account.pass.required === false, "can be switched off");
console.log(`\n== ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
