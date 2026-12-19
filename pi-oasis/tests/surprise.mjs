// Jerry's daily surprise + smart defence of the assistant. Fresh harness.
const B = "http://localhost:3457";
const post = (p, b, tok) => fetch(B + p, { method: "POST", headers: { "Content-Type": "application/json", ...(tok ? { Authorization: "Bearer " + tok } : {}) }, body: typeof b === "string" ? b : JSON.stringify(b) }).then((r) => r.json());
const get = (p, tok) => fetch(B + p, { headers: tok ? { Authorization: "Bearer " + tok } : {} }).then((r) => r.json());
const sql = (q) => post("/__test/sql", q);
let pass = 0, fail = 0; const ok = (c, m, x) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || x === undefined ? "" : " -> " + JSON.stringify(x))); c ? pass++ : fail++; };
const A = (await post("/api/auth", { accessToken: "tokA" })).session;
const uid = (await sql("SELECT uid FROM users WHERE username='alice'"))[0].uid;
await get("/api/me", A);
const stj = async () => JSON.parse((await sql(`SELECT json FROM state WHERE uid='${uid}'`))[0].json);
let v = await get("/api/surprise", A); ok(v.ready === true, "surprise ready on a fresh day", v);
const wk = (await stj()).week.score, d0 = (await stj()).dates;
v = await post("/api/surprise", {}, A); ok(!v.error && v.gained >= 1000 && v.gained <= 50000 && (await stj()).dates === d0 + v.gained, "surprise pays plain dates", v);
ok((await stj()).week.score === wk, "surprise never touches the weekly ranking");
v = await post("/api/surprise", {}, A); ok(v.error === "surpriseDone", "only once a day", v);
v = await get("/api/surprise", A); ok(v.ready === false, "not ready after opening", v);
// smart defence: needs the assistant; give it and plenty of dates, then run
await sql(`UPDATE state SET json = json_set(json, '$.as', ${Date.now() + 86400000}, '$.dates', 5000000) WHERE uid='${uid}'`);
v = await post("/api/assist/set", { claim: true, auto: true, guard: 0, shooter: 0, tower: 0 }, A); ok(v.auto === 1, "auto option saved", v);
v = await post("/api/assist/run", {}, A); const r = await get("/api/robots", A);
ok(!v.error && r.robots.power >= r.robots.wave.power, "smart defence reaches the next wave power", { p: r.robots.power, w: r.robots.wave.power, v });
console.log(`\n== ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
