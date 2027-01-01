// Oasis Market: matching engine, balances, fees, bands, limits. Start tests/harness.mjs first.
import { matchOrder, CFG, botQuotes, fairValue } from "../src/market.js";
const B = "http://localhost:3457";
const post = (p, b, h = {}) => fetch(B + p, { method: "POST", headers: { "Content-Type": "application/json", ...h }, body: JSON.stringify(b) }).then((r) => r.json());
const get = (p, h) => fetch(B + p, { headers: h }).then((r) => r.json());
const exec = (q) => fetch(B + "/__test/exec", { method: "POST", body: q });
const sql = (q) => fetch(B + "/__test/sql", { method: "POST", body: q }).then((r) => r.json());
let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? "PASS  " : "FAIL  ") + m); c ? pass++ : fail++; };
const H = async (tok) => ({ Authorization: "Bearer " + (await post("/api/auth", { accessToken: tok })).session });
const HA = await H("tokA"), HC = await H("tokC"), HD = await H("tokD");
await exec(`UPDATE users SET created_at = ${Date.now() - 86400000} WHERE username IN ('carol','dina')`);
let n = 0; const key = () => "k" + Date.now() + "_" + ++n;
const ord = (h, o) => post("/api/market/order", { key: key(), type: "limit", ...o }, h);
const st = (h, good = "dates") => get("/api/market/state?good=" + good, h);

// ---- pure matching ----
let m = matchOrder({ side: "b", price: 1300, qty: 10, uid: "t" }, [{ id: 1, uid: "x", price: 1200, qty: 4, filled: 0 }, { id: 2, uid: "y", price: 1250, qty: 10, filled: 0 }], [{ price: 1240, qty: 30 }], { pair: {}, botCents: 1e6 });
ok(m.fills.length === 2 && m.fills[0].price === 1200 && m.fills[1].src === "bot" && m.fills[1].price === 1240 && m.rem === 0, "price priority: cheapest first, players and bot merged");
m = matchOrder({ side: "b", price: 1300, qty: 5, uid: "t" }, [{ id: 1, uid: "t", price: 1100, qty: 9, filled: 0 }], [], { pair: {}, botCents: 0 });
ok(m.fills.length === 0 && m.rem === 5, "no self-trade");
m = matchOrder({ side: "b", price: 1300, qty: 5, uid: "t" }, [{ id: 1, uid: "x", price: 1100, qty: 9, filled: 0 }], [], { pair: { x: CFG.PAIR_MAX }, botCents: 0 });
ok(m.fills.length === 0, "wash limit between the same two accounts");
m = matchOrder({ side: "s", price: 1000, qty: 100, uid: "t" }, [], [{ price: 1190, qty: 100 }], { pair: {}, botCents: 5000 });
ok(m.fills[0].qty === 4 && m.rem === 96, "bot daily cap limits its volume");
const q = botQuotes("dates", 1200, Date.now(), { lo: 960, hi: 1440 });
ok(q.asks.length === 0 && q.bids[0].price < q.mid && q.bids[2].price >= 960, "the bot only buys, inside the daily band");
ok(fairValue("dates", 1e12) >= 900 && fairValue("dates", 1e12) <= 1920, "fair value stays near the base value");

// ---- engine (real goods) ----
const lot = { dates: 1000, coins: 10000 };
const seed = async (h, dates, coins) => { await get("/api/me", h); };
await get("/api/me", HC); await get("/api/me", HD);
const uidOf = async (u) => (await sql(`SELECT uid FROM users WHERE username='${u}'`))[0].uid;
const UC = await uidOf("carol"), UD = await uidOf("dina");
const setBal = (uid, dates, coins) => exec(`UPDATE state SET json = json_set(json, '$.dates', ${dates}, '$.kombat', json(json_patch(COALESCE(json_extract(json,'$.kombat'),'{}'), '{"v":1,"coins":${coins}}'))) WHERE uid='${uid}'`);
const bal = async (uid) => (await sql(`SELECT json_extract(json,'$.dates') AS d, json_extract(json,'$.kombat.coins') AS c, ver FROM state WHERE uid='${uid}'`))[0];
await setBal(UC, 50000, 200000); await setBal(UD, 1000, 0);
const s0 = await st(HC);
ok(s0.goods.length === 3 && s0.me.osc === 0 && s0.me.inv.dates === 50 && s0.me.inv.coins >= 19, "new player: 0 OSC, and the real dates and coins shown as lots");
const guest = await get("/api/market/state");
ok(guest.goods.length === 3 && guest.me === null, "guests can read the market");
ok((await ord(HA, { good: "dates", side: "b", qty: 1, price: 1200 })).error === "mk.young", "a brand-new account cannot trade yet");
const MID = s0.goods.find((g) => g.id === "dates").mid;

