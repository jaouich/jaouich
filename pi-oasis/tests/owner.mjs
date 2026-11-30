// Owner panel server side: admin by session, grouped list, mark sent (balance drops, player told), give back, automatic run skips requested rows. Fresh harness.
const B = "http://localhost:3457";
const post = (p, b, h = {}) => fetch(B + p, { method: "POST", headers: { "Content-Type": "application/json", ...h }, body: JSON.stringify(b) });
const get = (p, h = {}) => fetch(B + p, { headers: h });
const sql = (q) => fetch(B + "/__test/sql", { method: "POST", body: q }).then((r) => r.json());
const exec = (q) => fetch(B + "/__test/exec", { method: "POST", body: q });
const env = (key, value) => fetch(B + "/__test/env", { method: "POST", body: JSON.stringify({ key, value }) });
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || x === undefined ? "" : " -> " + JSON.stringify(x))); c ? pass++ : fail++; };
const { newSeed, publicKeyOf } = await import("../src/stellar.js");
const addr = await publicKeyOf(await newSeed()), addr2 = await publicKeyOf(await newSeed());
const A = (await (await post("/api/auth", { accessToken: "tokA" })).json()).session, Bt = (await (await post("/api/auth", { accessToken: "tokB" })).json()).session, Ct = (await (await post("/api/auth", { accessToken: "tokC" })).json()).session;
const au = (t) => ({ Authorization: "Bearer " + t });
const uid = async (n) => (await sql(`SELECT uid FROM users WHERE username='${n}'`))[0].uid;
const uA = await uid("alice"), uB = await uid("bob"), uC = await uid("carol");
await env("A2U_LIVE", "0");
await exec(`DELETE FROM payouts; INSERT INTO payouts (id, kind, ref, uid, amount, status, created_at, updated_at) VALUES ('o1','prize','100','${uB}',4,'new',1,1),('o2','prize','101','${uB}',2,'new',2,2),('o3','prize','100','${uC}',3,'new',1,1)`);
ok((await get("/api/admin/pi-winners", au(A))).status === 200, "the admin player (session, no token) can read the list");
ok((await get("/api/admin/pi-winners", au(Bt))).status === 403, "a normal player gets 403");
ok((await get("/api/admin/pi-winners")).status === 403, "no login and no token: 403");
ok((await get("/api/admin/pi-winners", { "x-admin-token": "adm" })).status === 200, "the token still works");
ok((await post("/api/admin/pi-winners/paid-user", { username: "bob" }, au(Bt))).status === 403, "a normal player can't mark anything sent");
await post("/api/wallet", { address: addr }, au(Bt)); await post("/api/wallet", { address: addr2 }, au(Ct));
let r = await (await post("/api/pi/withdraw", {}, au(Bt))).json();
ok(r.ok && r.total === 6, "bob requests 6 Pi", r);
ok((await (await post("/api/pi/withdraw", {}, au(Ct))).json()).error === "pw.min", "carol has 3 Pi: under the minimum");
let l = await (await get("/api/admin/pi-winners", au(A))).json();
ok(l.players.length === 1 && l.players[0].username === "bob" && l.players[0].address === addr && l.players[0].total === 6 && l.players[0].weeks.length === 2 && l.requestedTotal === 6, "the panel shows bob with his address, total and weeks", l.players);
ok(l.waiting.length === 1 && l.waiting[0].username === "carol" && l.waiting[0].address === addr2 && l.waiting[0].total === 3, "carol is listed as waiting (not requested)", l.waiting);
// the address changes after the request: the request keeps the old one
await post("/api/wallet", { address: addr2 }, au(Bt));
l = await (await get("/api/admin/pi-winners", au(A))).json();
ok(l.players[0].address === addr && l.players[0].nowAddress === addr2, "the address saved at request time is kept, the new one is shown too");
await post("/api/wallet", { address: addr }, au(Bt));
// mark sent
r = await (await post("/api/admin/pi-winners/paid-user", { username: "@bob", txid: "b".repeat(64) }, au(A))).json();
ok(r.ok && r.rows === 2 && r.pi === 6, "the owner marks bob's prizes as sent (by session)", r);
let acc = (await (await get("/api/me", au(Bt))).json()).account;
ok(acc.piWaiting === 0 && acc.piRequested === 0, "bob's balance dropped to zero", [acc.piWaiting, acc.piRequested]);
ok((await sql(`SELECT COUNT(*) AS n FROM notif_log WHERE uid='${uB}' AND kind='pisent'`))[0].n === 1, "bob was told that his Pi was sent");
ok((await (await post("/api/admin/pi-winners/paid-user", { username: "bob", noProof: true }, au(A))).json()).rows === 0, "marking again does nothing (no double count)");
// history
await exec(`INSERT INTO payouts (id, kind, ref, uid, amount, status, created_at, updated_at) VALUES ('o4','prize','102','${uB}',5,'new',3,3)`);
await post("/api/pi/withdraw", {}, au(Bt));
l = await (await get("/api/admin/pi-winners", au(A))).json();
ok(l.players[0].history.length === 1 && l.players[0].history[0].pi === 6 && l.players[0].history[0].txid === "b".repeat(64), "the panel shows what was sent to him before, with the transaction id", l.players[0].history);
// give back
r = await (await post("/api/admin/pi-winners/unrequest", { username: "bob", noProof: true }, au(A))).json();
acc = (await (await get("/api/me", au(Bt))).json()).account;
ok(r.rows === 1 && acc.piWaiting === 5 && acc.piRequested === 0, "giving a request back returns the Pi to his waiting balance", [r, acc.piWaiting, acc.piRequested]);
// automatic payouts never pick a requested row
await post("/api/pi/withdraw", {}, au(Bt));
await env("A2U_LIVE", "1");
await exec(`INSERT INTO payouts (id, kind, ref, uid, amount, status, created_at, updated_at) VALUES ('o5','prize','103','${uC}',3,'new',4,4)`);
await fetch(B + "/__test/cron");
const st = Object.fromEntries((await sql("SELECT id, status FROM payouts WHERE id IN ('o4','o5')")).map((x) => [x.id, x.status]));
ok(st.o4 === "new", "the automatic run does not touch a requested prize (the owner sends it by hand)", st);
ok(st.o5 !== "new", "while a normal prize is picked by the automatic run", st);
console.log(`== ${pass} passed, ${fail} failed`);
