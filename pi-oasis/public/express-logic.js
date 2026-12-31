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
  const JUMP_T = 0.6, JUMP_CD = 0.9; // a hop clears rocks (not cacti); airborne seconds / cooldown
  const HIT_GRACE = 1.4;     // seconds without damage after a hit
  const ZONE_LEN = 140;      // each scenery zone lasts this many units
  const ZONES = ["farm", "oasis", "town"];
  const CRATE_POINTS = 10;
  // ---- digital items (bought with Pi, nothing here is a bet or a prize; they only change looks and how the score is played) ----
  const TK_MAX = 300;                       // continue tokens one player can hold
  const SKINS = ["gold", "night", "ruby"];   // camel looks
  const UPS = ["shield", "magnet"];          // shield: blocks the first hit of a run; magnet: also picks crates on the next rail
  const PACKS = [
    { id: "tk10", e: "🎟️", price: 1, tk: 10 },
    { id: "tk40", e: "🎟️", price: 3, tk: 40 },
    { id: "skin_gold", e: "🟡", price: 1, skin: "gold" },
    { id: "skin_night", e: "🌙", price: 1, skin: "night" },
    { id: "skin_ruby", e: "🔴", price: 2, skin: "ruby" },
    { id: "up_shield", e: "🛡️", price: 2, up: "shield" },
    { id: "up_magnet", e: "🧲", price: 3, up: "magnet" },
  ];
  const packById = (id) => PACKS.find((p) => p.id === id) || null;
  const freeInv = () => ({ tk: 0, skins: [], ups: [], skin: "", dc: { day: 0, done: [false, false, false] } });
  function norm(d) {
    d = d && typeof d === "object" ? d : {};
    const o = freeInv();
    o.tk = Math.min(TK_MAX, Math.max(0, Math.floor(Number(d.tk) || 0)));
    o.skins = SKINS.filter((k) => Array.isArray(d.skins) && d.skins.includes(k));
    o.ups = UPS.filter((k) => Array.isArray(d.ups) && d.ups.includes(k));
    o.skin = o.skins.includes(d.skin) ? d.skin : "";
    const c = d.dc && typeof d.dc === "object" ? d.dc : {};
    o.dc = { day: Math.max(0, Math.floor(Number(c.day) || 0)), done: [0, 1, 2].map((i) => !!(Array.isArray(c.done) && c.done[i])) };
    return o;
  }
  // Refuses (returns an error code) when the pack would do nothing: owned already, or over the token cap
  function packCheck(d, pk) {
    if (!pk) return "badPayment";
    if (pk.skin && d.skins.includes(pk.skin)) return "exOwned";
    if (pk.up && d.ups.includes(pk.up)) return "exOwned";
    if (pk.tk && d.tk + pk.tk > TK_MAX) return "exMax";
    return "";
  }
  function packApply(d, pk) {
    if (pk.tk) d.tk = Math.min(TK_MAX, d.tk + pk.tk);
    if (pk.skin && !d.skins.includes(pk.skin)) { d.skins.push(pk.skin); d.skin = pk.skin; }
    if (pk.up && !d.ups.includes(pk.up)) d.ups.push(pk.up);
    return norm(d);
  }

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

  function newRun(seed, opt) {
    opt = opt || {};
    return { shield: !!opt.shield, magnet: !!opt.magnet, conts: 0, seed: seed | 0, dist: 0, lane: 1, t: 0, speed: START_SPEED, lives: LIVES, crates: 0, hits: 0, score: 0, grace: 0, air: 0, jcd: 0, nextRow: 0, over: false, events: [] };
  }
  function move(s, dir) { // dir -1 left, +1 right
    if (s.over) return s;
    s.lane = Math.max(0, Math.min(LANES - 1, s.lane + (dir < 0 ? -1 : 1)));
    return s;
  }
  function jump(s) { if (s.over || s.air > 0 || s.jcd > 0) return false; s.air = JUMP_T; s.jcd = JUMP_CD; return true; }
  // advance by dt seconds; the camel crosses every row it passes
  function step(s, dt) {
    if (s.over) return s;
    dt = Math.max(0, Math.min(0.1, dt));
    s.events.length = 0;
    s.t += dt; s.grace = Math.max(0, s.grace - dt); s.air = Math.max(0, s.air - dt); s.jcd = Math.max(0, s.jcd - dt);
    s.speed = Math.min(MAX_SPEED, START_SPEED + ACCEL * s.dist);
    s.dist += s.speed * dt;
    while (true) {
      const row = rowAt(s.seed, s.nextRow);
      if (row.dist > s.dist) break;
      s.nextRow++;
      const hit = row.obs.find((o) => o.lane === s.lane && !(s.air > 0 && o.kind === "rock"));
      if (hit) {
        if (s.grace <= 0 && s.shield) { s.shield = false; s.grace = HIT_GRACE; s.events.push({ type: "shield" }); }
        else if (s.grace <= 0) {
          s.lives--; s.hits++; s.grace = HIT_GRACE; s.events.push({ type: "hit", kind: hit.kind });
          if (s.lives <= 0) { s.over = true; s.events.push({ type: "over" }); }
        }
      } else if (row.crate === s.lane || (s.magnet && row.crate >= 0 && Math.abs(row.crate - s.lane) === 1)) {
        s.crates++; s.events.push({ type: "crate" });
      }
    }
    s.score = Math.floor(s.dist) + s.crates * CRATE_POINTS;
    return s;
  }
  // After the last life: one more life (the server has already taken one token). Up to 3 continues per run.
  function resume(s) {
    if (!s.over || s.conts >= 3) return false;
    s.over = false; s.lives = 1; s.grace = HIT_GRACE * 2; s.conts++;
    return true;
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

  // ---- fixed-step replay: the page and the server run the same ticks, so a finished run can be checked exactly ----
  const TICK = 1 / 60;
  // events: [[tick, "l"|"r"|"c"], ...] (steer left/right, or "c" = continue after the last life, which also cost one token)
  function replayEv(seed, opt, events, maxTicks) {
    const s = newRun(seed, opt); const ev = (events || []).slice().sort((a, b) => a[0] - b[0]); let k = 0, tick = 0;
    const lim = maxTicks || 60 * 600;
    while (tick < lim) {
      while (k < ev.length && ev[k][0] <= tick) {
        const e = ev[k++];
        if (e[1] === "l") move(s, -1); else if (e[1] === "r") move(s, 1); else if (e[1] === "j") jump(s);
      }
      step(s, TICK); tick++;
      if (s.over) {
        // a continue is applied only when the very next event is one (the page records it at the tick the run ended)
        if (k < ev.length && ev[k][1] === "c" && resume(s)) { k++; continue; }
        break;
      }
    }
    s.ticks = tick;
    return s;
  }
  // ---- daily challenges: 3 goals per UTC day, the same for everyone; each is reached in a single run ----
  const DAY_MS = 86400000;
  const dayOf = (now) => Math.floor(now / DAY_MS);
  function dailyOf(day) {
    const r = (k) => rnd(day * 7919 + 13, 5, k);
    return [
      { id: "crates", n: 8 + Math.floor(r(1) * 13) },                 // 8..20 crates in one run
      { id: "dist", n: 150 + 25 * Math.floor(r(2) * 11) },            // 150..400 distance
      r(3) < 0.5 ? { id: "score", n: 400 + 50 * Math.floor(r(4) * 11) } // 400..900 points
        : { id: "clean", n: 100 + 20 * Math.floor(r(5) * 6) },         // reach 100..200 with no hit
    ];
  }
  const DAILY_TK = 1; // continue tokens for each goal
  const goalMet = (g, s) => g.id === "crates" ? s.crates >= g.n : g.id === "dist" ? s.dist >= g.n : g.id === "score" ? s.score >= g.n : (s.dist >= g.n && s.hits === 0);
  const api = { jump, JUMP_T, JUMP_CD, TICK, DAY_MS, DAILY_TK, dayOf, dailyOf, goalMet, replayEv, TK_MAX, SKINS, UPS, PACKS, packById, freeInv, norm, packCheck, packApply, resume, LANES, GAP, LIVES, ZONES, ZONE_LEN, CRATE_POINTS, HIT_GRACE, START_SPEED, MAX_SPEED, rowAt, zoneAt, zoneNo, newRun, move, step, replay };
  root.ExpressLogic = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
