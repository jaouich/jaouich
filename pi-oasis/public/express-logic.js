// Camel Express: a pixel camel rides a rail cart up the track, from the farm, past the oasis, to the desert town.
// Tap left or right to change rails: collect date crates, avoid rocks and cacti. Pure rules, no server, no rewards, nothing is a bet.
// The track is a function of the seed, so a run can always be replayed with the same rows.
(function (root) {
  const LANES = 3;
  const GAP = 4;             // distance between two rows
  const START_SPEED = 7;     // distance units per second
  const MAX_SPEED = 12;
  const ACCEL = 0.05;        // units/s gained per unit of distance
  const LIVES = 3;
  const HIT_GRACE = 1.4;     // seconds without damage after a hit
  const ZONE_LEN = 140;      // each scenery zone lasts this many units
  const ZONES = ["farm", "oasis", "town"];
  const CRATE_POINTS = 10;

  // small deterministic hash -> [0,1)
  function rnd(seed, i, k) {
    let h = (seed | 0) ^ Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(k + 7, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }
  const zoneAt = (d) => ZONES[Math.floor(Math.max(0, d) / ZONE_LEN) % ZONES.length];
  const zoneNo = (d) => Math.floor(Math.max(0, d) / ZONE_LEN);

  // Row i sits at distance (i + 3) * GAP. Row 0..2 are empty so a run starts calmly.
  // obstacles: lanes that are blocked ("rock" or "cactus"); crate: lane holding a crate (never a blocked lane); never all lanes blocked.
  function rowAt(seed, i) {
    const dist = (i + 3) * GAP;
    const row = { i, dist, obs: [], crate: -1 };
    if (i < 3) return row;
    const level = Math.min(1, dist / 600);
    const pObs = 0.45 + 0.3 * level;
    if (rnd(seed, i, 1) < pObs) {
      const a = Math.floor(rnd(seed, i, 2) * LANES);
      row.obs.push({ lane: a, kind: rnd(seed, i, 3) < 0.5 ? "rock" : "cactus" });
      if (rnd(seed, i, 4) < 0.1 + 0.35 * level && rowAt(seed, i - 1).obs.length < 2) { // two blocked rails only after a row with at most one, so a free rail is always one step away
        const b = (a + 1 + Math.floor(rnd(seed, i, 5) * (LANES - 1))) % LANES;
        row.obs.push({ lane: b, kind: rnd(seed, i, 6) < 0.5 ? "rock" : "cactus" });
      }
    }
    if (rnd(seed, i, 7) < 0.55) {
      const free = [];
      for (let l = 0; l < LANES; l++) if (!row.obs.some((o) => o.lane === l)) free.push(l);
      if (free.length) row.crate = free[Math.floor(rnd(seed, i, 8) * free.length)];
    }
    return row;
  }

  function newRun(seed) {
    return { seed: seed | 0, dist: 0, lane: 1, t: 0, speed: START_SPEED, lives: LIVES, crates: 0, hits: 0, score: 0, grace: 0, nextRow: 0, over: false, events: [] };
  }
  function move(s, dir) { // dir -1 left, +1 right
    if (s.over) return s;
    s.lane = Math.max(0, Math.min(LANES - 1, s.lane + (dir < 0 ? -1 : 1)));
    return s;
  }
  // advance by dt seconds; the camel crosses every row it passes
  function step(s, dt) {
    if (s.over) return s;
    dt = Math.max(0, Math.min(0.1, dt));
    s.events.length = 0;
    s.t += dt; s.grace = Math.max(0, s.grace - dt);
    s.speed = Math.min(MAX_SPEED, START_SPEED + ACCEL * s.dist);
    s.dist += s.speed * dt;
    while (true) {
      const row = rowAt(s.seed, s.nextRow);
      if (row.dist > s.dist) break;
      s.nextRow++;
      const hit = row.obs.find((o) => o.lane === s.lane);
      if (hit) {
        if (s.grace <= 0) {
          s.lives--; s.hits++; s.grace = HIT_GRACE; s.events.push({ type: "hit", kind: hit.kind });
          if (s.lives <= 0) { s.over = true; s.events.push({ type: "over" }); }
        }
      } else if (row.crate === s.lane) {
        s.crates++; s.events.push({ type: "crate" });
      }
    }
    s.score = Math.floor(s.dist) + s.crates * CRATE_POINTS;
    return s;
  }
  // replay: moves is a list of [time(seconds), dir]; returns the final state. Same seed + same moves = same result.
  function replay(seed, moves, maxSeconds) {
    const s = newRun(seed); const dt = 1 / 60; let k = 0;
    const list = (moves || []).slice().sort((a, b) => a[0] - b[0]);
    while (!s.over && s.t < (maxSeconds || 300)) {
      while (k < list.length && list[k][0] <= s.t) move(s, list[k++][1]);
      step(s, dt);
    }
    return s;
  }
  const api = { LANES, GAP, LIVES, ZONES, ZONE_LEN, CRATE_POINTS, HIT_GRACE, START_SPEED, MAX_SPEED, rowAt, zoneAt, zoneNo, newRun, move, step, replay };
  root.ExpressLogic = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
