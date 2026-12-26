// Desert Jam: a traffic-jam puzzle in the desert. Tap a jeep, quad or truck and it drives out along its arrow
// (if nothing is in the way), parks in a waiting spot and loads the travellers of its colour from the caravan queue.
// Shared by the server (which replays every finished stage) and the app (which shows it). Nothing here is a bet.
// Every stage is built backwards from a valid order, then the intended solution is replayed to prove it can be won.
(function (root) {
  const COLORS = ["#e53935", "#1e88e5", "#43a047", "#fdd835", "#8e24aa", "#fb8c00", "#00acc1", "#ec407a"];
  const THEMES = ["dunes", "oasis", "sunset", "canyon", "night", "salt"]; // changes every 25 stages
  const SLOTS = 5; // waiting spots
  const EXTRA_MAX = 2; // extra waiting spots a player may add to one stage
  const LIVES_MAX = 5;
  const REGEN_MS = 25 * 60000; // one life every 25 minutes
  const BANK_MAX = 25; // bought lives
  const ADS_PER_DAY = 3; // a rewarded ad gives one life
  const SKIPS_PER_DAY = 3;
  const INV_MAX = 60;
  const SKIP_MAX = 5;
  // Pi helper packs (digital items inside the game)
  const PACKS = [
    { id: "tools", price: 0.2, undo: 5, hint: 5 },
    { id: "slots", price: 0.3, slot: 3 },
    { id: "magic", price: 0.5, shuf: 3, blast: 3 },
    { id: "lives", price: 0.5, life: 5 },
    { id: "skip", price: 1, skip: 1 },
  ];
  const GIFT = { undo: 1, hint: 1, slot: 1 }; // free, once a day
  const packById = (id) => PACKS.find((p) => p.id === id) || null;
  const KEYS = ["undo", "hint", "slot", "blast", "shuf", "skip"];
  const day = (t) => Math.floor(t / 86400000);

  function mulberry32(a) {
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function params(n) {
    const k = Math.max(0, n - 1);
    return {
      W: Math.min(7, 4 + Math.floor(k / 14)),
      H: Math.min(8, 4 + Math.floor(k / 10)),
      C: Math.min(7, 2 + Math.floor(k / 7)),
      fill: Math.min(0.78, 0.5 + k * 0.004),
      q: n >= 4, // quads (one cell)
      t: n >= 9, // trucks (three cells)
      w: n < 6 ? 1 : n < 20 ? 2 : n < 50 ? 3 : 4, // how far the queue may differ from the intended order
      theme: Math.floor(k / 25) % THEMES.length,
    };
  }
  const reward = (n, stars) => Math.round((15 + Math.min(n, 85)) * (stars >= 3 ? 1.5 : 1)); // dates, the first time a stage is cleared

  const DX = { l: -1, r: 1, u: 0, d: 0 }, DY = { l: 0, r: 0, u: -1, d: 1 };
  const cellsOf = (v) => {
    const out = [];
    for (let i = 0; i < v.len; i++) out.push(v.o === "h" ? [v.x + i, v.y] : [v.x, v.y + i]);
    return out;
  };
  // cells between the front of the vehicle and the edge of the field, in its direction
  function pathOf(v, W, H) {
    const out = [];
    let fx = v.x, fy = v.y;
    if (v.o === "h") fx = v.dir === "r" ? v.x + v.len - 1 : v.x;
    else fy = v.dir === "d" ? v.y + v.len - 1 : v.y;
    for (let x = fx + DX[v.dir], y = fy + DY[v.dir]; x >= 0 && x < W && y >= 0 && y < H; x += DX[v.dir], y += DY[v.dir]) out.push([x, y]);
    return out;
  }

  const cache = new Map();
  function makeStage(n) {
    n = Math.max(1, Math.floor(n) || 1);
    if (cache.has(n)) return cache.get(n);
    let st = null;
    for (let a = 0; a < 40 && !st; a++) st = build(n, a);
    if (!st) throw new Error("jam stage " + n);
    if (cache.size > 60) cache.delete(cache.keys().next().value);
    cache.set(n, st);
    return st;
  }

  function build(n, attempt) {
    const P = params(n), rnd = mulberry32(((n * 2654435761) ^ (attempt * 40503) ^ 0x9e3779b1) >>> 0);
    const grid = new Array(P.W * P.H).fill(-1), vs = [];
    const target = Math.max(5, Math.floor(P.W * P.H * P.fill));
    let cells = 0, tries = 0;
    while (cells < target && tries < 900) {
      tries++;
      const r = rnd();
      const len = P.t && r < 0.22 ? 3 : P.q && r > 0.82 ? 1 : 2;
      const o = rnd() < 0.5 ? "h" : "v";
      const w = o === "h" ? len : 1, h = o === "h" ? 1 : len;
      const x = Math.floor(rnd() * (P.W - w + 1)), y = Math.floor(rnd() * (P.H - h + 1));
      const v = { id: vs.length, len, o, x, y, dir: "r", color: Math.floor(rnd() * P.C), kind: len === 1 ? "quad" : len === 3 ? "truck" : rnd() < 0.5 ? "jeep" : "buggy", seats: len * 2 };
      const cs = cellsOf(v);
      if (cs.some(([cx, cy]) => grid[cy * P.W + cx] >= 0)) continue;
      const dirs = len === 1 ? ["l", "r", "u", "d"] : o === "h" ? ["l", "r"] : ["u", "d"];
      for (let i = dirs.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [dirs[i], dirs[j]] = [dirs[j], dirs[i]]; }
      const dir = dirs.find((d) => { v.dir = d; return pathOf(v, P.W, P.H).every(([px, py]) => grid[py * P.W + px] < 0); });
      if (!dir) continue;
      v.dir = dir;
      cs.forEach(([cx, cy]) => { grid[cy * P.W + cx] = v.id; });
      vs.push(v); cells += len;
    }
    if (vs.length < 4) return null;
    const sol = vs.map((v) => v.id).reverse(); // the last one placed can always leave first
    // The caravan queue follows the intended order, shuffled inside small blocks (bigger blocks = harder stages)
    for (let w = P.w; w >= 1; w--) {
      const groups = sol.slice();
      for (let b = 0; b < groups.length; b += w) {
        const blk = groups.slice(b, b + w);
        for (let i = blk.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [blk[i], blk[j]] = [blk[j], blk[i]]; }
        for (let i = 0; i < blk.length; i++) groups[b + i] = blk[i];
      }
      const crowd = [];
      for (const id of groups) for (let s = 0; s < vs[id].seats; s++) crowd.push({ c: vs[id].color, v: id });
      const stage = { n, W: P.W, H: P.H, vs, crowd, sol, theme: P.theme, colors: P.C, par: 0 };
      const s = init(stage);
      let ok = true;
      for (const id of sol) { const r = tap(stage, s, id); if (!r.ok) { ok = false; break; } }
      if (ok && status(stage, s) === "won") { stage.par = s.meta.peak; return stage; }
    }
    return null;
  }

  // ---------- play ----------
  function init(stage) {
    return { alive: stage.vs.map(() => true), park: [], crowd: stage.crowd.slice(), meta: { extra: 0, peak: 0, taps: 0, used: { undo: 0, hint: 0, slot: 0, blast: 0, shuf: 0 } }, hist: [] };
  }
  const slotsOf = (s) => SLOTS + s.meta.extra;
  function free(stage, s, id) {
    const v = stage.vs[id];
    if (!v || !s.alive[id]) return false;
    return pathOf(v, stage.W, stage.H).every(([x, y]) => {
      for (const o of stage.vs) if (o.id !== id && s.alive[o.id] && cellsOf(o).some(([cx, cy]) => cx === x && cy === y)) return false;
      return true;
    });
  }
  function snap(s) { return { alive: s.alive.slice(), park: s.park.map((p) => ({ id: p.id, left: p.left })), crowd: s.crowd.slice() }; }
  function restore(s, sn) { s.alive = sn.alive; s.park = sn.park; s.crowd = sn.crowd; }
  // Parked vehicles load the travellers at the front of the queue; a full vehicle, or one whose colour is gone, leaves
  function board(stage, s) {
    for (;;) {
      const f = s.crowd[0];
      if (!f) break;
      const p = s.park.find((q) => stage.vs[q.id].color === f.c);
      if (!p) break;
      s.crowd.shift(); p.left--;
      if (p.left <= 0) s.park.splice(s.park.indexOf(p), 1);
    }
    s.park = s.park.filter((p) => s.crowd.some((x) => x.c === stage.vs[p.id].color));
  }
  function tap(stage, s, id) {
    if (!free(stage, s, id)) return { ok: false, why: "blocked" };
    if (s.park.length >= slotsOf(s)) return { ok: false, why: "full" };
    s.hist.push(snap(s));
    s.alive[id] = false; s.park.push({ id, left: stage.vs[id].seats }); s.meta.taps++;
    s.meta.peak = Math.max(s.meta.peak, s.park.length);
    board(stage, s);
    return { ok: true };
  }
  function blast(stage, s, id) { // removes a vehicle and its travellers (any vehicle, even a blocked one)
    if (!stage.vs[id] || !s.alive[id]) return { ok: false, why: "gone" };
    s.hist.push(snap(s));
    s.alive[id] = false; s.crowd = s.crowd.filter((x) => x.v !== id); s.meta.used.blast++;
    board(stage, s);
    return { ok: true };
  }
  function shuffle(stage, s) { // puts the waiting travellers back in the intended order
    const rank = new Map(stage.sol.map((id, i) => [id, i]));
    s.crowd = s.crowd.map((x, i) => ({ x, i })).sort((a, b) => rank.get(a.x.v) - rank.get(b.x.v) || a.i - b.i).map((o) => o.x);
    s.meta.used.shuf++;
    board(stage, s);
    return { ok: true };
  }
  function extraSlot(s) {
    if (s.meta.extra >= EXTRA_MAX) return { ok: false, why: "max" };
    s.meta.extra++; s.meta.used.slot++;
    return { ok: true };
  }
  function undo(stage, s) {
    const sn = s.hist.pop();
    if (!sn) return { ok: false, why: "none" };
    restore(s, sn); s.meta.used.undo++;
    return { ok: true };
  }
  // The next vehicle of the intended order that is still on the field (it is always free)
  function hint(stage, s) {
    s.meta.used.hint++;
    return stage.sol.find((id) => s.alive[id] && free(stage, s, id));
  }
  function status(stage, s) {
    const left = s.alive.some((a) => a);
    if (!left) return s.crowd.length ? "lost" : "won";
    if (!s.crowd.length) return "playing"; // nobody left to board: the rest can simply drive out
    if (s.park.length >= slotsOf(s)) return "lost";
    return "playing";
  }
  const starsOf = (stage, s) => {
    const u = s.meta.used, helped = u.undo + u.slot + u.blast + u.shuf;
    const over = s.meta.peak - stage.par;
    return helped ? (over <= 0 ? 2 : 1) : over <= 0 ? 3 : over <= 1 ? 2 : 1;
  };
  const MAX_ACTIONS = 400;
  // Replays a list of actions: a number taps that vehicle, "u" undo, "x" extra spot, "s" shuffle, "h" hint, "b12" blast vehicle 12
  function replay(stage, actions) {
    if (!Array.isArray(actions) || actions.length > MAX_ACTIONS) return { ok: false, why: "badMoves" };
    const s = init(stage);
    for (const a of actions) {
      if (status(stage, s) === "won") return { ok: false, why: "badMoves" }; // moves after the end (after a loss only undo / extra spot / blast / shuffle can rescue the stage)
      let r;
      if (Number.isInteger(a)) r = tap(stage, s, a);
      else if (a === "u") r = undo(stage, s);
      else if (a === "x") r = extraSlot(s);
      else if (a === "s") r = shuffle(stage, s);
      else if (a === "h") { s.meta.used.hint++; r = { ok: true }; }
      else if (typeof a === "string" && /^b\d{1,3}$/.test(a)) r = blast(stage, s, Number(a.slice(1)));
      else r = { ok: false };
      if (!r.ok) return { ok: false, why: "badMoves" };
    }
    const st = status(stage, s);
    return { ok: true, status: st, stars: st === "won" ? starsOf(stage, s) : 0, used: s.meta.used, taps: s.meta.taps };
  }

  // ---------- player data ----------
  const fresh = (now) => ({ v: 1, lives: LIVES_MAX, at: now, bank: 0, cl: 0, sr: "", inv: { undo: 3, hint: 3, slot: 1, blast: 0, shuf: 0, skip: 0 }, day: day(now), ads: 0, skips: 0, gift: 0, run: null, wk: 0 });
  function norm(d, now) {
    if (!d || typeof d !== "object") d = fresh(now);
    d.inv = Object.assign({ undo: 0, hint: 0, slot: 0, blast: 0, shuf: 0, skip: 0 }, d.inv || {});
    for (const k of KEYS) d.inv[k] = Math.max(0, Math.min(k === "skip" ? SKIP_MAX : INV_MAX, Math.floor(d.inv[k]) || 0));
    d.bank = Math.max(0, Math.min(BANK_MAX, Math.floor(d.bank) || 0));
    d.cl = Math.max(0, Math.floor(d.cl) || 0);
    d.sr = typeof d.sr === "string" ? d.sr.replace(/[^0-3]/g, "").slice(0, d.cl) : "";
    while (d.sr.length < d.cl) d.sr += "1";
    d.lives = Math.max(0, Math.min(LIVES_MAX, Math.floor(d.lives) || 0));
    if (!(d.at > 0) || d.at > now) d.at = now;
    if (d.lives >= LIVES_MAX) d.at = now;
    else { const k = Math.floor((now - d.at) / REGEN_MS); if (k > 0) { d.lives = Math.min(LIVES_MAX, d.lives + k); d.at = d.lives >= LIVES_MAX ? now : d.at + k * REGEN_MS; } }
    if (d.day !== day(now)) { d.day = day(now); d.ads = 0; d.skips = 0; d.gift = 0; }
    d.ads = Math.max(0, Math.floor(d.ads) || 0); d.skips = Math.max(0, Math.floor(d.skips) || 0); d.gift = d.gift ? 1 : 0;
    if (!d.run || !(d.run.n >= 1)) d.run = null;
    return d;
  }
  const canPlay = (d) => d.lives + d.bank > 0;
  function spendLife(d) { if (d.lives > 0) d.lives--; else if (d.bank > 0) d.bank--; }

  const api = { COLORS, THEMES, SLOTS, EXTRA_MAX, LIVES_MAX, REGEN_MS, BANK_MAX, ADS_PER_DAY, SKIPS_PER_DAY, INV_MAX, SKIP_MAX, PACKS, GIFT, KEYS, packById,
    params, reward, makeStage, init, free, tap, blast, shuffle, extraSlot, undo, hint, status, starsOf, replay, cellsOf, pathOf, fresh, norm, canPlay, spendLife, day };
  root.JamLogic = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
