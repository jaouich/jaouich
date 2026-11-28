// Referral race: weekly ranking of invited friends who really played, in-game prizes for the top 50. Fresh harness.
const B = "http://localhost:3457";
const post = (p, b, h = {}) => fetch(B + p, { method: "POST", headers: { "Content-Type": "application/json", ...h }, body: JSON.stringify(b) }).then((r) => r.json());
const get = (p, h = {}) => fetch(B + p, { headers: h }).then((r) => r.json());
const sql = (q) => fetch(B + "/__test/sql", { method: "POST", body: q }).then((r) => r.json());
const exec = (q) => fetch(B + "/__test/exec", { method: "POST", body: q });
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || x === undefined ? "" : " -> " + JSON.stringify(x))); c ? pass++ : fail++; };
global.window = global; await import("../public/logic.js");
const L = globalThis.OasisLogic, R = L.REFRACE, DAY = 86400000, now = Date.now(), wk = L.weekId(now), last = L.weekId(now - 7 * DAY);
const A = (await post("/api/auth", { accessToken: "tokA" })).session, Bt = (await post("/api/auth", { accessToken: "tokB" })).session;
await post("/api/auth", { accessToken: "tokC" }); await post("/api/auth", { accessToken: "tokD" });
const uid = async (n) => (await sql(`SELECT uid FROM users WHERE username='${n}'`))[0].uid;
const [uA, uB, uC, uD] = [await uid("alice"), await uid("bob"), await uid("carol"), await uid("dina")];
const au = (t) => ({ Authorization: "Bearer " + t });
ok(R.N === 50 && R.weekPrize(1).dates > R.weekPrize(2).dates && R.weekPrize(50).dates > 0 && R.weekPrize(51).dates === 0, "top 50 get prizes, better ranks get more");
// alice brought 3 friends this week, bob 1; one unpaid (didn't play) and one old
await exec(`DELETE FROM ref_rewards; INSERT INTO ref_rewards (invitee, inviter, at, paid) VALUES ('i1','${uA}',${wk + 1000},1),('i2','${uA}',${wk + 2000},1),('i3','${uA}',${wk + 3000},1),('i4','${uA}',${wk + 4000},0),('i5','${uB}',${wk + 5000},1),('i6','${uB}',${last + 1000},1)`);
let d = await get("/api/ref/race", au(A));
ok(d.top.length === 2 && d.top[0].username === "alice" && d.top[0].n === 3 && d.top[1].username === "bob" && d.top[1].n === 1, "only friends who really played this week count", d.top);
ok(d.me.rank === 1 && d.me.n === 3 && d.ahead === null, "alice is first, nobody ahead");
d = await get("/api/ref/race", au(Bt));
ok(d.me.rank === 2 && d.me.n === 1 && d.ahead.username === "alice" && d.ahead.need === 3, "bob needs 3 more invites to pass alice", d);
const dC = await post("/api/auth", { accessToken: "tokC" });
d = await get("/api/ref/race", au(dC.session));
ok(d.me.rank === 0 && d.me.n === 0 && d.ahead && d.ahead.username === "bob", "someone with no invites is unranked and sees who to catch");
ok(d.hall.length === 2 && d.hall[0].username === "alice" && d.hall[0].n === 3 && d.hall[1].n === 2, "the hall of fame counts all time", d.hall);
// cap per week
let rows = ""; for (let i = 0; i < R.CAP + 20; i++) rows += `('c${i}','${uD}',${wk + 10 + i},1),`;
await exec(`INSERT INTO ref_rewards (invitee, inviter, at, paid) VALUES ${rows.slice(0, -1)}`);
d = await get("/api/ref/race", au(A));
ok(d.top[0].username === "dina" && d.top[0].n === R.CAP, "a bot farm is capped per week", d.top[0]);
// weekly prizes (cron) for LAST week
await exec(`DELETE FROM ref_rewards; INSERT INTO ref_rewards (invitee, inviter, at, paid) VALUES ('p1','${uA}',${last + 1000},1),('p2','${uA}',${last + 2000},1),('p3','${uB}',${last + 3000},1),('p4','${uC}',${last + 4000},0)`);
await exec(`INSERT OR IGNORE INTO season_paid (season, at) SELECT 0, 1 WHERE 0`).catch(() => {});
const dates = async (u) => Number((await sql(`SELECT json_extract(json,'$.dates') AS d FROM state WHERE uid='${u}'`))[0]?.d || 0);
await post("/api/me", {}, au(A)); await post("/api/me", {}, au(Bt));
const a0 = await dates(uA), b0 = await dates(uB), c0 = await dates(uC);
const jry = async (u) => Number((await sql(`SELECT jry_pts AS j FROM users WHERE uid='${u}'`))[0].j);
const ja0 = await jry(uA);
await fetch(B + "/__test/cron");
ok((await dates(uA)) - a0 === R.weekPrize(1).dates && (await dates(uB)) - b0 === R.weekPrize(2).dates && (await dates(uC)) === c0, "last week's top 50 get their dates; a player with only unpaid invites gets nothing", [await dates(uA) - a0, await dates(uB) - b0]);
ok((await jry(uA)) - ja0 === R.weekPrize(1).jry, "and their JRY points");
const a1 = await dates(uA); await fetch(B + "/__test/cron");
ok((await dates(uA)) === a1, "prizes are paid once per week");
ok((await sql("SELECT COUNT(*) AS n FROM ref_week_paid"))[0].n === 1, "the week is marked paid");
console.log(`== ${pass} passed, ${fail} failed`);
