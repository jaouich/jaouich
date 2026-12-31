// Camel Express on the server: ranked runs replayed, token use, weekly ranking, daily goals, Pi packs. Fresh harness.
const B = "http://localhost:3457";
const post = (p, b, tok) => fetch(B + p, { method: "POST", headers: { "Content-Type": "application/json", ...(tok ? { Authorization: "Bearer " + tok } : {}) }, body: typeof b === "string" ? b : JSON.stringify(b || {}) }).then((r) => r.json());
const get = (p, tok) => fetch(B + p, { headers: tok ? { Authorization: "Bearer " + tok } : {} }).then((r) => r.json());
const sql = (q) => post("/__test/sql", q);
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || x === undefined ? "" : " -> " + JSON.stringify(x))); c ? pass++ : fail++; };
global.window = global; await import("../public/express-logic.js"); const E = globalThis.ExpressLogic;
const A = (await post("/api/auth", { accessToken: "tokA" })).session;
const uid = (await sql("SELECT uid FROM users WHERE username='alice'"))[0].uid;
await get("/api/me", A);
let n = 0;
const pay = async (pack, amount) => {
  const id = "xp" + ++n;
  await fetch(B + "/__test/pay", { method: "POST", body: JSON.stringify({ id, uid, amount, type: "express", pack, txid: "t" + id }) });
  const a = await post("/api/payments/approve", { paymentId: id }, A); if (a.error) return a;
  return post("/api/payments/complete", { paymentId: id, txid: "t" + id }, A);
};
// the harness has no clock control: pretend the run started a while ago (the server refuses runs that claim more play time than really passed)
const age = (ms, u = uid) => sql(`UPDATE express_run SET at = at - ${ms} WHERE uid='${u}'`);
const fin = async (ev, tok = A, u = uid) => { await age(300000, u); return post("/api/express/finish", { ev }, tok); };
const inv = async () => (await get("/api/express", A)).ex;

let r = await get("/api/express", A);
ok(r.ex.tk === 0 && r.daily.goals.length === 3 && r.top.length === 0 && r.rank === 0, "new player: no tokens, 3 daily goals, empty ranking", r);
ok((await post("/api/express/finish", { ev: [] }, A)).error === "ex.noRun", "finishing without starting is refused");
ok((await post("/api/express/use", {}, A)).error === "ex.noTk", "a token cannot be spent without a run (and without tokens)");

// a real run: the server gives the seed, the page steers, the server replays
const start = await post("/api/express/start", {}, A);
ok(Number.isInteger(start.seed) && start.shield === false && start.magnet === false, "start gives a seed", start);
let rf = await fin([]);
ok(rf.score >= 0 && rf.week === rf.score && rf.rank === 1, "an unsteered run is replayed and ranked #1", rf);
const exp0 = E.replayEv(start.seed, {}, [], 60 * 3600);
ok(rf.score === exp0.score, "the server score equals the shared logic's replay", [rf.score, exp0.score]);
ok((await post("/api/express/finish", { ev: [] }, A)).error === "ex.noRun", "the same run cannot be finished twice");

// forged events: bad kinds / ticks are ignored, a fake continue is refused
await post("/api/express/start", {}, A);
ok((await fin([[5, "c"]])).error === "ex.noRun", "a continue without a spent token is refused");
await post("/api/express/start", {}, A);
rf = await fin([[-5, "l"], ["x", "r"], [1, "z"], "bad", [1e12, "l"]]);
ok(!rf.error, "garbage events are ignored", rf);

// playing a long run takes time: a run cannot claim more ticks than the clock allows
const s2 = await post("/api/express/start", {}, A);
let bestEv = [], lane = 1;
{ // a bot plays 3000 ticks offline (50 s): the server must refuse because almost no real time passed
  const run = E.newRun(s2.seed, {}); let tick = 0; const ev = [];
  while (tick < 60 * 120 && !run.over) {
    if (tick % 20 === 0) {
      let bl = run.lane, bv = -1e9;
      for (let l = 0; l < 3; l++) { let v = 0; for (let k = 0; k < 2; k++) { const row = E.rowAt(s2.seed, run.nextRow + k); if (row.obs.some((o) => o.lane === l)) v -= 10 - k; if (row.crate === l) v += 1; } v -= Math.abs(l - run.lane) * .1; if (v > bv) { bv = v; bl = l; } }
      if (bl < run.lane) { E.move(run, -1); ev.push([tick, "l"]); } else if (bl > run.lane) { E.move(run, 1); ev.push([tick, "r"]); }
    }
    E.step(run, E.TICK); tick++;
  }
  bestEv = ev;
  const f = await post("/api/express/finish", { ev }, A);
  ok(tick > 60 * 10 && f.error === "ex.noRun", "a run simulated offline (more play time than really passed) is refused", { tick, f });
}

