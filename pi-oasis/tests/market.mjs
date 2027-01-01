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
ok(q.asks[0].price > q.bids[0].price && q.asks[2].price <= 1440 && q.bids[2].price >= 960, "bot quotes stay inside the daily band");
ok(fairValue("wheat", 1e12) >= 300 && fairValue("wheat", 1e12) <= 640, "fair value stays near the base value");

// ---- engine ----
const s0 = await st(HC);
ok(s0.goods.length === 7 && s0.me.osc === 100000 && s0.me.inv.dates === 20 && s0.me.portfolio > 100000, "new player: 1,000 OSC and a starter basket");
const guest = await get("/api/market/state");
ok(guest.goods.length === 7 && guest.me === null, "guests can read the market");
ok((await ord(HA, { good: "dates", side: "b", qty: 1, price: 1200 })).error === "mk.young", "a brand-new account cannot trade yet");

const MID = s0.goods.find((g) => g.id === "dates").mid; // inside the bot spread, so player orders meet each other first
// carol sells 5 dates at the mid price, dina buys 3 at 13.00 (limit crosses the resting ask)
let r = await ord(HC, { good: "dates", side: "s", qty: 5, price: MID });
ok(r.ok && r.rest === 5 && r.filled === 0, "a sell limit order rests in the book");
let c = await st(HC);
ok(c.book.asks[0].price === MID && c.book.asks[0].qty === 5 && c.me.inv.dates === 15 && c.me.orders.length === 1, "book shows it; goods are reserved");
r = await ord(HD, { good: "dates", side: "b", qty: 3, price: MID });
ok(r.ok && r.filled === 3 && r.avg === MID && r.rest === 0, "buyer fills 3 against carol");
const d = await st(HD), c2 = await st(HC);
ok(d.me.osc === 100000 - 3 * MID && d.me.inv.dates === 23, "buyer paid 3 x price and got 3 dates");
ok(c2.me.osc === 100000 + 3 * MID - Math.floor(3 * MID / 100) && c2.me.orders[0].filled === 3, "seller got proceeds minus the 1% fee burned");
ok(Number((await sql("SELECT v FROM osc_cfg WHERE k='burned'"))[0].v) === Math.floor(3 * MID / 100), "the fee is burned and counted");
ok(d.tape[0].price === MID && d.candles.some((x) => x.v === 3 && !x.sim), "trade tape and a real candle");

// cancel refunds the rest
r = await post("/api/market/cancel", { id: c2.me.orders[0].id }, HC);
const c3 = await st(HC);
ok(r.ok && c3.me.inv.dates === 17 && c3.me.orders.length === 0, "cancel returns the 2 unsold dates");
ok((await post("/api/market/cancel", { id: c2.me.orders[0].id }, HC)).error === "mk.noOrder", "cancelling twice is refused");

// buy limit escrow and cancel
const before = (await st(HD)).me.osc;
r = await ord(HD, { good: "wheat", side: "b", qty: 10, price: 380 });
let d2 = await st(HD, "wheat");
ok(r.rest === 10 && d2.me.osc === before - 3800, "buy limit reserves OSC");
await post("/api/market/cancel", { id: d2.me.orders[0].id }, HD);
ok((await st(HD)).me.osc === before, "cancel refunds the reserve");

// market order against the bot, price improvement refund
const b0 = (await st(HD)).me;
r = await post("/api/market/order", { key: key(), good: "olives", side: "b", type: "market", qty: 5 }, HD);
const b1 = await st(HD, "olives");
ok(r.ok && r.filled === 5 && b1.me.inv.olives === 5 && b1.me.osc === b0.osc - r.avg * 5, "market buy fills against the Oasis Bot and refunds the unused reserve");
r = await post("/api/market/order", { key: key(), good: "olives", side: "s", type: "market", qty: 5 }, HD);
ok(r.ok && r.filled === 5 && r.fee > 0, "market sell to the bot pays 1% fee");

// guards
ok((await ord(HD, { good: "dates", side: "b", qty: 1, price: 2000 })).error === "mk.band", "price outside +-20% of the day's opening is refused");
ok((await ord(HD, { good: "dates", side: "s", qty: 9999, price: 1200 })).error === "badAction", "quantity over the cap is refused");
ok((await ord(HD, { good: "saddle", side: "s", qty: 1, price: 14000 })).error === "mk.goods", "cannot sell what you do not own");
ok((await ord(HD, { good: "saddle", side: "b", qty: 500, price: 14000 })).error === "mk.funds", "cannot buy without enough OSC");
const k1 = "same-key-1"; const a1 = await post("/api/market/order", { key: k1, good: "wheat", side: "b", type: "limit", qty: 1, price: 390 }, HD), a2 = await post("/api/market/order", { key: k1, good: "wheat", side: "b", type: "limit", qty: 1, price: 390 }, HD);
ok(a1.ok && a2.dup && a2.id === (await sql("SELECT id FROM osc_orders WHERE key='same-key-1'"))[0].id, "same idempotency key never creates a second order");
ok((await sql("SELECT COUNT(*) AS n FROM osc_orders WHERE key='same-key-1'"))[0].n === 1, "only one row for it");
await post("/api/market/cancel", { id: a1.id }, HD);

// faucets
r = await post("/api/market/daily", {}, HC); ok(r.ok && r.osc === 2500, "daily 25 OSC");
ok((await post("/api/market/daily", {}, HC)).error === "mk.daily", "once a day");
ok((await post("/api/market/lesson", { n: 1 }, HC)).ok && (await post("/api/market/lesson", { n: 1 }, HC)).error === "mk.lesson", "each lesson pays once");

// kill switch
ok((await post("/api/market/admin", { halt: true }, HC)).error === "forbidden", "normal players cannot use the kill switch");
const ADM = { "x-admin-token": "adm" };
const hr = await post("/api/market/admin", { halt: true }, ADM);
ok(hr.ok && hr.halted, "owner halts the market");
ok((await ord(HD, { good: "dates", side: "b", qty: 1, price: 1200 })).error === "mk.halted" && (await st(HD)).halted, "orders refused while halted; still readable");
await post("/api/market/admin", { halt: false }, ADM);
ok((await ord(HD, { good: "dates", side: "b", qty: 1, price: 1200 })).ok, "resumes");

// conservation: OSC in wallets + open buy escrow = start grants + bot flows - burned (no OSC appears from nowhere between players)
const tot = (await sql("SELECT (SELECT COALESCE(SUM(osc),0) FROM osc_players) + (SELECT COALESCE(SUM(escrow),0) FROM osc_orders WHERE status='open') AS t"))[0].t;
const bot = (await sql("SELECT COALESCE(SUM(CASE WHEN seller='bot' THEN price*qty ELSE 0 END - CASE WHEN buyer='bot' THEN price*qty ELSE 0 END),0) AS b FROM osc_trades"))[0].b;
const burned = Number((await sql("SELECT v FROM osc_cfg WHERE k='burned'"))[0].v);
const players = (await sql("SELECT COUNT(*) AS n FROM osc_players"))[0].n, faucets = 2500 + 1000;
ok(tot === players * CFG.START + faucets - bot - burned, "OSC is conserved: start grants + faucets - what the bot took in - burned");
console.log(`\n== ${pass} passed, ${fail} failed ==`); process.exit(fail ? 1 : 0);