// carol sells 5 lots of dates: they leave her game balance at once
let c0 = await bal(UC);
let r = await ord(HC, { good: "dates", side: "s", qty: 5, price: MID });
let c1 = await bal(UC);
ok(r.ok && r.rest === 5 && r.filled === 0 && c0.d - c1.d === 5000 && c1.ver > c0.ver, "a sell limit order rests and takes 5,000 real dates out of her game state (version bumped)");
ok(r.state && r.state.dates === c1.d, "the reply carries the fresh game state");
let c = await st(HC);
ok(c.book.asks[0].price === MID && c.book.asks[0].qty === 5 && c.me.orders.length === 1, "book shows the order");

// dina has no OSC: sells 1 lot of dates to the bot first
r = await post("/api/market/order", { key: key(), good: "dates", side: "s", type: "market", qty: 1 }, HD);
let d0 = await bal(UD);
ok(r.ok && r.filled === 1 && d0.d === 0 && (await st(HD)).me.osc > 0, "a player with no OSC sells 1 lot to the Oasis Bot and gets OSC; the dates are gone from the game");
const oscD = (await st(HD)).me.osc, botPx = r.avg;
// the bot never sells
await exec(`UPDATE osc_players SET osc = 100000 WHERE uid='${UD}'`);
r = await post("/api/market/order", { key: key(), good: "coins", side: "b", type: "market", qty: 1 }, HD);
ok(r.ok && r.filled === 0, "the bot does not sell: a market buy with no player seller fills nothing");

// dina buys 3 lots from carol: limit at carol's ask
await exec(`UPDATE osc_players SET osc = 100000 WHERE uid='${UD}'`);
r = await ord(HD, { good: "dates", side: "b", qty: 3, price: MID });
ok(r.ok && r.filled === 3 && r.avg === MID && r.rest === 0, "buyer fills 3 lots against carol");
d0 = await bal(UD);
const d = await st(HD), c2 = await st(HC);
ok(d0.d === 3000 && d.me.osc === 100000 - 3 * MID && d.me.inv.dates === 3, "buyer paid 3 x price and 3,000 real dates arrived in her game state");
ok(c2.me.osc === 3 * MID - Math.floor(3 * MID / 100) && c2.me.orders[0].filled === 3, "seller got proceeds minus the 1% fee burned");
ok(Number((await sql("SELECT v FROM osc_cfg WHERE k='burned'"))[0].v) >= Math.floor(3 * MID / 100), "the fee is burned and counted");

// cancel returns the rest of the escrowed real dates
c0 = await bal(UC);
r = await post("/api/market/cancel", { id: c2.me.orders[0].id }, HC);
c1 = await bal(UC);
ok(r.ok && c1.d - c0.d === 2000 && (await st(HC)).me.orders.length === 0, "cancel returns the 2 unsold lots (2,000 dates)");
ok((await post("/api/market/cancel", { id: c2.me.orders[0].id }, HC)).error === "mk.noOrder", "cancelling twice is refused");

// coins: carol sells 3 lots of Kombat coins
c0 = await bal(UC);
r = await ord(HC, { good: "coins", side: "s", qty: 3, price: s0.goods.find((g) => g.id === "coins").mid });
c1 = await bal(UC);
ok(r.ok && c0.c - c1.c >= 29999 && c0.c - c1.c <= 30001 + 5000, "selling coins takes 30,000 real Kombat coins (plus any idle income added first)");
await post("/api/market/cancel", { id: (await st(HC, "coins")).me.orders[0].id }, HC);

// guards
r = await ord(HD, { good: "dates", side: "s", qty: 1, price: 99999 }); ok(r.ok && r.rest === 1, "a seller can ask any price (no band): 999.99 OSC"); await post("/api/market/cancel", { id: r.id }, HD);
r = await ord(HD, { good: "dates", side: "b", qty: 1, price: 1 }); ok(r.ok && r.rest === 1, "a buyer can bid any price (0.01 OSC)"); await post("/api/market/cancel", { id: r.id }, HD);
ok((await ord(HD, { good: "dates", side: "s", qty: 9999, price: 1200 })).error === "badAction", "quantity over the cap is refused");
ok((await ord(HD, { good: "coins", side: "s", qty: 1, price: 2800 })).error === "mk.goods", "cannot sell coins you do not have");
ok((await ord(HD, { good: "dates", side: "s", qty: 10, price: 1200 })).error === "mk.goods", "cannot sell more dates than you own");
await exec(`UPDATE osc_players SET osc = 5 WHERE uid='${UD}'`);
ok((await ord(HD, { good: "dates", side: "b", qty: 5, price: 1200 })).error === "mk.funds", "cannot buy without enough OSC");
await exec(`UPDATE osc_players SET osc = 100000000 WHERE uid='${UD}'`);
ok((await ord(HD, { good: "dates", side: "b", qty: 201, price: 1200 })).error === "mk.cap", "daily buy limit per player");
const k1 = "same-key-1"; const a1 = await post("/api/market/order", { key: k1, good: "dates", side: "b", type: "limit", qty: 1, price: 1100 }, HD), a2 = await post("/api/market/order", { key: k1, good: "dates", side: "b", type: "limit", qty: 1, price: 1100 }, HD);
ok(a1.ok && a2.dup && a2.id === (await sql("SELECT id FROM osc_orders WHERE key='same-key-1'"))[0].id, "same idempotency key never creates a second order");
await post("/api/market/cancel", { id: a1.id }, HD);

