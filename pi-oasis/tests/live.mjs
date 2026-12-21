// Live player counts: total / online (seen in the last 3 minutes) / offline. Fresh harness.
const B = "http://localhost:3457";
const post = (p, b, h = {}) => fetch(B + p, { method: "POST", headers: { "Content-Type": "application/json", ...h }, body: JSON.stringify(b) }).then((r) => r.json());
const get = (p) => fetch(B + p).then((r) => r.json());
const sql = (q) => fetch(B + "/__test/sql", { method: "POST", body: q }).then((r) => r.json());
const exec = (q) => fetch(B + "/__test/exec", { method: "POST", body: q });
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || x === undefined ? "" : " -> " + JSON.stringify(x))); c ? pass++ : fail++; };
const H = async (tok) => ({ Authorization: "Bearer " + (await post("/api/auth", { accessToken: tok })).session });
const HA = await H("tokA"); await H("tokB");
let s = await get("/api/stats");
ok(s.players === 2 && s.online === 0 && s.offline === 2, "two players, nobody pinged yet: 0 online, 2 offline", s);
ok((await post("/api/ping", {}, HA)).ok, "alice pings");
await new Promise((r) => setTimeout(r, 21000)); // the counts are cached for 20 s
s = await get("/api/stats");
ok(s.players === 2 && s.online === 1 && s.offline === 1, "alice is online, bob is offline", s);
ok(!("username" in s) && !("users" in s), "only counts are public, no names");
await exec("UPDATE users SET last_seen = last_seen - 200000");
await new Promise((r) => setTimeout(r, 21000));
s = await get("/api/stats");
ok(s.online === 0 && s.offline === 2, "after 3 minutes without a ping she is offline again", s);
console.log(`\n== ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
