// Desert Race on the server: races, fuel, Nitro, training, stages, Pi packs. Fresh harness.
const B = "http://localhost:3457";
const post = (p, b, tok) => fetch(B + p, { method: "POST", headers: { "Content-Type": "application/json", ...(tok ? { Authorization: "Bearer " + tok } : {}) }, body: typeof b === "string" ? b : JSON.stringify(b) }).then((r) => r.json());
const get = (p, tok) => fetch(B + p, { headers: tok ? { Authorization: "Bearer " + tok } : {} }).then((r) => r.json());
const sql = (q) => post("/__test/sql", q);
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || x === undefined ? "" : " -> " + JSON.stringify(x))); c ? pass++ : fail++; };
global.window = global; await import("../public/rally-logic.js"); const R = globalThis.RallyLogic;
const A = (await post("/api/auth", { accessToken: "tokA" })).session;
const uid = (await sql("SELECT uid FROM users WHERE username='alice'"))[0].uid;
await get("/api/me", A);
const row = async () => JSON.parse((await sql(`SELECT json FROM rally WHERE uid='${uid}'`))[0].json);
const set = (path, v) => sql(`UPDATE rally SET json = json_set(json, '${path}', ${v}) WHERE uid='${uid}'`);
let n = 0;
const pay = async (pack, amount) => {
  const id = "rp" + ++n;
  await fetch(B + "/__test/pay", { method: "POST", body: JSON.stringify({ id, uid, amount, type: "rally", pack, txid: "t" + id }) });
  const a = await post("/api/payments/approve", { paymentId: id }, A); if (a.error) return a;
  return post("/api/payments/complete", { paymentId: id, txid: "t" + id }, A);
};

let r = await get("/api/rally", A);
ok(r.rally.fuel === 5 && r.rally.cl === 0 && r.rally.nitro === 1 && r.rally.veh.length === 1 && r.rally.veh[0].k === "jeep" && r.adLeft === 3, "new player: jeep, 5 fuel, 1 Nitro, stage 1", r.rally);

// a race (stage 1: rivals are weak, a maxed jeep always wins)
await get("/api/rally", A);
await sql(`INSERT OR IGNORE INTO rally (uid, json, cl, ver, updated_at) VALUES ('${uid}', '${JSON.stringify(R.fresh(Date.now()))}', 0, 0, ${Date.now()})`);
await set("$.veh[0].s", "json('[100,100,100]')");
const d0 = (await get("/api/me", A)).state.dates;
r = await post("/api/rally/race", { n: 1, tactic: "fast", nitro: 2 }, A);
ok(r.place === 1 && r.stars === 3 && r.first && r.rally.cl === 1 && r.rally.fuel === 4 && r.rally.nitro === 0, "a maxed jeep wins stage 1: 3 stars, stage cleared, fuel and Nitro used", { p: r.place, cl: r.rally?.cl, f: r.rally?.fuel, n: r.rally?.nitro, e: r.error });
ok(r.dates === R.reward(1, 1) + R.firstBonus(1) && (await get("/api/me", A)).state.dates === d0 + r.dates, "dates = place reward + first-clear bonus, and they arrived", r.dates);
ok(r.race.length === 6 && r.race.filter((x) => x.me).length === 1 && r.race.every((x) => x.t.length === 5), "the answer has 6 racers with 5 checkpoint times", r.race?.length);
ok(r.race.find((x) => x.me).nitro === 2, "the Nitro checkpoint is in the result");
// replaying pays only the place reward
const d1 = (await get("/api/me", A)).state.dates;
r = await post("/api/rally/race", { n: 1, tactic: "steady", nitro: -1 }, A);
ok(r.place === 1 && !r.first && r.dates === R.reward(1, 1) && (await get("/api/me", A)).state.dates === d1 + r.dates, "replaying a cleared stage pays the place reward, no bonus", r.dates);
// no Nitro left
r = await post("/api/rally/race", { n: 1, nitro: 1 }, A);
ok(r.error === "rally.noNitro", "Nitro needs an item", r.error);
const f1 = (await row()).fuel;
ok(f1 === 3, "no fuel used by the refused race", f1);
// cannot jump ahead: stage 50 becomes stage cl+1 = 2
r = await post("/api/rally/race", { n: 50, tactic: "late" }, A);
ok(r.n === 2, "a stage far ahead is turned into the next one", r.n);
// losing: far stage, weak jeep
await set("$.cl", "80"); await set("$.sr", "'" + "1".repeat(80) + "'"); await set("$.veh[0].s", "json('[10,10,10]')"); await set("$.fuel", "5");
r = await post("/api/rally/race", { n: 81 }, A);
ok(r.place >= 4 && r.stars === 0 && !r.first && r.rally.cl === 80 && r.rally.fuel === 4 && r.dates === R.reward(81, r.place), "a weak jeep loses a hard stage: no clear, still a small reward, fuel used", { p: r.place, cl: r.rally?.cl, d: r.dates });
// fuel
await set("$.fuel", "0"); await set("$.bank", "0"); await set("$.at", String(Date.now()));
r = await post("/api/rally/race", { n: 1 }, A);
ok(r.error === "rally.noFuel", "no fuel, no race", r.error);
await set("$.bank", "2");
r = await post("/api/rally/race", { n: 1 }, A);
ok(!r.error && r.rally.bank === 1, "bought fuel is used when the tank is empty", r.rally);
// weekly board counts the cleared stages
await set("$.cl", "0"); await set("$.sr", "''"); await set("$.veh[0].s", "json('[100,100,100]')"); await set("$.fuel", "5");
r = await post("/api/rally/race", { n: 1, tactic: "steady" }, A);
ok(r.first && r.rally.cl === 1, "first clear again after a reset", r.rally);
const bd = await get("/api/rally", A);
ok(bd.week >= 1 && bd.top.some((x) => x.username === "alice"), "the weekly board lists the player", bd.week);

