// Desert Jam logic (no server needed): every stage can be won, helpers behave, replay is strict.
import "../public/jam-logic.js";
const J = globalThis.JamLogic;
let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? "PASS  " : "FAIL  ") + m); c ? pass++ : fail++; };

let allWin = true, detOk = true, minV = 99, maxV = 0, bad = null;
for (let n = 1; n <= 300; n++) {
  const st = J.makeStage(n);
  const s = J.init(st);
  for (const id of st.sol) if (!J.tap(st, s, id).ok) { allWin = false; bad = n; }
  if (J.status(st, s) !== "won") { allWin = false; bad = n; }
  const a = JSON.stringify(J.makeStage(n)), b = JSON.stringify((J.makeStage(n + 1000), J.makeStage(n)));
  if (a !== b) detOk = false;
  minV = Math.min(minV, st.vs.length); maxV = Math.max(maxV, st.vs.length);
  // grid is jam-free of overlaps
  const seen = new Set();
  for (const v of st.vs) for (const [x, y] of J.cellsOf(v)) { const k = x + "," + y; if (seen.has(k) || x < 0 || y < 0 || x >= st.W || y >= st.H) { allWin = false; bad = n + " overlap"; } seen.add(k); }
}
ok(allWin, "stages 1-300: the intended order always wins" + (bad ? " (stage " + bad + ")" : ""));
ok(detOk, "stages are deterministic (same number, same stage)");
ok(minV >= 4 && maxV <= 40, `vehicle counts stay playable (${minV}-${maxV})`);
ok(J.makeStage(1).vs.length >= 4 && J.makeStage(1).W === 4 && J.makeStage(1).colors === 2, "stage 1 is small with 2 colours");
ok(J.makeStage(120).W === 7 && J.makeStage(120).colors >= 6, "late stages are bigger with more colours");
ok(J.makeStage(26).theme !== J.makeStage(1).theme, "the theme changes every 25 stages");

// replay
const st = J.makeStage(12);
let r = J.replay(st, st.sol);
ok(r.ok && r.status === "won" && r.stars >= 1 && r.used.undo === 0, "replay of the intended order wins with stars");
ok(!J.replay(st, [...st.sol, st.sol[0]]).ok, "moves after the end are refused");
ok(!J.replay(st, [999]).ok && !J.replay(st, ["q"]).ok && !J.replay(st, [1.5]).ok, "unknown or malformed moves are refused");
ok(!J.replay(st, new Array(500).fill(0)).ok, "too many moves are refused");
// blocked vehicle
const s0 = J.init(st);
const blocked = st.vs.find((v) => !J.free(st, s0, v.id));
ok(blocked && !J.replay(st, [blocked.id]).ok, "a blocked vehicle cannot be tapped");
// after a full-spots loss an undo can rescue the stage, but taps stay refused
{
  let lostN = null, lostSt = null, lostMoves = null;
  for (let n = 30; n < 90 && !lostN; n++) {
    const t2 = J.makeStage(n), s2 = J.init(t2), mv = [];
    for (const id of t2.sol.slice().reverse()) { if (J.status(t2, s2) !== "playing") break; if (J.tap(t2, s2, id).ok) mv.push(id); }
    if (J.status(t2, s2) === "lost") { lostN = n; lostSt = t2; lostMoves = mv; }
  }
  ok(lostN && J.replay(lostSt, lostMoves).status === "lost", "a lost stage replays as lost");
  const rescued = J.replay(lostSt, [...lostMoves, "u"]);
  ok(rescued.ok && rescued.status !== "won", "undo after a loss is allowed");
  const extra = J.replay(lostSt, [...lostMoves, "x"]);
  ok(extra.ok && extra.status === "playing", "an extra spot after a loss lets the player continue");
}
// undo
r = J.replay(st, [st.sol[0], "u", ...st.sol]);
ok(r.ok && r.status === "won" && r.used.undo === 1 && r.stars <= 2, "undo works, counts as a helper and caps the stars at 2");
ok(!J.replay(st, ["u"]).ok, "undo with nothing to undo is refused");
// hint (client side) points at a free vehicle
const sh = J.init(st);
const hid = J.hint(st, sh);
ok(J.free(st, sh, hid), "hint is always a free vehicle");
// extra slot
r = J.replay(st, ["x", "x", ...st.sol]);
ok(r.ok && r.used.slot === 2, "two extra waiting spots are allowed");
ok(!J.replay(st, ["x", "x", "x"]).ok, "a third extra spot is refused");
// blast
const bl = J.replay(st, ["b" + st.sol[st.sol.length - 1], ...st.sol.slice(0, -1)]);
ok(bl.ok && bl.status === "won" && bl.used.blast === 1, "blast removes a blocked vehicle and its travellers, the stage can still be won");
// lose: fill the slots with wrong-colour vehicles
let lost = null;
for (let n = 30; n < 80 && !lost; n++) {
  const t = J.makeStage(n), s = J.init(t);
  for (const id of t.sol.slice().reverse()) { if (J.status(t, s) !== "playing") break; J.tap(t, s, id); }
  if (J.status(t, s) === "lost") lost = n;
}
ok(lost, "a careless order can lose (waiting spots full)");
// shuffle restores the intended order
{
  const t = J.makeStage(70), s = J.init(t);
  J.shuffle(t, s);
  const f = s.crowd.map((x) => x.v);
  const rank = new Map(t.sol.map((id, i) => [id, i]));
  ok(f.every((v, i) => i === 0 || rank.get(f[i - 1]) <= rank.get(v)), "shuffle sorts the queue back into the intended order");
}
// player data
const d = J.norm(null, 1000000);
ok(d.lives === 5 && d.inv.undo === 3 && d.cl === 0, "new player: 5 lives and a few free helpers");
d.lives = 2; d.at = 1000000;
J.norm(d, 1000000 + 3 * J.REGEN_MS + 5);
ok(d.lives === 5, "lives come back one per 25 minutes");
d.lives = 0; d.bank = 2; ok(J.canPlay(d), "bought lives let you play with zero lives"); J.spendLife(d); ok(d.bank === 1 && d.lives === 0, "bought lives are used last");
const d2 = J.norm({ cl: 3, sr: "x9", inv: { undo: 999, skip: 99 }, bank: 99 }, 5);
ok(d2.sr.length === 3 && d2.inv.undo === 60 && d2.inv.skip === 5 && d2.bank === 25, "bad saved data is cleaned (stars, caps)");
ok(J.reward(1, 1) === 16 && J.reward(1, 3) === 24 && J.reward(500, 1) === 100, "first-clear reward in dates (15 + stage, max 100, +50% for 3 stars)");
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
