// Kombat Pi upgrades: tank, auto-collector, forge, pass, rebirth. Fresh harness.
const B = "http://localhost:3457";
const call = (p, b, h = {}) => fetch(B + p, { method: "POST", headers: { "Content-Type": "application/json", ...h }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, j: await r.json().catch(() => ({})) }));
const sql = (q) => fetch(B + "/__test/sql", { method: "POST", body: q }).then((r) => r.json());
const exec = (q) => fetch(B + "/__test/exec", { method: "POST", body: q });
const pay = (o) => fetch(B + "/__test/pay", { method: "POST", body: JSON.stringify(o) });
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || x === undefined ? "" : " -> " + JSON.stringify(x))); c ? pass++ : fail++; };
const H = async (tok) => ({ Authorization: "Bearer " + (await call("/api/auth", { accessToken: tok })).j.session });
const HA = await H("tokA");
const kstate = async () => { const r = await sql("SELECT json FROM state WHERE uid = (SELECT uid FROM users WHERE username='alice')"); const v = r[0].json ?? Object.values(r)[0]?.json; return JSON.parse(v).kombat || {}; };
let n = 0;
const buy = async (o) => { const id = "ku" + ++n; await pay({ id, uid: "uA", type: "kup", txid: "tx" + n, ...o }); const a = await call("/api/payments/approve", { paymentId: id }, HA); if (a.status !== 200) return { status: a.status }; const c = await call("/api/payments/complete", { paymentId: id, txid: "tx" + n }, HA); return { status: c.status, c }; };

// Forge
let r = await buy({ amount: 1, kind: "forge", lv: 1 });
ok(r.status === 400, "forge level 1 costs 0.5: 1 Pi is refused");
r = await buy({ amount: 0.5, kind: "forge", lv: 2 });
ok(r.status === 400, "level 2 cannot be bought before level 1");
r = await buy({ amount: 0.5, kind: "forge", lv: 1 });
ok(r.status === 200 && (await kstate()).forge === 1, "forge level 1 for 0.5 Pi is granted");
r = await buy({ amount: 0.5, kind: "forge", lv: 1 });
ok(r.status === 400 && (await kstate()).forge === 1, "the same level cannot be bought twice");
r = await buy({ amount: 0.5, kind: "forge", lv: 2 });
ok(r.status === 200 && (await kstate()).forge === 2, "level 2 for 0.5 Pi now works");
// Tank
r = await buy({ amount: 1, kind: "tank", pack: "t1" });
ok(r.status === 200 && (await kstate()).ex === 2000, "tank +2,000 energy for 1 Pi");
r = await buy({ amount: 1, kind: "tank", pack: "t3" });
ok(r.status === 400, "wrong price for a tank pack refused");
await buy({ amount: 7, kind: "tank", pack: "t3" }); await buy({ amount: 7, kind: "tank", pack: "t3" }); await buy({ amount: 7, kind: "tank", pack: "t3" });
ok((await kstate()).ex === 30000, "energy tank stops at the 30,000 cap");
r = await buy({ amount: 1, kind: "tank", pack: "t1" });
ok(r.status === 400, "nothing sold once the tank is full");
// Auto
r = await buy({ amount: 2, kind: "auto", lv: 2 });
ok(r.status === 400, "auto level 2 before level 1 refused");
r = await buy({ amount: 1, kind: "auto", lv: 1 });
ok(r.status === 200 && (await kstate()).auto === 1, "auto-collector level 1 (12 h) for 1 Pi");
// Pass
const t0 = Date.now();
r = await buy({ amount: 3, kind: "pass" });
const ps = (await kstate()).passUntil;
ok(r.status === 200 && ps > t0 + 29.9 * 86400000 && ps < t0 + 30.1 * 86400000, "pass lasts 30 days");
r = await buy({ amount: 3, kind: "pass" });
ok(Math.abs((await kstate()).passUntil - ps - 30 * 86400000) < 5000, "buying again adds 30 more days");
// Maths in the shared rules
const KL = (await import("../public/kombat-logic.js")).default || globalThis.KombatLogic;
const k0 = KL.norm({ v: 1, coins: 0, total: 0, energy: 1000, eAt: 0, tap: 0, cap: 0, cards: { shop: 3 }, last: 0 }, 1);
const base = KL.pph(k0, 0);
const k1 = { ...k0, forge: 2, passOn: 1, reb: 1 };
ok(KL.pph(k1, 0) === Math.floor(base * (1 + 0.1 + 0.2 + 0.1)) || base === 0, "profit: forge 2 levels +10%, pass +20%, rebirth +10%", [base, KL.pph(k1, 0)]);
ok(KL.maxEnergy({ ...k0, ex: 2000 }) === 3000 && KL.maxEnergy({ ...k0, ex: 999999 }) === 31000, "tank adds energy, capped at +30,000");
ok(KL.offlineH({}) === 6 && KL.offlineH({ auto: 1 }) === 12 && KL.offlineH({ auto: 3 }) === 48, "offline hours: 6 base, 12/24/48 with the auto-collector");
ok(KL.refillsMax({}) === 6 && KL.refillsMax({ passOn: 1 }) === 8, "the pass gives 2 more free refills");
// Kombat pool got the money, the farm pool did not
const kp = Number((await sql("SELECT COALESCE(SUM(pool),0) AS n FROM kombat_pool"))[0].n), fp = Number((await sql("SELECT COALESCE(SUM(prize_pool),0) AS n FROM weeks"))[0].n);
ok(kp > 0 && fp === 0, "upgrade payments feed the Kombat pool only", [kp, fp]);
// Rebirth
await exec(`UPDATE state SET json = json_set(json, '$.kombat.cards', json('{"shop":30,"farm":30}'), '$.kombat.coins', 5000) WHERE uid=(SELECT uid FROM users WHERE username='alice')`);
let a = await call("/api/action", { action: { type: "kRebirth" } }, HA);
const ks = await kstate();
ok(a.status === 200 && ks.reb === 1 && Object.keys(ks.cards || {}).length === 0 && ks.coins < 100, "rebirth with 60 card levels resets cards and coins, +1 rebirth", ks.reb);
a = await call("/api/action", { action: { type: "kRebirth" } }, HA);
ok(a.status === 400, "rebirth with no cards is refused");
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
