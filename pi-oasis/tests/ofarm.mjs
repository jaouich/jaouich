// Pi Oasis - Farm. Build. Play.: account save, Pi shop (price check, owned/max, race), nothing sold twice. Fresh harness.
const B = "http://localhost:3457";
const post = (p, b, tok) => fetch(B + p, { method: "POST", headers: { "Content-Type": "application/json", ...(tok ? { Authorization: "Bearer " + tok } : {}) }, body: typeof b === "string" ? b : JSON.stringify(b || {}) }).then((r) => r.json());
const get = (p, tok) => fetch(B + p, { headers: tok ? { Authorization: "Bearer " + tok } : {} }).then((r) => r.json());
const sql = (q) => post("/__test/sql", q);
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || x === undefined ? "" : " -> " + JSON.stringify(x))); c ? pass++ : fail++; };
global.window = global; await import("../public/ofarm-logic.js"); const O = globalThis.OFarmLogic;
const A = (await post("/api/auth", { accessToken: "tokA" })).session;
const uid = (await sql("SELECT uid FROM users WHERE username='alice'"))[0].uid;
await get("/api/me", A);
let n = 0;
const pay = async (pack, amount) => {
  const id = "of" + ++n;
  await fetch(B + "/__test/pay", { method: "POST", body: JSON.stringify({ id, uid, amount, type: "ofarm", pack, txid: "t" + id }) });
  const a = await post("/api/payments/approve", { paymentId: id }, A); if (a.error) return a;
  return post("/api/payments/complete", { paymentId: id, txid: "t" + id }, A);
};

// logic
ok(O.levelOf(0) === 1 && O.levelOf(40) === 2 && O.levelOf(1199) === 9 && O.levelOf(1200) === 10 && O.levelOf(1e9) === 10, "levels 1..10 from XP");
ok(JSON.stringify(O.PACKS.map((p) => p.price)) === "[0.1,0.5,0.3,0.2,0.15]", "shop prices are 0.1 / 0.5 / 0.3 / 0.2 / 0.15 Pi");
ok(O.plotCount(O.freeBuys()) === 12 && O.plotCount({ ...O.freeBuys(), field: 1 }) === 15, "12 plots, 15 with the extra field");
ok(O.norm({ coins: -5, xp: "x", plots: [1, "a"] }).coins === 0 && O.norm(null).coins === 50, "bad saved data is cleaned");

// account save
let r = await get("/api/ofarm", A);
ok(r.st === null && O.packById("palm") && r.buys.palm === 0, "new player: nothing saved, nothing bought", r);
ok((await post("/api/ofarm/save", { st: {} })).error, "saving needs a session");
const st = O.fresh(); st.coins = 321; st.xp = 130; st.plots[0] = Date.now() - 5000; st.plots[13] = Date.now(); st.mp.ha = 4;
r = await post("/api/ofarm/save", { st }, A);
ok(r.ok === true, "progress is saved", r);
r = await get("/api/ofarm", A);
ok(r.st.coins === 321 && r.st.xp === 130 && r.st.mp.ha === 4 && r.st.plots[0] > 0, "progress comes back", r.st);
ok(r.st.plots[13] === 0, "plots of a field that was not bought are dropped");
ok((await post("/api/ofarm/save", { st: { coins: 1e15, xp: 1e15, plots: [9e15] } }, A)).ok === true && (await get("/api/ofarm", A)).st.coins <= O.COINS_MAX, "huge numbers are capped");

// shop
ok((await pay("palm", 1)).error === "badPayment" && (await pay("palm", 0.05)).error === "badPayment", "wrong price refused");
ok((await pay("nothing", 1)).error === "badPayment", "unknown item refused");
ok(!(await pay("palm", 0.1)).error, "Extra Palm for 0.1 Pi");
ok((await get("/api/ofarm", A)).buys.palm === 1, "one palm owned");
await pay("palm", 0.1); await pay("palm", 0.1);
ok((await get("/api/ofarm", A)).buys.palm === 3, "up to 3 palms");
ok((await pay("palm", 0.1)).error === "ofMax", "a 4th palm is refused before any Pi moves");
ok(!(await pay("fountain", 0.5)).error && (await pay("fountain", 0.5)).error === "ofOwned", "Golden Fountain once");
ok(!(await pay("field", 0.2)).error, "Extra Field bought");
const st2 = O.fresh(); st2.plots[13] = Date.now() - 1000;
await post("/api/ofarm/save", { st: st2 }, A);
ok((await get("/api/ofarm", A)).st.plots[13] > 0, "the extra plots are kept once the field is owned");
ok(!(await pay("camel", 0.3)).error && !(await pay("lantern", 0.15)).error, "Fast Camel and Night Lanterns");
const b = (await get("/api/ofarm", A)).buys;
ok(b.palm === 3 && b.fountain === 1 && b.camel === 1 && b.field === 1 && b.lantern === 1, "all purchases are on the account", b);
ok((await post("/api/ofarm/save", { st: { coins: 5 }, buys: { palm: 0, fountain: 0 } }, A)).ok && JSON.stringify((await get("/api/ofarm", A)).buys) === JSON.stringify(b), "saving progress never changes purchases");
console.log("\n== " + pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
