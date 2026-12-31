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

console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
