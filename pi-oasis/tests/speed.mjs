// Server speed guards: the Server-Timing header, the account is complete after the parallel reads, boosts cache. Fresh harness (D1 delay 20 ms).
const B = "http://localhost:3457";
const post = (p, b, h = {}) => fetch(B + p, { method: "POST", headers: { "Content-Type": "application/json", ...h }, body: JSON.stringify(b) });
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || x === undefined ? "" : " -> " + JSON.stringify(x))); c ? pass++ : fail++; };
const A = (await (await post("/api/auth", { accessToken: "tokA" })).json()).session, au = { Authorization: "Bearer " + A };
const r = await fetch(B + "/api/me", { headers: au }), me = await r.json();
ok(/^app;dur=\d+$/.test(r.headers.get("server-timing") || ""), "every API answer carries a Server-Timing header", r.headers.get("server-timing"));
const keys = ["username", "tier", "tierId", "piWaiting", "piRequested", "piHeld", "referralCount", "activeRefs", "payWallet", "jryHeld", "catBoost", "holdBoost", "nftBoost", "partnerReq", "invitedBy", "canSetInviter"];
ok(keys.every((k) => k in me.account), "the account still has every field after the parallel reads", keys.filter((k) => !(k in me.account)));
ok(me.state && typeof me.state.dates === "number", "the game state comes with it");
const t = []; for (let i = 0; i < 5; i++) { const s = Date.now(); await fetch(B + "/api/me", { headers: au }); t.push(Date.now() - s); }
t.sort((a, b) => a - b);
ok(t[2] < 250, "/api/me answers in under 250 ms even with 20 ms per database call", t);
const a = await (await post("/api/action", { action: { type: "collect" } }, au)).json();
ok(a.state && a.now, "an action still works");
console.log(`== ${pass} passed, ${fail} failed`);