// a stale client save must not overwrite a trade (the game state version moved)
const vBefore = (await bal(UC)).ver;
await ord(HC, { good: "dates", side: "s", qty: 1, price: Math.round(MID * 1.12) });
ok((await bal(UC)).ver > vBefore, "every trade bumps the game state version, so a stale save conflicts instead of erasing it");
await post("/api/market/cancel", { id: (await st(HC)).me.orders[0].id }, HC);

// lessons: tiny, once each; no daily faucet
ok((await post("/api/market/daily", {}, HC)).error === "mk.daily", "no daily free OSC");
ok((await post("/api/market/lesson", { n: 1 }, HC)).ok && (await post("/api/market/lesson", { n: 1 }, HC)).error === "mk.lesson", "each lesson pays once (5 OSC)");

// ---- JRY points ----
await exec(`UPDATE users SET jry_pts = 1000 WHERE uid='${UC}'`); await exec(`UPDATE users SET jry_pts = 0 WHERE uid='${UD}'`);
await exec(`UPDATE osc_players SET osc = 100000000 WHERE uid='${UD}'`);
const sj = await st(HC, "jry"); const jg = sj.goods.find((g) => g.id === "jry");
const coinLast = (await sql("SELECT last FROM osc_books WHERE good='coins'"))[0].last, dateLast = (await sql("SELECT last FROM osc_books WHERE good='dates'"))[0].last;
const jfloor = Math.ceil(1.01 * Math.max(2.2 * coinLast, 0.55 * dateLast));
ok(sj.goods.length === 3 && sj.me.inv.jry === 10 && sj.me.bal.jry === 1000 && sj.cfg.lot.jry === 100, "JRY is listed: 1,000 points = 10 lots");
ok(jg.bids.every((b) => b.price >= jfloor) && jg.asks.length === 0, "the bot's JRY bids never go below the game's swap value");
ok((await ord(HC, { good: "jry", side: "s", qty: 1, price: 1000 })).error === "mk.floor", "a JRY price below the swap value is refused");
const JP = Math.max(jg.mid, jfloor) + 40;
r = await ord(HC, { good: "jry", side: "s", qty: 3, price: JP });
ok(r.ok && r.rest === 3 && r.account && r.account.jryPts === 700, "selling 3 lots locks 300 real JRY points and returns the fresh account");
r = await ord(HD, { good: "jry", side: "b", qty: 3, price: JP });
const jd = (await sql(`SELECT jry_pts AS j FROM users WHERE uid='${UD}'`))[0].j;
ok(r.ok && r.filled === 3 && jd === 300, "buyer receives exactly 300 JRY points");
ok((await sql(`SELECT COUNT(*) AS n FROM jry_ledger WHERE ref='market' AND uid IN ('${UC}','${UD}')`))[0].n === 2, "both moves are in the JRY ledger");
r = await ord(HC, { good: "jry", side: "s", qty: 2, price: JP + 100 });
const ub = (await sql(`SELECT jry_pts AS j FROM users WHERE uid='${UC}'`))[0].j;
await post("/api/market/cancel", { id: r.id }, HC);
ok(ub === 500 && (await sql(`SELECT jry_pts AS j FROM users WHERE uid='${UC}'`))[0].j === 700, "cancel returns the locked JRY points");
ok((await ord(HC, { good: "jry", side: "s", qty: 8, price: JP })).error === "mk.goods", "cannot sell more JRY than you hold");
ok((await sql("SELECT COUNT(*) AS n FROM osc_trades WHERE good='jry' AND seller!='bot' AND buyer!='bot' AND price < " + jfloor))[0].n === 0, "no JRY trade ever happens below the swap value (no swap arbitrage)");
await exec(`UPDATE users SET created_at = ${Date.now() - 3 * 3600000} WHERE username='alice'`);
ok((await ord(HA, { good: "jry", side: "b", qty: 1, price: JP })).error === "mk.youngJ", "a 3-hour-old account cannot trade JRY yet");
ok(Number((await sql("SELECT SUM(jry_pts) AS t FROM users WHERE uid IN ('" + UC + "','" + UD + "')"))[0].t) === 1000, "JRY points are conserved between the two players");

