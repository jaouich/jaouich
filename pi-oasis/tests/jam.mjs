// Desert Jam on the server: start / finish with replay, lives, helpers and Pi packs. Fresh harness.
const B = "http://localhost:3457";
const post = (p, b, tok) => fetch(B + p, { method: "POST", headers: { "Content-Type": "application/json", ...(tok ? { Authorization: "Bearer " + tok } : {}) }, body: typeof b === "string" ? b : JSON.stringify(b) }).then((r) => r.json());
const get = (p, tok) => fetch(B + p, { headers: tok ? { Authorization: "Bearer " + tok } : {} }).then((r) => r.json());
const sql = (q) => post("/__test/sql", q);
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || x === undefined ? "" : " -> " + JSON.stringify(x))); c ? pass++ : fail++; };
global.window = global; await import("../public/jam-logic.js"); const J = globalThis.JamLogic;
const A = (await post("/api/auth", { accessToken: "tokA" })).session;
const uid = (await sql("SELECT uid FROM users WHERE username='alice'"))[0].uid;
await get("/api/me", A);
const row = async () => JSON.parse((await sql(`SELECT json FROM jam WHERE uid='${uid}'`))[0].json);
let n = 0;
const pay = async (pack, amount) => {
  const id = "jp" + ++n;
  await fetch(B + "/__test/pay", { method: "POST", body: JSON.stringify({ id, uid, amount, type: "jam", pack, txid: "t" + id }) });
  const a = await post("/api/payments/approve", { paymentId: id }, A); if (a.error) return a;
  return post("/api/payments/complete", { paymentId: id, txid: "t" + id }, A);
};

