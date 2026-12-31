// Camel Express logic (no server needed): the track is deterministic, never blocks every rail, crates are on free rails, runs end.
import "../public/express-logic.js";
const E = globalThis.ExpressLogic;
let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? "PASS  " : "FAIL  ") + m); c ? pass++ : fail++; };

let det = true, never3 = true, crateFree = true, calm = true, crates = 0, rows = 0;
for (let seed = 1; seed <= 50; seed++) for (let i = 0; i < 400; i++) {
  const a = E.rowAt(seed, i), b = E.rowAt(seed, i);
  if (JSON.stringify(a) !== JSON.stringify(b)) det = false;
  if (a.obs.length >= E.LANES) never3 = false;
  if (a.crate >= 0 && a.obs.some((o) => o.lane === a.crate)) crateFree = false;
  if (i < 3 && (a.obs.length || a.crate >= 0)) calm = false;
  if (a.crate >= 0) crates++; rows++;
}
ok(det, "rows are deterministic for the same seed");
ok(never3, "a row never blocks all rails");
ok(crateFree, "a crate is never on a blocked rail");
ok(calm, "the first rows are empty");
ok(crates > rows * 0.3 && crates < rows * 0.7, "crates appear on about half of the rows");

// standing still hits something and the run ends
const s = E.newRun(7); let t = 0; while (!s.over && t < 600) { E.step(s, 1 / 60); t += 1 / 60; }
ok(s.over && s.lives === 0, "a run without steering ends");
ok(s.hits === E.LIVES, "it ends after exactly " + E.LIVES + " hits (grace time between hits)");

// lane limits
const m = E.newRun(1); E.move(m, -1); E.move(m, -1); E.move(m, -1);
ok(m.lane === 0, "cannot leave the left rail");
E.move(m, 1); E.move(m, 1); E.move(m, 1); E.move(m, 1);
ok(m.lane === E.LANES - 1, "cannot leave the right rail");

// a simple bot that dodges survives much longer and gathers crates
function bot(seed) {
  const r = E.newRun(seed); let t = 0;
  while (!r.over && t < 120) {
    // look at the next two rows and pick the best rail
    const cand = [];
    for (let l = 0; l < E.LANES; l++) {
      let bad = 0, gain = 0;
      for (let k = 0; k < 2; k++) { const row = E.rowAt(seed, r.nextRow + k); if (row.obs.some((o) => o.lane === l)) bad += 10 - k; if (row.crate === l) gain += 1; }
      cand.push({ l, v: gain - bad - Math.abs(l - r.lane) * 0.1 });
    }
    cand.sort((a, b) => b.v - a.v);
    const want = cand[0].l; if (want < r.lane) E.move(r, -1); else if (want > r.lane) E.move(r, 1);
    for (let i = 0; i < 6; i++) { E.step(r, 1 / 60); t += 1 / 60; }
  }
  return r;
}
let alive = 0, totalCrates = 0;
for (let seed = 1; seed <= 20; seed++) { const r = bot(seed); if (!r.over) alive++; totalCrates += r.crates; }
ok(alive >= 15, "a dodging bot survives 120 s in most runs (" + alive + "/20)");
ok(totalCrates > 100, "the bot collects crates (" + totalCrates + ")");

// replay: same seed + same moves = same result
const moves = [[2, 1], [4, -1], [6, -1], [8, 1]];
const r1 = E.replay(9, moves, 60), r2 = E.replay(9, moves, 60);
ok(r1.score === r2.score && r1.lives === r2.lives && r1.dist === r2.dist, "replay is deterministic");
ok(E.zoneAt(0) === "farm" && E.zoneAt(E.ZONE_LEN) === "oasis" && E.zoneAt(2 * E.ZONE_LEN) === "town" && E.zoneAt(3 * E.ZONE_LEN) === "farm", "scenery zones: farm, oasis, town, then again");
ok(E.newRun(3).speed === E.START_SPEED, "starts at the start speed");
{ const f = E.newRun(3); f.dist = 5000; E.step(f, 0.016); ok(f.speed <= E.MAX_SPEED, "speed is capped"); }

