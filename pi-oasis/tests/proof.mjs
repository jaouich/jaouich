// Public proof of payouts: exact totals, hidden addresses, tx id required and validated. Fresh harness.
const B = "http://localhost:3457";
const post = (p, b, h = {}) => fetch(B + p, { method: "POST", headers: { "Content-Type": "application/json", ...h }, body: JSON.stringify(b) }).then((r) => r.json());
const get = (p, h = {}) => fetch(B + p, { headers: h }).then((r) => r.json());
const sql = (q) => fetch(B + "/__test/sql", { method: "POST", body: q }).then((r) => r.json());
const exec = (q) => fetch(B + "/__test/exec", { method: "POST", body: q });
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || x === undefined ? "" : " -> " + JSON.stringify(x))); c ? pass++ : fail++; };
const { newSeed, publicKeyOf } = await import("../src/stellar.js");
const addr = await publicKeyOf(await newSeed());
const A = (await post("/api/auth", { accessToken: "tokA" })).session, Bt = (await post("/api/auth", { accessToken: "tokB" })).session;
const auth = (t) => ({ Authorization: "Bearer " + t });
const adm = { "x-admin-token": "adm" };
const uA = (await sql("SELECT uid FROM users WHERE username='alice'"))[0].uid, uB = (await sql("SELECT uid FROM users WHERE username='bob'"))[0].uid;
await post("/api/wallet", { address: addr }, auth(A));
let t = await get("/api/transparency");
ok(t.won === 0 && t.sent === 0 && t.recent.length === 0, "empty at first: 0 won, 0 sent, nothing listed", t);
// alice: 3 prize weeks (requested), bob: 1 waiting, 1 spent, 1 refund (must not count)
await exec(`INSERT INTO payouts (id, kind, ref, uid, amount, status, req_at, req_wallet, created_at, updated_at) VALUES
 ('a1','prize','1000','${uA}',2,'new',5,'${addr}',1,1),('a2','prize','2000','${uA}',3,'new',5,'${addr}',1,1),
 ('b1','prize','1000','${uB}',1.5,'new',NULL,NULL,1,1),('b2','prize','2000','${uB}',0.5,'spent',NULL,NULL,1,1),
 ('r1','refund','x','${uB}',9,'new',NULL,NULL,1,1)`);
t = await get("/api/transparency");
ok(t.won === 7 && t.sent === 0 && t.requested === 5 && t.waiting === 1.5 && t.usedInGame === 0.5, "totals are exact and refunds are not counted", t);
ok(Math.abs(t.won - (t.sent + t.requested + t.waiting + t.usedInGame)) < 1e-9, "won = sent + requested + waiting + used in game");
// tx id rules
ok((await post("/api/admin/pi-winners/paid-user", { username: "alice" }, adm)).error === "txRequired", "marking sent needs a transaction id");
ok((await post("/api/admin/pi-winners/paid-user", { username: "alice", txid: "tx9" }, adm)).error === "badTx", "a made-up id is refused");
const tx = "c".repeat(64);
let r = await post("/api/admin/pi-winners/paid-user", { username: "alice", txid: tx.toUpperCase() }, adm);
ok(r.ok && r.rows === 2 && r.pi === 5, "a valid id marks all her requested rows sent", r);
await fetch(B + "/__test/env", { method: "POST", body: JSON.stringify({ key: "BOARD_TTL_MS", value: "0" }) });
t = await get("/api/transparency");
ok(t.sent === 5 && t.requested === 0 && t.players === 1, "sent total goes up", t);
ok(t.recent.length === 1 && t.recent[0].username === "alice" && t.recent[0].pi === 5, "the send is listed", t.recent);
ok(t.recent[0].explorer === "https://blockexplorer.minepi.com/mainnet/transactions/" + tx, "explorer link is built from the tx id");
ok(t.recent[0].address && t.recent[0].address !== addr && !JSON.stringify(t).includes(addr) && t.recent[0].address.startsWith(addr.slice(0, 4)) && t.recent[0].address.endsWith(addr.slice(-6)), "only a short address is public", t.recent[0].address);
// escape without proof
await exec(`INSERT INTO payouts (id, kind, ref, uid, amount, status, req_at, req_wallet, created_at, updated_at) VALUES ('b3','prize','3000','${uB}',1,'new',5,'${addr}',1,1)`);
r = await post("/api/admin/pi-winners/paid-user", { username: "bob", noProof: true }, adm);
t = await get("/api/transparency");
ok(r.ok && t.recent.some((x) => x.username === "bob" && x.txid === null && x.explorer === null), "sent without a tx id is listed but has no proof link", t.recent);
ok((await fetch(B + "/api/transparency")).status === 200, "public: no login needed");
console.log(`== ${pass} passed, ${fail} failed`);