// training
await set("$.veh[0].s", "json('[10,10,10]')");
await sql(`UPDATE state SET json = json_set(json, '$.dates', 5) WHERE uid='${uid}'`);
r = await post("/api/rally/train", { stat: 0 }, A);
ok(r.error === "notEnough", "training needs dates", r.error);
await sql(`UPDATE state SET json = json_set(json, '$.dates', 1000) WHERE uid='${uid}'`);
r = await post("/api/rally/train", { stat: 1 }, A);
ok(!r.error && r.rally.veh[0].s[1] === 11 && (await get("/api/me", A)).state.dates === 1000 - R.trainCost(10), "training +1 costs dates", r.error);
r = await post("/api/rally/train", { stat: 7 }, A);
ok(r.error === "badAction", "unknown stat is refused", r.error);
r = await post("/api/rally/train", { stat: 0, part: true }, A);
ok(r.error === "rally.noParts", "a golden part needs parts", r.error);
await set("$.parts", "3");
const dBefore = (await get("/api/me", A)).state.dates;
r = await post("/api/rally/train", { stat: 0, part: true }, A);
ok(!r.error && r.rally.veh[0].s[0] === 12 && r.rally.parts === 2 && (await get("/api/me", A)).state.dates === dBefore, "a golden part gives +2 and costs no dates", r.error);
await set("$.veh[0].s", "json('[100,10,10]')");
r = await post("/api/rally/train", { stat: 0 }, A);
ok(r.error === "rally.max", "a maxed stat cannot be trained", r.error);

// gift and ad
r = await post("/api/rally/gift", {}, A);
const nit0 = r.rally.nitro;
ok(!r.error && r.rally.gift, "daily gift", r.error);
ok((await post("/api/rally/gift", {}, A)).error === "rally.giftDone", "the gift only once a day");
ok((await post("/api/rally/ad", {}, A)).error === "k.adFail", "fuel by ad needs a real ad");

// vehicles
r = await post("/api/rally/select", { i: 5 }, A);
ok(r.error === "badAction", "selecting a vehicle you do not own is refused", r.error);

// Pi packs
ok((await pay("nitro", 0.1)).error === "badPayment", "wrong price is refused");
ok((await pay("zzz", 1)).error === "badPayment", "unknown pack is refused");
let s = await row(); const nBefore = s.nitro;
r = await pay("nitro", 0.2); ok(!r.error, "Nitro pack paid", r);
s = await row(); ok(s.nitro === nBefore + 5, "+5 Nitro", s.nitro);
const pBefore = s.parts;
await pay("p30", 0.5); s = await row(); ok(s.parts === pBefore + 30, "+30 golden parts", s.parts);
await pay("fuel", 0.5); s = await row(); ok(s.bank >= 5, "+5 fuel in the bank", s.bank);
// the same payment never grants twice
const pid = "dup1";
await fetch(B + "/__test/pay", { method: "POST", body: JSON.stringify({ id: pid, uid, amount: 0.2, type: "rally", pack: "nitro", txid: "tdup" }) });
await post("/api/payments/approve", { paymentId: pid }, A);
await post("/api/payments/complete", { paymentId: pid, txid: "tdup" }, A);
const afterOne = (await row()).nitro;
await post("/api/payments/complete", { paymentId: pid, txid: "tdup" }, A);
ok((await row()).nitro === afterOne, "completing twice grants once");
// vehicles
r = await pay("buggy", 1); s = await row();
ok(!r.error && s.veh.length === 2 && s.veh[1].k === "buggy" && s.veh[1].s[0] === 18 && s.act === 1, "a bought buggy joins the garage with its starting stats and becomes the active vehicle", s.veh);
ok((await pay("buggy", 1)).error === "rallyOwned", "a vehicle you own is refused before Pi moves");
r = await post("/api/rally/select", { i: 0 }, A);
ok(!r.error && r.rally.act === 0, "select the jeep again", r.error);
await pay("quad", 5); await pay("truck", 15); s = await row();
ok(s.veh.length === 4, "all four vehicles can be owned", s.veh.map((x) => x.k));
// caps are checked before Pi moves
await set("$.nitro", "58"); await set("$.bank", "24"); await set("$.parts", "399");
ok((await pay("nitro", 0.2)).error === "rallyMax", "Nitro over the cap is refused");
ok((await pay("fuel", 0.5)).error === "rallyMax", "fuel over the bank cap is refused");
ok((await pay("p5", 0.1)).error === "rallyMax", "parts over the cap are refused");

// race with the best vehicle: the truck on rock stages is allowed to race (any owned vehicle)
await post("/api/rally/select", { i: 3 }, A);
await set("$.fuel", "5");
r = await post("/api/rally/race", { n: 1, tactic: "late", nitro: 4 }, A);
ok(!r.error && r.race.find((x) => x.me).k === "truck", "the selected vehicle is the one that races", r.error);

// tampered saved data is cleaned on load
await set("$.nitro", "99999"); await set("$.veh[0].s", "json('[500,-3,\"x\"]')");
r = await get("/api/rally", A);
ok(r.rally.nitro === 60 && r.rally.veh[0].s[0] === 100 && r.rally.veh[0].s[1] === 10, "tampered saves are clamped on load", r.rally);
ok((await post("/api/rally/race", { n: 1 })).error, "racing needs a login");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