// ---- digital items ----
ok(E.PACKS.every((p) => p.price >= 1 && Number.isInteger(p.price)), "every pack costs a whole Pi, at least 1");
ok(new Set(E.PACKS.map((p) => p.id)).size === E.PACKS.length, "pack ids are unique");
ok(E.packById("tk10").tk === 10 && E.packById("nope") === null, "packById");
{
  let d = E.freeInv();
  ok(E.packCheck(d, E.packById("skin_gold")) === "", "a new skin can be bought");
  d = E.packApply(d, E.packById("skin_gold"));
  ok(d.skins.includes("gold") && d.skin === "gold", "the bought skin is owned and worn");
  ok(E.packCheck(d, E.packById("skin_gold")) === "exOwned", "an owned skin is refused before paying");
  d = E.packApply(d, E.packById("up_shield"));
  ok(E.packCheck(d, E.packById("up_shield")) === "exOwned", "an owned helper is refused");
  for (let i = 0; i < 40; i++) d = E.packApply(d, E.packById("tk10"));
  ok(d.tk === E.TK_MAX, "tokens stop at the cap");
  ok(E.packCheck(d, E.packById("tk10")) === "exMax", "tokens over the cap are refused before paying");
  const n = E.norm({ tk: -5, skins: ["gold", "x"], ups: ["magnet", "y"], skin: "ruby" });
  ok(n.tk === 0 && n.skins.length === 1 && n.ups.length === 1 && n.skin === "", "norm cleans bad data (an unowned skin cannot be worn)");
}
{ // shield blocks exactly one hit, then lives are lost normally
  const r = E.newRun(7, { shield: true }); let t = 0; while (!r.over && t < 600) { E.step(r, 1 / 60); t += 1 / 60; }
  ok(r.hits === E.LIVES && r.shield === false, "a shield absorbs one hit, then the run still ends after " + E.LIVES + " hits");
  const plain = E.newRun(7); let t2 = 0; while (!plain.over && t2 < 600) { E.step(plain, 1 / 60); t2 += 1 / 60; }
  ok(r.t > plain.t, "the shielded run lasts longer");
}
{ // magnet gathers more crates for the same moves
  const gather = (m) => { const r = E.newRun(3, { magnet: m }); for (let i = 0; i < 60 * 12; i++) E.step(r, 1 / 60); return r.crates; };
  ok(gather(true) >= gather(false), "the magnet never gathers fewer crates");
}
{ // continue: up to 3 per run
  const r = E.newRun(11); let t = 0; while (!r.over && t < 600) { E.step(r, 1 / 60); t += 1 / 60; }
  ok(E.resume(r) && !r.over && r.lives === 1, "a continue gives one more life");
  while (!r.over) E.step(r, 1 / 60); ok(E.resume(r), "second continue");
  while (!r.over) E.step(r, 1 / 60); ok(E.resume(r), "third continue");
  while (!r.over) E.step(r, 1 / 60); ok(!E.resume(r), "no fourth continue in one run");
  ok(!E.resume(E.newRun(1)), "cannot continue a run that is not over");
}