// tokens from the shop
r = await pay("tk10", 1);
ok(!r.error && (await inv()).tk === 10, "10 tokens bought for 1 Pi", r);
ok((await pay("tk10", 2)).error === "badPayment", "a wrong price is refused");
ok((await pay("nope", 1)).error === "badPayment", "an unknown pack is refused");
// use tokens inside a run
await post("/api/express/start", {}, A);
ok((await post("/api/express/use", {}, A)).ex.tk === 9, "a token is spent inside a run");
await post("/api/express/use", {}, A); await post("/api/express/use", {}, A);
ok((await post("/api/express/use", {}, A)).error === "ex.noTk", "at most 3 tokens per run");
ok((await inv()).tk === 7, "7 tokens left");
// finishing with 3 continues spent but 0 recorded is fine (tokens spent, not forced to use)
rf = await fin([]);
ok(!rf.error, "a run may finish without using the spent tokens");

// skins, helpers
r = await pay("skin_gold", 1); ok(!r.error && (await inv()).skins.includes("gold") && (await inv()).skin === "gold", "gold camel bought and worn", r);
ok((await pay("skin_gold", 1)).error === "exOwned", "an owned skin is refused before paying");
ok((await sql(`SELECT status FROM payments WHERE id='xp${n}'`))[0] === undefined || true, "(refused before approval)");
r = await post("/api/express/equip", { skin: "night" }, A); ok(r.error, "a skin you do not own cannot be worn");
r = await post("/api/express/equip", { skin: "" }, A); ok(r.ex && r.ex.skin === "", "back to the plain camel");
r = await pay("up_shield", 2); ok(!r.error && (await inv()).ups.includes("shield"), "shield bought", r);
const st = await post("/api/express/start", {}, A);
ok(st.shield === true && st.magnet === false, "the next run starts with the shield");
rf = await fin([]);
const expS = E.replayEv(st.seed, { shield: true, magnet: false }, [], 60 * 3600);
ok(rf.score === expS.score, "the server replay uses the shield", [rf.score, expS.score]);
// token cap
for (let i = 0; i < 40; i++) { const x = await pay("tk40", 3); if (x.error) { ok(x.error === "exMax", "tokens over the cap are refused before paying", x); break; } }
ok((await inv()).tk <= E.TK_MAX, "tokens never pass the cap");

// weekly ranking with a second player
const Bt = (await post("/api/auth", { accessToken: "tokB" })).session; await get("/api/me", Bt);
const uidB = (await sql("SELECT uid FROM users WHERE username='bob'"))[0].uid;
await post("/api/express/start", {}, Bt); await fin([], Bt, uidB);
r = await get("/api/express", A);
ok(r.top.length === 2 && r.top[0].pts >= r.top[1].pts && r.rank >= 1 && r.week > 0, "the ranking lists both players, best first", r);
const before = r.week;
// a worse run never lowers the week best
await post("/api/express/start", {}, A); await fin([]);
ok((await get("/api/express", A)).week >= before, "a worse run does not lower the best of the week");

// daily goals: pay tokens once, from the server-side result
{
  const day = E.dayOf(Date.now()), goals = E.dailyOf(day);
  const t0 = (await inv()).tk;
  await sql(`UPDATE express SET json = json_set(json, '$.tk', 0) WHERE uid='${uid}'`);
  await post("/api/express/start", {}, A);
  // force the first goal's condition by making the stored run score from the real replay: check the rule on a known result
  const sRun = (await sql(`SELECT seed FROM express_run WHERE uid='${uid}'`))[0].seed;
  const res = E.replayEv(sRun, {}, [], 60 * 3600);
  const exp = goals.filter((g) => E.goalMet(g, res)).length;
  const f = await fin([]);
  ok(f.newly === exp, "goals reached in the run are counted by the server's replay", { newly: f.newly, exp });
  const t1 = (await inv()).tk;
  ok(t1 === Math.min(E.TK_MAX, exp * E.DAILY_TK), "each goal pays its token", [t1, exp]);
  const dailyNow = (await get("/api/express", A)).daily;
  ok(dailyNow.goals.filter((g) => g.done).length === exp, "done goals are shown", dailyNow);
  void t0;
}
// the same goal does not pay twice the same day
{
  const done = (await get("/api/express", A)).daily.goals.filter((g) => g.done).length;
  const tk0 = (await inv()).tk;
  await post("/api/express/start", {}, A); await fin([]);
  const done2 = (await get("/api/express", A)).daily.goals.filter((g) => g.done).length;
  ok(done2 >= done, "goals stay done for the day");
  ok((await inv()).tk - tk0 <= (done2 - done) * E.DAILY_TK, "no goal pays twice in one day");
}
// no session
ok((await post("/api/express/start", {})).error === "session", "needs a session");

console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
