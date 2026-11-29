// Pi Fireside posts: submit the link, owner reviews, approved posts pay once and feed a weekly ranking. Fresh harness.
const B = "http://localhost:3457";
const post = (p, b, h = {}) => fetch(B + p, { method: "POST", headers: { "Content-Type": "application/json", ...h }, body: JSON.stringify(b) }).then((r) => r.json());
const get = (p, h = {}) => fetch(B + p, { headers: h }).then((r) => r.json());
const sql = (q) => fetch(B + "/__test/sql", { method: "POST", body: q }).then((r) => r.json());
const exec = (q) => fetch(B + "/__test/exec", { method: "POST", body: q });
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || x === undefined ? "" : " -> " + JSON.stringify(x))); c ? pass++ : fail++; };
global.window = global; await import("../public/logic.js");
const L = globalThis.OasisLogic, FS = L.FIRESIDE, DAY = 86400000, now = Date.now();
const A = (await post("/api/auth", { accessToken: "tokA" })).session, Bt = (await post("/api/auth", { accessToken: "tokB" })).session;
const au = (t) => ({ Authorization: "Bearer " + t }), adm = { "x-admin-token": "adm" };
const uA = (await sql("SELECT uid FROM users WHERE username='alice'"))[0].uid, uB = (await sql("SELECT uid FROM users WHERE username='bob'"))[0].uid;
await get("/api/me", au(A)); await get("/api/me", au(Bt));
ok(FS.urlOk("https://fireside.minepi.com/post/123") && !FS.urlOk("http://x.com/a") && !FS.urlOk("hello") && !FS.urlOk("https://jerryoasis9559.pinet.com/?ref=x") && !FS.urlOk("https://x.com/" + "a".repeat(300)), "link rules: https only, not our own app, max 300 chars");
const sub = (url, t = A) => post("/api/fireside/submit", { url }, au(t));
ok((await sub("not a link")).error === "fs.badUrl", "a bad link is refused");
let r = await sub("https://fireside.example/p/1");
ok(r.ok && r.mine[0].status === "pending", "a link is saved as pending", r);
ok((await sub("https://fireside.example/p/2")).error === "fs.daily", "one post a day");
ok((await sub("https://fireside.example/p/1", Bt)).error === "fs.dup", "the same link can't be sent twice (even by someone else)");
ok((await fetch(B + "/api/admin/fireside")).status === 403, "the owner's list needs the admin token");
const lst = await get("/api/admin/fireside", adm);
ok(lst.posts.length === 1 && lst.posts[0].username === "alice", "the owner sees the pending post with the player's name");
const d0 = async () => Number((await sql(`SELECT json_extract(json,'$.dates') AS d FROM state WHERE uid='${uA}'`))[0].d);
const jr = async (u) => Number((await sql(`SELECT jry_pts AS j FROM users WHERE uid='${u}'`))[0].j);
const a0 = await d0(), j0 = await jr(uA), x0 = Number((await sql(`SELECT COALESCE(json_extract(json,'$.xp'),0) AS x FROM state WHERE uid='${uA}'`))[0].x);
r = await post("/api/admin/fireside/decide", { id: lst.posts[0].id, approve: true }, adm);
ok(r.status === "approved" && (await d0()) - a0 === FS.DATES && (await jr(uA)) - j0 === FS.JRY, "approving pays the dates and JRY", r);
ok(Number((await sql(`SELECT COALESCE(json_extract(json,'$.xp'),0) AS x FROM state WHERE uid='${uA}'`))[0].x) === x0, "the reward never counts for the level");
ok((await post("/api/admin/fireside/decide", { id: lst.posts[0].id, approve: true }, adm)).error === "badAction", "a post is decided once (no double pay)");
// reject
await exec(`UPDATE fireside_posts SET created_at = 1`);
r = await sub("https://fireside.example/p/3", Bt);
const b0 = await jr(uB);
await post("/api/admin/fireside/decide", { id: r.mine[0].id, approve: false, note: "not about the game" }, adm);
ok((await jr(uB)) === b0, "a rejected post pays nothing");
// pending cap
await exec(`DELETE FROM fireside_posts WHERE status = 'rejected'; UPDATE fireside_posts SET created_at = 1`);
for (let i = 0; i < FS.MAX_PENDING; i++) { await exec(`INSERT INTO fireside_posts (uid, url, status, created_at) VALUES ('${uB}', 'https://f.example/${i}', 'pending', 1)`); }
ok((await sub("https://f.example/new", Bt)).error === "fs.pending", "too many posts waiting: refused");
// ranking + weekly prizes
const wk = L.weekId(now), last = L.weekId(now - 7 * DAY);
let g = await get("/api/fireside", au(A));
ok(g.top.length === 1 && g.top[0].username === "alice" && g.top[0].n === 1 && g.me.rank === 1, "the weekly ranking counts approved posts", g.top);
await exec(`DELETE FROM fireside_posts; INSERT INTO fireside_posts (uid, url, status, created_at, decided_at) VALUES ('${uA}','https://a.example/1','approved',1,${last + 1000}),('${uA}','https://a.example/2','approved',1,${last + 2000}),('${uB}','https://a.example/3','approved',1,${last + 3000}),('${uB}','https://a.example/4','pending',1,NULL)`);
const a1 = await d0(), b1 = Number((await sql(`SELECT json_extract(json,'$.dates') AS d FROM state WHERE uid='${uB}'`))[0].d);
await fetch(B + "/__test/cron");
ok((await d0()) - a1 === FS.weekPrize(1).dates, "last week's winner gets the prize", (await d0()) - a1);
ok(Number((await sql(`SELECT json_extract(json,'$.dates') AS d FROM state WHERE uid='${uB}'`))[0].d) - b1 === FS.weekPrize(2).dates, "second place gets the second prize");
const a2 = await d0(); await fetch(B + "/__test/cron");
ok((await d0()) === a2, "weekly prizes are paid once");
console.log(`== ${pass} passed, ${fail} failed`);
