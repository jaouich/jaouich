// Weekly OSC prizes for the top 10 of the weekly ranking and of each game ranking. Start tests/harness.mjs (fresh) first.
const B = "http://localhost:3457";
const exec = (q) => fetch(B + "/__test/exec", { method: "POST", body: q });
const sql = (q) => fetch(B + "/__test/sql", { method: "POST", body: q }).then((r) => r.json());
let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? "PASS  " : "FAIL  ") + m); c ? pass++ : fail++; };
const weekId = (t) => { const d = new Date(t); const day = (d.getUTCDay() + 6) % 7; return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day); };
const last = weekId(Date.now() - 7 * 86400000);
await fetch(B + "/api/market/state"); // creates the market tables
// 12 players in the weekly ranking (u1 best ... u12), one with score 0; 3 players in the Derby ranking
for (let i = 1; i <= 12; i++) await exec(`INSERT INTO week_scores (week_id, uid, score, updated_at) VALUES (${last}, 'u${i}', ${i === 12 ? 0 : 1000 - i * 10}, ${i})`);
await exec(`INSERT INTO derby_weeks (week_id, uid, pts, updated_at) VALUES (${last}, 'u5', 900, 1), (${last}, 'u6', 800, 2), (${last}, 'u1', 700, 3)`);
await fetch(B + "/__test/exec", { method: "POST", body: `INSERT OR IGNORE INTO season_paid VALUES (${globalThis.OasisLogic?.SEASON?.id?.(Date.now()) - 1 || 0}, 1)` });
await fetch(B + "/__test/cron");
const osc = async (u) => Number(((await sql(`SELECT osc FROM osc_players WHERE uid='${u}'`))[0] || { osc: 0 }).osc);
// weekly: u1 50, u2 30, u3 20, u4..u10 5 ; u11 (rank 11) and u12 (score 0) nothing. Derby adds u5 50, u6 30, u1 20.
ok((await osc("u2")) === 3000, "weekly #2 gets 30 OSC");
ok((await osc("u3")) === 2000, "weekly #3 gets 20 OSC");
ok((await osc("u4")) === 500 && (await osc("u7")) === 500 && (await osc("u10")) === 500, "places 4 to 10 get 5 OSC");
ok((await osc("u11")) === 0 && (await osc("u12")) === 0, "#11 and a zero score get nothing");
ok((await osc("u1")) === 5000 + 2000, "a player in two rankings is paid in both (50 + 20)");
ok((await osc("u5")) === 500 + 5000, "Derby #1 gets 50 on top of the weekly prize (5 + 50)");
const n1 = (await sql("SELECT COUNT(*) AS n FROM osc_audit WHERE act='prize'"))[0].n;
ok(n1 === 13, "every prize is audited (10 weekly + 3 Derby)");
await fetch(B + "/__test/cron");
ok((await osc("u2")) === 3000 && (await sql("SELECT COUNT(*) AS n FROM osc_audit WHERE act='prize'"))[0].n === 13, "a second run pays nothing twice");
ok((await sql(`SELECT COUNT(*) AS n FROM osc_cfg WHERE k LIKE 'wk:%:${last}'`))[0].n === 10, "every ranking is marked as paid for the week");
console.log(`\n== ${pass} passed, ${fail} failed ==`);
