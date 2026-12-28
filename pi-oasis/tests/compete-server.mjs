// Oasis Events on the server: ranking and prize claim. Start tests/harness.mjs first (fresh database).
import "../public/logic.js";
const L = globalThis.OasisLogic;
const B = "http://localhost:3457";
const post = (p, b, tok) => fetch(B + p, { method: "POST", headers: { "Content-Type": "application/json", ...(tok ? { Authorization: "Bearer " + tok } : {}) }, body: typeof b === "string" ? b : JSON.stringify(b) }).then((r) => r.text()).then((x) => { try { return JSON.parse(x); } catch { return x; } });
const get = (p, tok) => fetch(B + p, { headers: tok ? { Authorization: "Bearer " + tok } : {} }).then((r) => r.json());
const sql = (q) => post("/__test/sql", q);
const exec = (q) => post("/__test/exec", q);
let pass = 0, fail = 0;
const ok = (c, m, extra) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || extra === undefined ? "" : " -> " + JSON.stringify(extra))); c ? pass++ : fail++; };

const C = (await post("/api/auth", { accessToken: "tokC" })).session;
const uidC = (await sql("SELECT uid FROM users WHERE username='carol'"))[0].uid;
const now = Date.now();
const { cur, next, last } = L.evNow(now);
const ev = last[0];
ok(!!ev && !!next, "there is a finished event to claim and a next one");

let g = await get("/api/events", C);
ok(g.prizes.length === L.EVT.PRIZES.length && g.min === L.EVT.MIN && g.themes.length === L.EVT.THEMES.length, "events page returns prizes and themes", g);
ok((cur ? g.cur && g.cur.id === cur.id : g.cur === null), "the running event (or none on Sunday) is reported");
ok(g.last.length && g.last[0].id === ev.id && g.last[0].pts === 0 && !g.last[0].claimed, "finished event listed, no points yet");
ok((await post("/api/events/claim", { id: ev.id }, C)).error === "ev.noPrize", "no points, no prize");
ok((await post("/api/events/claim", { id: "nope" }, C)).error === "ev.notClaimable", "bad id refused");
if (cur) ok((await post("/api/events/claim", { id: cur.id }, C)).error === "ev.notClaimable", "a running event can't be claimed");

// three players ahead of carol, carol has 40 points -> place 4
for (const [u, p] of [["xa", 90], ["xb", 80], ["xc", 70]]) await exec(`INSERT INTO event_scores (event_id, uid, pts, updated_at) VALUES ('${ev.id}', '${u}', ${p}, ${now})`);
await exec(`INSERT INTO event_scores (event_id, uid, pts, updated_at) VALUES ('${ev.id}', '${uidC}', 5, ${now})`);
ok((await post("/api/events/claim", { id: ev.id }, C)).error === "ev.noPrize", "below the minimum points: no prize");
await exec(`UPDATE event_scores SET pts = 40 WHERE event_id = '${ev.id}' AND uid = '${uidC}'`);
g = await get("/api/events", C);
ok(g.last[0].pts === 40 && g.last[0].place === 4, "place is counted from the scores", g.last[0]);

const before = JSON.parse((await sql(`SELECT json FROM state WHERE uid='${uidC}'`))[0].json);
await exec(`UPDATE state SET json = json_set(json, '$.week.score', 1000) WHERE uid='${uidC}'`);
const wasDates = JSON.parse((await sql(`SELECT json FROM state WHERE uid='${uidC}'`))[0].json).dates;
const r = await post("/api/events/claim", { id: ev.id }, C);
const pr = L.EVT.prize(4);
ok(r.ok && r.place === 4 && r.dates === pr.dates, "claim pays the place-4 prize", r);
const after = JSON.parse((await sql(`SELECT json FROM state WHERE uid='${uidC}'`))[0].json);
ok(after.dates === wasDates + pr.dates, "dates were added", { before: wasDates, after: after.dates });
const sameWeek = ev.wk === L.weekId(Date.now());
ok(sameWeek ? after.week.score === 1000 + Math.floor(1000 * pr.pct / 100) && r.bonus === Math.floor(1000 * pr.pct / 100) : r.bonus === 0, "weekly bonus only in the event's own week", { score: after.week.score, bonus: r.bonus, sameWeek });
ok((await post("/api/events/claim", { id: ev.id }, C)).error === "ev.done", "a prize can be claimed only once");
g = await get("/api/events", C);
ok(g.last[0].claimed === true, "page shows it as claimed");
const ranked = (await sql(`SELECT score FROM week_scores WHERE uid='${uidC}' ORDER BY week_id DESC LIMIT 1`))[0];
ok(!sameWeek || (ranked && ranked.score === after.week.score), "the weekly ranking row follows the bonus", ranked);
console.log(`\n== ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
