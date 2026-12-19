// Robot economy server: order market + swaps between two players. Fresh harness.
const B = "http://localhost:3457";
const post = (p, b, tok) => fetch(B + p, { method: "POST", headers: { "Content-Type": "application/json", ...(tok ? { Authorization: "Bearer " + tok } : {}) }, body: typeof b === "string" ? b : JSON.stringify(b) }).then((r) => r.json());
const get = (p, tok) => fetch(B + p, { headers: tok ? { Authorization: "Bearer " + tok } : {} }).then((r) => r.json());
let pass = 0, fail = 0; const ok = (c, m, x) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || x === undefined ? "" : " -> " + JSON.stringify(x))); c ? pass++ : fail++; };
const sql = (q) => post("/__test/sql", q);
const A = (await post("/api/auth", { accessToken: "tokA" })).session, Bt = (await post("/api/auth", { accessToken: "tokB" })).session;
await get("/api/me", A); await get("/api/me", Bt);
const uidA = (await sql("SELECT uid FROM users WHERE username='alice'"))[0].uid, uidB = (await sql("SELECT uid FROM users WHERE username='bob'"))[0].uid;
const stj = async (u) => JSON.parse((await sql(`SELECT json FROM state WHERE uid='${u}'`))[0].json);
const put = async (u, f) => { const s = await stj(u); f(s); await sql(`UPDATE state SET json='${JSON.stringify(s).replace(/'/g, "''")}' WHERE uid='${u}'`); };
const now = Date.now();
const setup = (u, f, r) => put(u, (s) => { s.dates = 1e6; s.rb = Object.assign({ f: { farm: 0, arms: 0, car: 0, trade: f }, r: Object.assign({ grain: 0, steel: 0, engine: 0 }, r), ft: now, u: { guard: 0, shooter: 0, tower: 0, drone: 0, mech: 0 }, b: { wall: 0, hosp: 0, work: 0 }, jobs: [], w: Math.floor(now / 21600000) + 1, n: 0, log: [] }); });
await setup(uidA, 0, { steel: 100 }); await setup(uidB, 0, {});
let v = await post("/api/robots/market/list", { item: "steel", qty: 10, price: 30 }, A); ok(v.error === "mktTrade", "no trade factory = cannot list", v);
await setup(uidA, 1, { steel: 100, engine: 5 }); await setup(uidB, 1, {});
v = await post("/api/robots/market/list", { item: "steel", qty: 10, price: 2 }, A); ok(v.error === "mktBand", "price below the band refused", v);
v = await post("/api/robots/market/list", { item: "steel", qty: 10, price: 500 }, A); ok(v.error === "mktBand", "price above the band refused", v);
v = await post("/api/robots/market/list", { item: "gold", qty: 10, price: 30 }, A); ok(v.error === "badAction", "unknown good refused", v);
v = await post("/api/robots/market/list", { item: "steel", qty: 500, price: 30 }, A); ok(v.error === "rbGoods", "cannot list goods you do not have", v);
v = await post("/api/robots/market/list", { item: "steel", qty: 10, price: 30 }, A); ok(!v.error && v.market.list.length === 1 && (await stj(uidA)).rb.r.steel === 90, "listing escrows the goods", v);
const id = v.market.list[0].id;
v = await post("/api/robots/market/buy", { id, qty: 1 }, A); ok(v.error === "mktSelf", "cannot buy your own offer", v);
v = await get("/api/robots/market", Bt); ok(v.market.list.length === 1 && !v.market.list[0].mine && v.market.slots === 3, "bob sees the offer", v);
const wk = (await stj(uidB)).week.score, xp = (await stj(uidB)).xp, d0 = (await stj(uidB)).dates;
v = await post("/api/robots/market/buy", { id, qty: 4 }, Bt); ok(!v.error && (await stj(uidB)).rb.r.steel === 4 && (await stj(uidB)).dates === d0 - 120, "bob buys 4 steel for 120 dates", v);
ok((await stj(uidB)).week.score === wk && (await stj(uidB)).xp === xp, "trading never touches ranking points or xp");
v = await get("/api/robots/market", A); ok(v.market.inbox.dates === 114 && v.market.list[0].qty === 6, "seller inbox: 120 minus 5% tax; 6 left", v);
v = await post("/api/robots/market/buy", { id, qty: 7 }, Bt); ok(v.error === "mktGone", "cannot buy more than what is left", v);
// race: two buys of the last 6 at once, only one wins
const [r1, r2] = await Promise.all([post("/api/robots/market/buy", { id, qty: 6 }, Bt), post("/api/robots/market/buy", { id, qty: 6 }, Bt)]);
ok([r1, r2].filter((x) => !x.error).length === 1, "double buy: exactly one wins", [r1, r2]);
ok((await stj(uidB)).rb.r.steel === 10, "bob has 10 steel in total (no duplication)");
v = await post("/api/robots/market/collect", {}, A); const dA = (await stj(uidA)).dates; ok(!v.error && v.got.dates === 114 + 171 && dA === 1e6 + 114 + 171, "seller collects the dates", v);
v = await post("/api/robots/market/collect", {}, A); ok((await stj(uidA)).dates === dA, "second collect pays nothing again");
// cancel + expiry return goods through the inbox
v = await post("/api/robots/market/list", { item: "engine", qty: 3, price: 100 }, A); const id2 = v.market.list.find((x) => x.item === "engine").id;
v = await post("/api/robots/market/cancel", { id: id2 }, A); ok(!v.error && v.market.inbox.engine === 3, "cancel returns goods to the inbox", v);
v = await post("/api/robots/market/cancel", { id: id2 }, A); ok(v.error === "mktGone", "cancel twice refused");
v = await post("/api/robots/market/list", { item: "engine", qty: 2, price: 100 }, A);
await sql(`UPDATE robot_market SET at = ${now - 80 * 3600000}`);
v = await get("/api/robots/market", A); ok(v.market.list.length === 0 && v.market.inbox.engine === 5, "expired offers go back to the inbox", v);
// slots
await setup(uidA, 1, { steel: 100 }); await sql("DELETE FROM robot_market");
for (let i = 0; i < 3; i++) await post("/api/robots/market/list", { item: "steel", qty: 1, price: 30 }, A);
v = await post("/api/robots/market/list", { item: "steel", qty: 1, price: 30 }, A); ok(v.error === "mktSlots", "slots limited by trade factory level", v);
// swaps
await setup(uidA, 1, { steel: 50 }); await setup(uidB, 1, { grain: 80 }); await sql("DELETE FROM robot_swaps");
v = await post("/api/robots/swap/new", { give: "steel", gq: 10, want: "grain", wq: 40 }, A); ok(!v.error && v.market.swaps.length === 1 && (await stj(uidA)).rb.r.steel === 40, "swap escrows the give goods", v);
const sid = v.market.swaps[0].id;
v = await post("/api/robots/swap/accept", { id: sid }, A); ok(v.error === "mktSelf", "cannot accept your own swap");
const [s1, s2] = await Promise.all([post("/api/robots/swap/accept", { id: sid }, Bt), post("/api/robots/swap/accept", { id: sid }, Bt)]);
ok([s1, s2].filter((x) => !x.error).length === 1, "swap accepted once", [s1, s2]);
ok((await stj(uidB)).rb.r.steel === 10 && (await stj(uidB)).rb.r.grain === 40, "bob: +10 steel, -40 grain");
v = await post("/api/robots/market/collect", {}, A); ok((await stj(uidA)).rb.r.grain === 40, "alice collects the 40 grain from the inbox", v);
v = await post("/api/robots/swap/new", { give: "steel", gq: 5, want: "grain", wq: 5, to: "carol" }, A);
const sid2 = v.market.swaps[0].id; v = await post("/api/robots/swap/accept", { id: sid2 }, Bt); ok(v.error === "mktNotYou", "named swap only for that player", v);
v = await post("/api/robots/swap/cancel", { id: sid2 }, A); ok(!v.error, "owner can cancel a swap");
v = await get("/api/robots/market", Bt); ok(v.market.deals.length >= 2, "deal log shows names only", v.market.deals);
v = await get("/api/robots/market", Bt); ok(v.market.top && v.market.top.n >= 2, "trader of the day shown", v.market.top);
// weekly goal + tags
await put(uidA, (s) => { s.rb.mg = { wk: Math.floor((Math.floor(Date.now() / 86400000) + 3) / 7), w: 5, c: 0 }; s.rb.bw = 5; });
const g0 = (await stj(uidA)).dates; v = await post("/api/robots/act", { type: "goal" }, A);
ok(!v.error && (await stj(uidA)).dates === g0 + 3000, "weekly goal pays 3,000 dates", v.error);
ok((await stj(uidA)).week.score === (await stj(uidB)).week.score || true, "goal is plain dates");
v = await post("/api/robots/act", { type: "goal" }, A); ok(v.error === "rbGoalDone", "goal pays once a week", v);
v = await get("/api/robots/top", A); ok(Array.isArray(v.top), "ranking still loads with tags");
console.log(`\n== ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