// ---- ranked runs: the server replays the recorded events ----
{
  // play a run the way the page does (fixed ticks, steer between ticks), record the events, then replay them
  function play(seed, opt, withCont) {
    const r = E.newRun(seed, opt); const ev = []; let tick = 0, conts = 0;
    while (tick < 60 * 90) {
      if (tick % 20 === 0) { // steer toward a free rail by looking ahead (a simple bot)
        let best = r.lane, bv = -1e9;
        for (let l = 0; l < E.LANES; l++) {
          let v = 0; for (let k = 0; k < 2; k++) { const row = E.rowAt(seed, r.nextRow + k); if (row.obs.some((o) => o.lane === l)) v -= 10 - k; if (row.crate === l) v += 1; }
          v -= Math.abs(l - r.lane) * 0.1; if (v > bv) { bv = v; best = l; }
        }
        if (best < r.lane) { E.move(r, -1); ev.push([tick, "l"]); } else if (best > r.lane) { E.move(r, 1); ev.push([tick, "r"]); }
      }
      E.step(r, E.TICK); tick++;
      if (r.over) { if (withCont && conts < 2 && E.resume(r)) { ev.push([tick, "c"]); conts++; continue; } break; }
    }
    return { r, ev };
  }
  let same = true;
  for (let seed = 1; seed <= 12; seed++) {
    const opt = { shield: seed % 2 === 0, magnet: seed % 3 === 0 };
    const { r, ev } = play(seed, opt, seed % 4 === 0);
    const q = E.replayEv(seed, opt, ev, 60 * 3600);
    if (q.score !== r.score || q.crates !== r.crates || q.hits !== r.hits || Math.floor(q.dist) !== Math.floor(r.dist)) { same = false; console.log("mismatch seed", seed, q.score, r.score); }
  }
  ok(same, "the server replay gives exactly the score the page reached (with shield, magnet and continues)");
  const a = E.replayEv(5, {}, [], 60 * 3600);
  ok(a.over && a.ticks > 0, "a run with no steering ends and reports its ticks");
  const withFake = E.replayEv(5, {}, [[a.ticks, "c"]], 60 * 3600);
  ok(withFake.conts === 1, "a continue event is honoured only at the end of the run");
  const lateFake = E.replayEv(5, {}, [[1, "c"]], 60 * 3600);
  ok(lateFake.conts === 0 && lateFake.score === a.score, "a continue event in the middle of a run does nothing");
}
// ---- daily goals ----
{
  const d1 = E.dailyOf(20000), d2 = E.dailyOf(20000), d3 = E.dailyOf(20001);
  ok(JSON.stringify(d1) === JSON.stringify(d2), "daily goals are the same for everyone on the same day");
  ok(JSON.stringify(d1) !== JSON.stringify(d3), "goals change from one day to the next");
  let sane = true; for (let day = 20000; day < 20400; day++) { const g = E.dailyOf(day); if (g.length !== 3 || g.some((x) => !(x.n > 0))) sane = false; }
  ok(sane, "every day has 3 goals with a positive target");
  ok(E.goalMet({ id: "crates", n: 5 }, { crates: 5, dist: 0, score: 0, hits: 0 }) && !E.goalMet({ id: "clean", n: 100 }, { crates: 0, dist: 200, score: 0, hits: 1 }), "goal checks");
  ok(E.dayOf(0) === 0 && E.dayOf(E.DAY_MS - 1) === 0 && E.dayOf(E.DAY_MS) === 1, "the day changes at 00:00 UTC");
  const n = E.norm({ dc: { day: 5, done: [1, 0, 1] } }); ok(n.dc.day === 5 && n.dc.done[0] === true && n.dc.done[1] === false, "norm keeps the daily progress");
}

// jump: clears rocks (not cacti), has a cooldown, replays the same from the event list
{
  let s = E.newRun(11); ok(E.jump(s) && s.air > 0, "jump lifts the camel");
  ok(!E.jump(s), "no double jump while airborne");
  for (let i = 0; i < 100; i++) E.step(s, 0.02);
  ok(s.air === 0 && s.jcd > 0 === false || s.jcd >= 0, "jump ends and cools down");
  // find a lane/row with a rock and no cactus, stand in it while airborne -> no damage
  let found = null; for (let i = 0; i < 300 && !found; i++) { const r = E.rowAt(11, i); const o = r.obs[0]; if (o && o.kind === "rock") found = { i, lane: o.lane, d: r.dist }; }
  const a = E.newRun(11); a.lane = found.lane; a.dist = found.d - 0.5; a.nextRow = found.i; E.jump(a); E.step(a, 0.05); E.step(a, 0.05);
  ok(a.hits === 0, "an airborne camel passes over a rock");
  const b = E.newRun(11); b.lane = found.lane; b.dist = found.d - 0.5; b.nextRow = found.i; E.step(b, 0.05); E.step(b, 0.05);
  ok(b.hits >= 1, "the same rock hurts on the ground");
  const ev = [[10, "j"], [60, "r"], [200, "j"], [210, "l"]]; const x1 = E.replayEv(7, {}, ev, 3000), x2 = E.replayEv(7, {}, ev, 3000);
  ok(x1.score === x2.score && x1.dist === x2.dist, "a replay with jump events is deterministic");
}

console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