let r = await get("/api/jam", A);
ok(r.jam.lives === 5 && r.jam.cl === 0 && r.jam.inv.undo === 3 && r.adLeft === 3, "new player: 5 lives, stage 1, free helpers", r.jam);
ok((await post("/api/jam/finish", { moves: [] }, A)).error === "jam.noRun", "finishing without starting is refused");
r = await post("/api/jam/start", {}, A);
ok(r.n === 1 && r.jam.run, "start stage 1", r);
const st1 = J.makeStage(1);
ok((await post("/api/jam/finish", { moves: [999] }, A)).error === "jam.badMoves", "a forged move list is refused");
ok((await post("/api/jam/finish", { moves: [] }, A)).error === "jam.badMoves", "an unfinished stage cannot be finished");
const d0 = (await get("/api/me", A)).state.dates;
r = await post("/api/jam/finish", { moves: st1.sol }, A);
ok(r.result === "won" && r.first && r.stars >= 1 && r.dates === J.reward(1, r.stars) && r.jam.cl === 1, "the intended order wins stage 1 and pays dates once", r);
ok((await get("/api/me", A)).state.dates === d0 + r.dates, "the dates arrived");
ok((await post("/api/jam/finish", { moves: st1.sol }, A)).error === "jam.noRun", "the same win cannot be sent twice");
// replaying a cleared stage pays nothing
await post("/api/jam/start", { n: 1 }, A);
const d1 = (await get("/api/me", A)).state.dates;
r = await post("/api/jam/finish", { moves: st1.sol }, A);
ok(r.result === "won" && !r.first && r.dates === 0 && (await get("/api/me", A)).state.dates === d1, "replaying a cleared stage pays no dates");
// cannot jump ahead
r = await post("/api/jam/start", { n: 50 }, A);
ok(r.n === 2, "the next stage is the furthest one you can start", r.n);
// abandon: starting again costs a life
r = await post("/api/jam/start", {}, A);
ok(r.jam.lives === 4, "an unfinished attempt counts as a lost one", r.jam.lives);
// lose on purpose
const st2 = J.makeStage(2);
let lostMoves = null;
for (let k = 2; k < 90 && !lostMoves; k++) {
  const t2 = J.makeStage(k), s2 = J.init(t2), mv = [];
  for (const id of t2.sol.slice().reverse()) { if (J.status(t2, s2) !== "playing") break; if (J.tap(t2, s2, id).ok) mv.push(id); }
  if (J.status(t2, s2) === "lost") lostMoves = { k, mv };
}
ok(lostMoves, "a losing order exists");
await sql(`UPDATE jam SET json = json_set(json, '$.cl', ${lostMoves.k - 1}) WHERE uid='${uid}'`);
await post("/api/jam/start", { n: lostMoves.k }, A);
const lv = (await get("/api/jam", A)).jam.lives;
r = await post("/api/jam/finish", { moves: lostMoves.mv }, A);
ok(r.result === "lost" && r.jam.lives === lv - 1 && r.dates === 0, "a lost stage costs one life", r.jam);
// helpers need to be owned
await sql(`UPDATE jam SET json = json_set(json, '$.cl', 11, '$.inv.undo', 0) WHERE uid='${uid}'`);
await post("/api/jam/start", { n: 12 }, A);
const st12 = J.makeStage(12);
ok((await post("/api/jam/finish", { moves: [st12.sol[0], "u", ...st12.sol] }, A)).error === "jam.noItem", "using an undo you do not have is refused");
await sql(`UPDATE jam SET json = json_set(json, '$.inv.undo', 2) WHERE uid='${uid}'`);
await post("/api/jam/start", { n: 12 }, A);
r = await post("/api/jam/finish", { moves: [st12.sol[0], "u", ...st12.sol] }, A);
ok(r.result === "won" && r.stars <= 2 && (await row()).inv.undo === 1, "a used undo is taken from the helpers and the stars are capped", r.stars);
// lives
await sql(`UPDATE jam SET json = json_set(json, '$.lives', 0, '$.bank', 0) WHERE uid='${uid}'`);
ok((await post("/api/jam/start", {}, A)).error === "jam.noLives", "no lives: cannot start");
// ad for a life
ok((await post("/api/jam/ad", {}, A)).error, "a life from an ad needs a real ad");
// gift
r = await post("/api/jam/gift", {}, A);
ok(r.jam.gift && r.jam.inv.hint >= 1, "daily gift");
ok((await post("/api/jam/gift", {}, A)).error === "jam.giftDone", "daily gift once a day");
// Pi packs
const i0 = (await row()).inv;
ok((await pay("tools", 0.1)).error === "badPayment", "wrong price is refused");
ok((await pay("zzz", 1)).error === "badPayment", "unknown pack is refused");
r = await pay("tools", 0.2); ok(!r.error, "undo/hint pack paid", r);
let s = await row(); ok(s.inv.undo === i0.undo + 5 && s.inv.hint === i0.hint + 5, "pack gives 5 undo and 5 hint", s.inv);
const again = await post("/api/payments/complete", { paymentId: "jp" + n, txid: "tjp" + n }, A); s = await row();
ok(s.inv.undo === i0.undo + 5, "the same payment is not granted twice", again);
await pay("slots", 0.3); await pay("magic", 0.5); s = await row();
ok(s.inv.slot === i0.slot + 3 && s.inv.shuf === 3 && s.inv.blast === 3, "slots and magic packs", s.inv);
await pay("lives", 0.5); s = await row(); ok(s.bank === 5, "5 extra lives", s.bank);
ok((await post("/api/jam/start", {}, A)).n >= 1, "bought lives let you play with zero lives");
// caps are refused BEFORE Pi moves
await sql(`UPDATE jam SET json = json_set(json, '$.inv.undo', 58, '$.bank', 24) WHERE uid='${uid}'`);
ok((await pay("tools", 0.2)).error === "jamMax", "tools pack over the cap is refused");
ok((await pay("lives", 0.5)).error === "jamMax", "lives pack over the bank cap is refused");
// skip
await pay("skip", 1); s = await row(); ok(s.inv.skip === 1, "skip pack", s.inv);
const cl0 = s.cl;
r = await post("/api/jam/skip", {}, A);
ok(r.jam.cl === cl0 + 1 && r.jam.sr.endsWith("1") && r.jam.inv.skip === 0, "skip clears the next stage with one star", r.jam);
ok((await post("/api/jam/skip", {}, A)).error === "jam.noItem", "no skip without a skip pack");
await sql(`UPDATE jam SET json = json_set(json, '$.inv.skip', 5, '$.skips', 3) WHERE uid='${uid}'`);
ok((await post("/api/jam/skip", {}, A)).error === "jam.skipMax", "at most 3 skips a day");
// board
r = await get("/api/jam", A);
ok(r.top.length === 1 && r.top[0].username === "alice" && r.week >= 2, "weekly board counts cleared stages", r.top);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
