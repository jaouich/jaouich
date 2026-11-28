// Crypto support claims (owner approves), crypto purchase of cards, and the 5 Pi Partner card. Fresh harness.
const B = "http://localhost:3457";
const post = (p, b, h = {}) => fetch(B + p, { method: "POST", headers: { "Content-Type": "application/json", ...h }, body: JSON.stringify(b) }).then((r) => r.json());
const get = (p, h = {}) => fetch(B + p, { headers: h }).then((r) => r.json());
const sql = (q) => fetch(B + "/__test/sql", { method: "POST", body: q }).then((r) => r.json());
const exec = (q) => fetch(B + "/__test/exec", { method: "POST", body: q });
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || x === undefined ? "" : " -> " + JSON.stringify(x))); c ? pass++ : fail++; };
global.window = global; await import("../public/logic.js");
const L = globalThis.OasisLogic, C = L.CRYPTO;
const A = (await post("/api/auth", { accessToken: "tokA" })).session, Bt = (await post("/api/auth", { accessToken: "tokB" })).session;
const au = (t) => ({ Authorization: "Bearer " + t }), adm = { "x-admin-token": "adm" };
const uA = (await sql("SELECT uid FROM users WHERE username='alice'"))[0].uid, uB = (await sql("SELECT uid FROM users WHERE username='bob'"))[0].uid;
await post("/api/me", {}, au(A)); await post("/api/me", {}, au(Bt));
const tx = (n) => "0x" + String(n).padStart(64, "a");
ok(C.EVM === "0xa8546C678c33B9d2277EB015072Ce0A31a90326f" && C.BTC.startsWith("bc1pp887c7z2pp9eqf7xywstd3u9au805tp9"), "the project's wallet addresses are the owner's");
ok(C.txOk("bsc", tx(1)) && !C.txOk("bsc", "0x12") && C.txOk("btc", "a".repeat(64)) && !C.txOk("btc", tx(1)), "transaction hash formats are checked per network");
const claim = (b, t = A) => post("/api/crypto/claim", b, au(t));
ok((await claim({ net: "bsc", txid: "nope", usd: 5 })).error === "cr.badTx", "a bad transaction hash is refused");
ok((await claim({ net: "doge", txid: tx(1), usd: 5 })).error === "badAction", "an unknown network is refused");
ok((await claim({ net: "bsc", txid: tx(1), usd: 0 })).error === "cr.badUsd", "an amount below the minimum is refused");
ok((await claim({ net: "bsc", txid: tx(1), usd: 3, kind: "bbox", tier: 5 })).error === "cr.tooLow", "paying less than the card's price is refused");
let r = await claim({ net: "bsc", txid: tx(1), usd: 10 });
ok(r.ok && r.mine[0].status === "pending", "a support claim is saved as pending", r);
ok((await claim({ net: "eth", txid: tx(1), usd: 10 }, Bt)).error === "cr.dupTx", "the same transaction can't be claimed twice (even by someone else)");
ok((await get("/api/crypto", au(A))).mine.length === 1 && (await get("/api/crypto", au(Bt))).mine.length === 0, "players see only their own claims");
ok((await fetch(B + "/api/admin/crypto")).status === 403, "the owner's list needs the admin token");
let list = await get("/api/admin/crypto", adm);
ok(list.claims.length === 1 && list.claims[0].username === "alice" && list.claims[0].explorer.startsWith("https://bscscan.com/tx/"), "the owner sees the claim with an explorer link", list.claims[0]);
const sup0 = Number((await sql(`SELECT COALESCE(sup_pi,0) AS s FROM users WHERE uid='${uA}'`))[0].s), jry0 = Number((await sql(`SELECT jry_pts AS j FROM users WHERE uid='${uA}'`))[0].j);
const dates = async (u) => Number((await sql(`SELECT json_extract(json,'$.dates') AS d FROM state WHERE uid='${u}'`))[0].d);
const d0 = await dates(uA);
r = await post("/api/admin/crypto/decide", { id: list.claims[0].id, approve: true }, adm);
ok(r.ok && r.status === "approved", "the owner approves", r);
const F = L.SUPPORT_FREE, n = Math.floor(10 / C.USD_PER_PI);
ok(Number((await sql(`SELECT sup_pi AS s FROM users WHERE uid='${uA}'`))[0].s) - sup0 === n && Number((await sql(`SELECT jry_pts AS j FROM users WHERE uid='${uA}'`))[0].j) - jry0 === n * F.JRY && (await dates(uA)) - d0 === n * F.DATES, "support rewards = the same as a Pi support of the same value", n);
ok((await post("/api/admin/crypto/decide", { id: list.claims[0].id, approve: true }, adm)).error === "badAction", "a claim can be decided only once (no double rewards)");
// reject
r = await claim({ net: "btc", txid: "b".repeat(64), usd: 20 }, Bt);
const id2 = r.mine[0].id;
ok((await post("/api/admin/crypto/decide", { id: id2, approve: false, note: "not found" }, adm)).status === "rejected", "the owner rejects a claim");
ok((await sql(`SELECT COUNT(*) AS n FROM users WHERE uid='${uB}' AND COALESCE(sup_pi,0) > 0`))[0].n === 0, "a rejected claim gives nothing");
// crypto purchase of a Black Box
r = await claim({ net: "eth", txid: tx(3), usd: 3, kind: "bbox", tier: 3 }, Bt);
ok(r.ok, "a Black Box claim at its price is saved", r);
r = await post("/api/admin/crypto/decide", { id: r.mine[0].id, approve: true }, adm);
ok(r.ok && (await sql(`SELECT COUNT(*) AS n FROM nft_items WHERE owner='${uB}' AND kind='box3'`))[0].n === 1, "approving a Black Box claim opens the box and gives the numbered card", r);
// partner
r = await claim({ net: "bsc", txid: tx(4), usd: 5, kind: "partner" }, Bt);
await post("/api/admin/crypto/decide", { id: r.mine[0].id, approve: true }, adm);
ok((await get("/api/me", au(Bt))).account.tierId === "partner", "approving a partner claim makes the player a Partner");
// 5 Pi partner payment
const pay = async (id, uid, amount, h) => {
  await fetch(B + "/__test/pay", { method: "POST", body: JSON.stringify({ id, uid, amount, type: "partner", txid: "t" + id }) });
  const a = await post("/api/payments/approve", { paymentId: id }, h); if (a.error) return a;
  return post("/api/payments/complete", { paymentId: id, txid: "t" + id }, h);
};
ok((await pay("pa0", uA, 2, au(A))).error === "badPayment", "the Partner card for the wrong price is refused");
ok(L.PARTNER_PI === 5 && !(await pay("pa1", uA, 5, au(A))).error, "the Partner card costs 5 Pi");
ok((await get("/api/me", au(A))).account.tierId === "partner", "after paying 5 Pi the player is a Partner");
ok((await pay("pa2", uA, 5, au(A))).error === "badPayment", "a Partner can't buy it again");
console.log(`== ${pass} passed, ${fail} failed`);
