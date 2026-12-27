// Card board: place cards, collect income, merge, weekly ranking. Fresh harness.
const B = "http://localhost:3457";
const post = (p, b, h = {}) => fetch(B + p, { method: "POST", headers: { "Content-Type": "application/json", ...h }, body: JSON.stringify(b) }).then((r) => r.json());
const get = (p, h = {}) => fetch(B + p, { headers: h }).then((r) => r.json());
const sql = (q) => fetch(B + "/__test/sql", { method: "POST", body: q }).then((r) => r.json());
const exec = (q) => fetch(B + "/__test/exec", { method: "POST", body: q });
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || x === undefined ? "" : " -> " + JSON.stringify(x))); c ? pass++ : fail++; };
global.window = global; await import("../public/logic.js"); await import("../public/kombat-logic.js");
const L = globalThis.OasisLogic, KL = globalThis.KombatLogic, BD = L.BOARD, now0 = Date.now(), H = 3600e3;
const A = (await post("/api/auth", { accessToken: "tokA" })).session, Bt = (await post("/api/auth", { accessToken: "tokB" })).session;
const au = (t) => ({ Authorization: "Bearer " + t });
const uA = (await sql("SELECT uid FROM users WHERE username='alice'"))[0].uid, uB = (await sql("SELECT uid FROM users WHERE username='bob'"))[0].uid;
await post("/api/me", {}, au(A)); await post("/api/me", {}, au(Bt));
ok(BD.slots(1) === 6 && BD.slots(10) === 8 && BD.slots(999) === 6 + 199, "6 slots at the start, +1 per 5 levels, no maximum");
ok(BD.rate("common", 2) === 100 && BD.rate("epic", 1) === 400 && BD.pts("rare", 3) === 27, "income and points grow with level");
// items: alice has 3 palms (common), 1 lamp (rare), 1 dagger (epic); bob 1 palm
let id = 100; const give = async (u, kind, ed) => { await exec(`INSERT INTO nft_items (id, kind, edition, owner, minted_at) VALUES (${++id}, '${kind}', ${ed}, '${u}', 1)`); return id; };
const p1 = await give(uA, "palm", 1), p2 = await give(uA, "palm", 2), p3 = await give(uA, "palm", 3), lamp = await give(uA, "lamp", 1), dag = await give(uA, "dagger", 1), bp = await give(uB, "palm", 4);
const dates = async (u) => Number((await sql(`SELECT json_extract(json,'$.dates') AS d FROM state WHERE uid='${u}'`))[0].d);
const xp = async (u) => Number((await sql(`SELECT COALESCE(json_extract(json,'$.xp'),0) AS d FROM state WHERE uid='${u}'`))[0].d);
let r = await post("/api/board/place", { item: p1 }, au(A));
ok(r.board && r.board.placed.length === 1 && r.board.placed[0].slot === 0, "a card goes to the first free slot", r);
ok((await post("/api/board/place", { item: p1 }, au(A))).error === "bd.placed", "a placed card can't be placed twice");
ok((await post("/api/board/place", { item: bp }, au(A))).error === "k.nftNotYours", "you can only place your own cards");
await post("/api/board/place", { item: lamp }, au(A)); await post("/api/board/place", { item: dag }, au(A));
let v = await get("/api/board", au(A));
ok(v.placed.length === 3 && v.perHour === 40 + 120 + 400 && v.ptsPerHour === 1 + 3 + 8 && v.slots === 6, "per-hour income and points add up", v);
ok(v.cards.length === 2 && v.cards.every((c) => c.kind === "palm"), "the rest are in the collection list");
// collect after 3 hours
await exec(`UPDATE board_state SET at = ${Date.now() - 3 * H} WHERE uid = '${uA}'`);
const d0 = await dates(uA), x0 = await xp(uA);
r = await post("/api/board/collect", {}, au(A));
ok(Math.abs(r.dates - 3 * 560) <= 2 && (await dates(uA)) - d0 === r.dates, "collecting pays 3 hours of income", r.dates);
ok((await xp(uA)) === x0, "board dates never count for the level");
ok((await get("/api/board", au(A))).me.pts === r.pts && r.pts >= 3 * 12 - 1, "board points feed the weekly ranking", r.pts);
r = await post("/api/board/collect", {}, au(A));
ok(r.dates <= 1, "collecting again right away pays nothing");
// cap 12h and parallel collect
await exec(`UPDATE board_state SET at = ${Date.now() - 40 * H} WHERE uid = '${uA}'`);
const d1 = await dates(uA);
const rs = await Promise.all([post("/api/board/collect", {}, au(A)), post("/api/board/collect", {}, au(A)), post("/api/board/collect", {}, au(A))]);
const paid = (await dates(uA)) - d1;
ok(paid >= 12 * 560 - 2 && paid <= 12 * 560 + 2, "income is capped at 12 hours and parallel collects pay once", [paid, rs.map((x) => x.dates)]);
// slot limit
for (let i = 0; i < 4; i++) { const k = await give(uA, "moon", i + 1); await post("/api/board/place", { item: k }, au(A)); }
const extra = await give(uA, "moon", 9);
ok((await post("/api/board/place", { item: extra }, au(A))).error === "bd.full", "no free slot: refused (6 slots)");
// remove
ok((await post("/api/board/remove", { item: lamp }, au(A))).board.placed.length === 5, "removing frees a slot");
ok((await post("/api/board/remove", { item: lamp }, au(A))).error === "bd.notPlaced", "removing a card that isn't placed is refused");
// merge
ok((await post("/api/board/merge", { a: p1, b: lamp }, au(A))).error === "bd.noMatch", "different designs don't merge");
ok((await post("/api/board/merge", { a: p1, b: p1 }, au(A))).error === "badAction", "a card can't merge with itself");
r = await post("/api/board/merge", { a: p2, b: p1 }, au(A)); // p1 is placed, p2 is not
ok(r.kept && r.kept.id === p1 && r.kept.lvl === 2, "the lower number stays and levels up", r);
ok((await sql(`SELECT owner FROM nft_items WHERE id=${p2}`))[0].owner === "burned", "the other copy is burned");
ok((await sql(`SELECT COUNT(*) AS n FROM nft_items WHERE kind='palm'`))[0].n === 4, "burned numbers stay counted in the supply");
r = await post("/api/board/merge", { a: p1, b: p3 }, au(A));
ok(r.error === "bd.noMatch", "level 2 and level 1 don't merge", r.error);
// merge where only the burned one is placed: the merged card takes its slot
const q1 = await give(uA, "jar", 1), q2 = await give(uA, "jar", 2);
await post("/api/board/place", { item: q2 }, au(A));
r = await post("/api/board/merge", { a: q1, b: q2 }, au(A));
ok(r.board.placed.some((x) => x.id === q1 && x.lvl === 2) && !r.board.placed.some((x) => x.id === q2), "the merged card takes the burned card's slot", r.board && r.board.placed);
// double merge in parallel
const w1 = await give(uA, "tea", 1), w2 = await give(uA, "tea", 2), w3 = await give(uA, "tea", 3);
const ms = await Promise.all([post("/api/board/merge", { a: w1, b: w2 }, au(A)), post("/api/board/merge", { a: w1, b: w2 }, au(A))]);
ok(ms.filter((x) => x.kept).length === 1 && (await sql(`SELECT lvl FROM nft_items WHERE id=${w1}`))[0].lvl === 2, "two parallel merges: only one happens", ms.map((x) => x.error));
// max level
await exec(`UPDATE nft_items SET lvl = 5 WHERE id IN (${w1}, ${w3})`);
ok((await post("/api/board/merge", { a: w1, b: w3 }, au(A))).kept && (await sql(`SELECT lvl FROM nft_items WHERE id=${w1}`))[0].lvl === 6, "no maximum card level: level 5 merges into 6");
// trading rules
ok((await post("/api/nft/list", { id: dag, price: 50000, cur: "coins" }, au(A))).ok, "list a placed card for sale");
ok(!(await get("/api/board", au(A))).placed.some((x) => x.id === dag), "a card put on sale leaves the board");
ok((await post("/api/board/place", { item: dag }, au(A))).error === "bd.listed", "a card on sale can't be placed");
await post("/api/nft/list", { id: dag, price: null }, au(A));
await post("/api/board/place", { item: dag }, au(A));
await exec("UPDATE users SET created_at = 1");
const gf = await post("/api/gift", { to: "bob", what: "item", id: dag }, au(A));
ok(!gf.error && !(await get("/api/board", au(A))).placed.some((x) => x.id === dag), "a gifted card leaves the board", gf.error);
// weekly ranking + prizes
const last = L.weekId(now0 - 7 * 86400000);
await exec(`INSERT OR REPLACE INTO board_weeks (week_id, uid, pts, updated_at) VALUES (${last}, '${uA}', 500, 1), (${last}, '${uB}', 300, 2)`);
const a0 = await dates(uA), b0 = await dates(uB);
await fetch(B + "/__test/cron");
ok((await dates(uA)) - a0 === L.MG.weekPrize(1).dates && (await dates(uB)) - b0 === L.MG.weekPrize(2).dates, "last week's board ranking pays its prizes");
const a1 = await dates(uA); await fetch(B + "/__test/cron");
ok((await dates(uA)) === a1 && (await sql("SELECT COUNT(*) AS n FROM board_week_paid"))[0].n === 1, "paid once per week");
console.log(`== ${pass} passed, ${fail} failed`);