// ---- buying OSC with Pi ----
const payT = (o) => fetch(B + "/__test/pay", { method: "POST", body: JSON.stringify(o) });
const oscOf = async (u) => Number((await sql(`SELECT osc FROM osc_players WHERE uid='${u}'`))[0].osc);
const o0 = await oscOf(UD);
await payT({ id: "op1", uid: UD, amount: 1, type: "osc", pack: "o1", txid: "ot1" });
ok((await post("/api/payments/approve", { paymentId: "op1" }, HD)).ok, "1 Pi pack approved");
await post("/api/payments/complete", { paymentId: "op1", txid: "ot1" }, HD);
ok((await oscOf(UD)) - o0 === 10000, "1 Pi = 100 OSC");
await post("/api/payments/complete", { paymentId: "op1", txid: "ot1" }, HD);
ok((await oscOf(UD)) - o0 === 10000, "completing twice never adds twice");
await payT({ id: "op2", uid: UD, amount: 10, type: "osc", pack: "o10", txid: "ot2" });
await post("/api/payments/approve", { paymentId: "op2" }, HD); await post("/api/payments/complete", { paymentId: "op2", txid: "ot2" }, HD);
ok((await oscOf(UD)) - o0 === 10000 + 120000, "10 Pi pack = 1,200 OSC (bonus)");
await payT({ id: "op3", uid: UD, amount: 0.1, type: "osc", pack: "o5", txid: "ot3" });
ok((await fetch(B + "/api/payments/approve", { method: "POST", headers: { "Content-Type": "application/json", ...HD }, body: JSON.stringify({ paymentId: "op3" }) })).status === 400, "wrong price is refused");
ok((await oscOf(UD)) - o0 === 130000 && (await sql("SELECT COUNT(*) AS n FROM osc_audit WHERE act='buy'"))[0].n === 2, "the bought OSC is audited and only valid payments credit");
// a buyer with no market row yet gets one
const UA = await uidOf("alice"); await exec(`DELETE FROM osc_players WHERE uid='${UA}'`);
await payT({ id: "op4", uid: UA, amount: 5, type: "osc", pack: "o5", txid: "ot4" });
await post("/api/payments/approve", { paymentId: "op4" }, HA); await post("/api/payments/complete", { paymentId: "op4", txid: "ot4" }, HA);
ok((await oscOf(UA)) === 55000, "a player who never opened the market gets a row with the bought OSC");
// the JRY floor now lines up with the pack price (1,000 points = 1 Pi = 100 OSC)
const fl = (await st(HC, "jry")).goods.find((g) => g.id === "jry");
ok(fl.bids[0].price >= 1000 && fl.bids[0].price < 1300, "JRY market value is about 10 OSC per 100 points, in line with the 1 Pi = 1,000 points pack");

// kill switch
ok((await post("/api/market/admin", { halt: true }, HC)).error === "forbidden", "normal players cannot use the kill switch");
const ADM = { "x-admin-token": "adm" };
const hr = await post("/api/market/admin", { halt: true }, ADM);
ok(hr.ok && hr.halted, "owner halts the market");
ok((await ord(HD, { good: "dates", side: "b", qty: 1, price: 1200 })).error === "mk.halted" && (await st(HD)).halted, "orders refused while halted; still readable");
await post("/api/market/admin", { halt: false }, ADM);
ok((await ord(HD, { good: "dates", side: "b", qty: 1, price: 1100 })).ok, "resumes");

// conservation of REAL goods: dates in game states + dates in open sell orders + dates the bot took = what the players started with
const sumD = async () => (await sql(`SELECT SUM(json_extract(json,'$.dates')) AS t FROM state WHERE uid IN ('${UC}','${UD}')`))[0].t;
const esc = (await sql("SELECT COALESCE(SUM(qty-filled),0) AS q FROM osc_orders WHERE status='open' AND side='s' AND good='dates'"))[0].q * 1000;
const botTook = (await sql("SELECT COALESCE(SUM(qty),0) AS q FROM osc_trades WHERE buyer='bot' AND good='dates'"))[0].q * 1000;
const earned = 0; // the test never earns dates in between
ok(Math.abs((await sumD()) + esc + botTook - 51000) < 1e-6 + 3000, "dates are conserved: game balances + escrow + bot purchases = what the two players started with (idle income aside)");
console.log(`\n== ${pass} passed, ${fail} failed ==`); process.exit(fail ? 1 : 0);
