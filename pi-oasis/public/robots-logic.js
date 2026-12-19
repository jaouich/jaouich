// 🤖 Robot Invasion: robot waves attack every oasis; the player builds defenders, raids robot camps, sells units back.
// Shared by the server (decides everything) and the app (only shows). Pure functions on the player's state (s.rb, s.dates).
// Safety rules (never loosened here): no Pi, no items/cards and no weekly-ranking points are ever touched; a lost wave
// costs at most LOSS_MAX of the dates and never goes below FLOOR; waves only come while the player opens the game
// (missed ones are limited to CATCHUP), and a lost wave gives a shield. The Robot War ranking is separate from the Pi prizes.
(function (root) {
  const R = {
    WAVE_MS: 6 * 3600 * 1000, CATCHUP: 4, SHIELD_MS: 12 * 3600 * 1000, TUTORIAL: 3,
    LOSS_MAX: 0.05, FLOOR: 200, LOOT_MUL: 8, LOOT_DAY_MAX: 20000, SELL_BACK: 0.5, MAX_UNITS: 300,
    RAID_CD_MS: 3600 * 1000, CAMPS: 6, LOG: 10, ALLY_MAX: 10, ALLY_ACTIVE_MS: 3 * 86400000,
    // oasis buildings: one upgrade at a time (the queue), paid with dates, finished by time only (nothing to buy)
    BUILD: [
      { id: "wall", max: 10, cost: 2000, mins: 5, def: 0.03 },      // +3% defence per level
      { id: "hosp", max: 5, cost: 3000, mins: 8, loss: 0.08 },      // -8% raid losses per level
      { id: "work", max: 5, cost: 4000, mins: 10, price: 0.03 },    // -3% defender price per level
    ],
    // work: units go on a shift (they leave the defence until they are back); pay is dates, never ranking points
    WORK: { HOURS: [1, 4, 8], RATE: 2, JOBS: 3, DAY_MAX: 30000 },
    // scrap market: one shared price per hour (60%-140% of 40 dates); buying costs +3%, selling pays -3%; holds at most 500, buys at most 1000 a day
    SCRAP: { BASE: 40, LO: 0.6, HI: 1.4, SPREAD: 0.03, HOLD: 500, BUY_DAY: 1000 },
    BOSS_EVERY: 10, BOSS_POW: 1.6, BOSS_LOOT: 3, STREAK_MAX: 5, STREAK_STEP: 0.1,
    UNITS: [
      { id: "guard", def: 4, cost: 200 },
      { id: "shooter", def: 15, cost: 900 },
      { id: "tower", def: 70, cost: 4000 },
      { id: "drone", def: 30, cost: 1500, need: { steel: 2, engine: 1 } },   // built with factory goods
      { id: "mech", def: 120, cost: 6000, need: { steel: 8, engine: 4 } },
    ],
    // factories: farm -> grain, arms -> steel (eats grain), car -> engines (eats grain), trade -> market slots and a lower tax
    FACT: [
      { id: "farm", max: 5, good: "grain", rate: 10, store: 200 },
      { id: "arms", max: 5, good: "steel", rate: 6, store: 100, eats: 0.5 },
      { id: "car", max: 5, good: "engine", rate: 2, store: 40, eats: 1 },
      { id: "trade", max: 5 },
    ],
    GOODS: ["grain", "steel", "engine"], STOCK_MAX: 2000, FOFF_H: 12, FCOST: 5000, FSTEEL: 20, FMIN: 20,
    REF: { grain: 8, steel: 30, engine: 120 }, BAND: [0.5, 3], TAX0: 0.05, TAX_STEP: 0.005, CONVOY: 1.5,
    RUSH: 1.5, GOAL: { N: 5, D: 3000 }, BSTEEL: 10, BSTEEL_FROM: 3,
  };
  const bdef = (id) => R.BUILD.find((b) => b.id === id) || null;
  const blv = (rb, id) => Math.max(0, int(rb.b && rb.b[id]));
  const bcost = (rb, id) => { const b = bdef(id); return b ? Math.round(b.cost * Math.pow(1.8, blv(rb, id))) : 0; };
  const bsteel = (rb, id) => (blv(rb, id) >= R.BSTEEL_FROM && id !== "work" ? R.BSTEEL * (blv(rb, id) - R.BSTEEL_FROM + 1) : 0);
  const bdur = (rb, id) => { const b = bdef(id); return b ? Math.round(b.mins * Math.pow(1.6, blv(rb, id))) * 60000 : 0; };
  const wallMul = (rb) => 1 + R.BUILD[0].def * blv(rb, "wall");
  // finishes an upgrade whose time is over
  function settle(rb, now) { if (rb.q && rb.q.end <= now) { const b = bdef(rb.q.id); if (b) rb.b[b.id] = Math.min(b.max, blv(rb, b.id) + 1); rb.q = null; } }
  const unit = (id) => R.UNITS.find((u) => u.id === id) || null;
  const int = (x) => Math.floor(Number(x) || 0);
  // the price of the next unit grows 4% per unit already owned of that type
  const cost = (rb, id) => { const u = unit(id); return u ? Math.round(u.cost * Math.pow(1.04, int(rb.u[id])) * (1 - R.BUILD[2].price * blv(rb, "work"))) : 0; };
  const power = (rb) => R.UNITS.reduce((n, u) => n + u.def * Math.max(0, int(rb.u[u.id])), 0);
  const total = (rb) => R.UNITS.reduce((n, u) => n + Math.max(0, int(rb.u[u.id])), 0);
  const waveOf = (now) => Math.floor(now / R.WAVE_MS);
  const wavePower = (n) => 20 + 6 * Math.max(0, n);
  // camp k (1..CAMPS): power and a fixed loot that does not depend on what the player owns
  const camp = (k) => ({ k, power: 25 * k * k + 15 * k, loot: 300 * k * k + 200 * k });
  function mulberry(a) { return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const seedOf = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

  function fresh(now) { return { f: { farm: 0, arms: 0, car: 0, trade: 0 }, r: { grain: 0, steel: 0, engine: 0 }, ft: 0, fq: null, jobs: [], bw: 0, mg: { wk: 0, w: 0, c: 0 }, sc: 0, sb: 0, sd: 0, wd: 0, wp: 0, st: 0, b: { wall: 0, hosp: 0, work: 0 }, q: null, u: Object.fromEntries(R.UNITS.map((x) => [x.id, 0])), w: waveOf(now), n: 0, sh: 0, rp: 0, win: 0, lost: 0, rd: 0, rdAt: 0, day: 0, loot: 0, log: [] }; }
  function normalize(rb, now) {
    if (!rb || typeof rb !== "object") return fresh(now);
    const o = fresh(now);
    o.u = {}; R.UNITS.forEach((u) => { o.u[u.id] = Math.min(R.MAX_UNITS, Math.max(0, int(rb.u && rb.u[u.id]))); });
    o.w = int(rb.w) || waveOf(now); o.n = Math.max(0, int(rb.n)); o.sh = Math.max(0, int(rb.sh)); o.rp = Math.max(0, int(rb.rp));
    o.win = Math.max(0, int(rb.win)); o.lost = Math.max(0, int(rb.lost)); o.rd = Math.max(0, int(rb.rd)); o.rdAt = Math.max(0, int(rb.rdAt));
    o.b = {}; R.BUILD.forEach((b) => { o.b[b.id] = Math.min(b.max, Math.max(0, int(rb.b && rb.b[b.id]))); });
    o.q = rb.q && bdef(rb.q.id) ? { id: rb.q.id, end: int(rb.q.end) } : null;
    o.jobs = Array.isArray(rb.jobs) ? rb.jobs.slice(0, R.WORK.JOBS).map((j) => ({ id: unit(j.id) ? j.id : "guard", n: Math.max(0, int(j.n)), end: int(j.end), pay: Math.max(0, int(j.pay)) })) : [];
    o.sc = Math.min(R.SCRAP.HOLD, Math.max(0, int(rb.sc))); o.sb = Math.max(0, int(rb.sb)); o.sd = int(rb.sd); o.wd = int(rb.wd); o.wp = Math.max(0, int(rb.wp)); o.st = Math.max(0, int(rb.st));
    o.f = {}; R.FACT.forEach((f) => { o.f[f.id] = Math.min(f.max, Math.max(0, int(rb.f && rb.f[f.id]))); });
    o.r = {}; R.GOODS.forEach((g) => { o.r[g] = Math.min(R.STOCK_MAX, Math.max(0, int(rb.r && rb.r[g]))); });
    o.ft = Math.max(0, int(rb.ft)); o.fq = rb.fq && fdef(rb.fq.id) ? { id: rb.fq.id, end: int(rb.fq.end) } : null;
    o.bw = Math.max(0, int(rb.bw)); o.mg = { wk: int(rb.mg && rb.mg.wk), w: Math.max(0, int(rb.mg && rb.mg.w)), c: rb.mg && rb.mg.c ? 1 : 0 };
    o.day = int(rb.day); o.loot = Math.max(0, int(rb.loot));
    o.log = Array.isArray(rb.log) ? rb.log.slice(0, R.LOG).map((e) => ({ t: int(e.t), k: e.k === "r" ? "r" : "w", ok: e.ok ? 1 : 0, d: int(e.d), p: int(e.p) })) : [];
    return o;
  }
  const dayOf = (t) => Math.floor(t / 86400000);
  const rushDay = (t) => (dayOf(t) + 4) % 7 === 5;           // Friday: robot camps and waves drop 50% more (daily cap unchanged)
  const weekOf = (t) => Math.floor((dayOf(t) + 3) / 7);       // weeks start on Monday
  const goalOf = (rb, t) => { const w = weekOf(t); if (rb.mg.wk !== w) rb.mg = { wk: w, w: 0, c: 0 }; return rb.mg; };
  const push = (rb, e) => { rb.log.unshift(e); if (rb.log.length > R.LOG) rb.log.length = R.LOG; };
  function addLoot(rb, now, want) { // daily cap on what robots can drop
    if (rb.day !== dayOf(now)) { rb.day = dayOf(now); rb.loot = 0; }
    const give = Math.max(0, Math.min(want, R.LOOT_DAY_MAX - rb.loot)); rb.loot += give; return give;
  }
  // Resolves the waves that came while the player was away (at most CATCHUP). Returns the list of results.
  function catchUp(s, rb, now, seed, bonus) {
    const mul = (1 + Math.max(0, Math.min(R.ALLY_MAX, int(bonus))) / 100) * wallMul(rb);
    settle(rb, now);
    const cur = waveOf(now), out = [];
    let from = Math.max(rb.w + 1, cur - R.CATCHUP + 1);
    for (let w = from; w <= cur; w++) {
      const n = rb.n + 1, boss = n % R.BOSS_EVERY === 0, wp = Math.round(wavePower(n) * (boss ? R.BOSS_POW : 1)), rnd = mulberry(seedOf(seed + ":" + w))();
      const eff = Math.round(wp * (0.85 + rnd * 0.3));
      rb.n = n; rb.w = w;
      const when = w * R.WAVE_MS;
      if (rb.sh > when) { push(rb, { t: when, k: "w", ok: 1, d: 0, p: 0 }); continue; } // shielded: the wave bounces off
      const def = Math.round(power(rb) * mul);
      if (def >= eff) {
        const d = addLoot(rb, now, Math.round(wp * R.LOOT_MUL * (boss ? R.BOSS_LOOT : 1) * (1 + R.STREAK_STEP * Math.min(R.STREAK_MAX, rb.st)) * (rushDay(when) ? R.RUSH : 1))); s.dates += d; rb.win++; rb.st++; if (boss) rb.bw++; goalOf(rb, when).w++; rb.rp += 10 + (boss ? 20 : 0);
        push(rb, { t: when, k: "w", ok: 1, d, p: 10 + (boss ? 20 : 0), b: boss ? 1 : 0 }); out.push({ ok: 1, d, boss });
      } else if (n <= R.TUTORIAL) {
        push(rb, { t: when, k: "w", ok: 0, d: 0, p: 0 }); out.push({ ok: 0, d: 0 }); // the first waves never cost anything
      } else {
        const room = Math.max(0, s.dates - R.FLOOR);
        const d = Math.min(room, Math.floor(s.dates * R.LOSS_MAX * (1 - def / eff)));
        s.dates -= d; rb.lost++; rb.st = 0; rb.rp = Math.max(0, rb.rp - 5); rb.sh = Math.max(rb.sh, when + R.SHIELD_MS);
        push(rb, { t: when, k: "w", ok: 0, d: -d, p: -5 }); out.push({ ok: 0, d: -d });
      }
    }
    return out;
  }
  // ----- factories -----
  const fdef = (id) => R.FACT.find((f) => f.id === id) || null;
  const flv = (rb, id) => Math.max(0, int(rb.f && rb.f[id]));
  const fcost = (rb, id) => { const n = flv(rb, id) + 1; return { dates: R.FCOST * n * n, steel: n > 1 ? R.FSTEEL * (n - 1) : 0, ms: R.FMIN * n * 60000 }; };
  const taxOf = (rb) => (flv(rb, "trade") ? R.TAX0 - R.TAX_STEP * (flv(rb, "trade") - 1) : R.TAX0);
  const slotsOf = (rb) => (flv(rb, "trade") ? 2 + flv(rb, "trade") : 0);
  // produces whole hours only (offline for at most FOFF_H); farm first, so the others can eat its grain
  function settleF(rb, now) {
    if (rb.fq && rb.fq.end <= now) { const f = fdef(rb.fq.id); if (f) rb.f[f.id] = Math.min(f.max, flv(rb, f.id) + 1); rb.fq = null; }
    if (!rb.ft) { rb.ft = now; return; }
    const whole = Math.floor((now - rb.ft) / 3600000), hrs = Math.min(R.FOFF_H, whole);
    if (whole < 1) return;
    rb.ft += whole * 3600000;
    for (let h = 0; h < hrs; h++) {
      ["farm", "arms", "car"].forEach((id) => {
        const f = fdef(id), lv = flv(rb, id); if (!lv) return;
        const room = Math.max(0, f.store * lv - rb.r[f.good]);
        let n = Math.min(f.rate * lv, room);
        if (f.eats) n = Math.min(n, Math.floor(rb.r.grain / f.eats));
        if (n <= 0) return;
        if (f.eats) rb.r.grain -= Math.ceil(n * f.eats);
        rb.r[f.good] = Math.min(R.STOCK_MAX, rb.r[f.good] + n);
      });
    }
  }
  function factory(s, rb, now, id) {
    settleF(rb, now);
    const f = fdef(id); if (!f) fail("badAction");
    if (rb.fq) fail("rbBusy", { s: Math.ceil((rb.fq.end - now) / 1000) });
    if (flv(rb, id) >= f.max) fail("rbMaxLv");
    const c = fcost(rb, id);
    if (s.dates < c.dates) fail("notEnough");
    if (rb.r.steel < c.steel) fail("rbGoods", { g: "steel", n: c.steel });
    s.dates -= c.dates; rb.r.steel -= c.steel; rb.fq = { id, end: now + c.ms };
    return c;
  }
  function takeGoods(rb, need, n) { // checks, then removes the goods a unit order needs
    Object.keys(need || {}).forEach((g) => { if (rb.r[g] < need[g] * n) fail("rbGoods", { g, n: need[g] * n }); });
    Object.keys(need || {}).forEach((g) => { rb.r[g] -= need[g] * n; });
  }
  function fail(code, vars) { const e = new Error(code); e.code = code; e.vars = vars; throw e; }
  function build(s, rb, id, n, now) {
    const u = unit(id); n = int(n);
    if (!u || n < 1 || n > 50) fail("badAction");
    if (rb.u[id] + n > R.MAX_UNITS) fail("rbMax", { n: R.MAX_UNITS });
    let price = 0; const tmp = { u: Object.assign({}, rb.u) };
    for (let i = 0; i < n; i++) { price += cost(tmp, id); tmp.u[id]++; }
    if (s.dates < price) fail("notEnough");
    if (u.need) { settleF(rb, now || Date.now()); takeGoods(rb, u.need, n); }
    s.dates -= price; rb.u[id] += n; return price;
  }
  function sell(s, rb, id, n) {
    const u = unit(id); n = int(n);
    if (!u || n < 1 || n > rb.u[id]) fail("badAction");
    let back = 0; const tmp = { u: Object.assign({}, rb.u) };
    for (let i = 0; i < n; i++) { tmp.u[id]--; back += Math.floor(cost(tmp, id) * R.SELL_BACK); }
    rb.u[id] -= n; s.dates += back; return back;
  }
  function upgrade(s, rb, id, now) {
    settle(rb, now);
    const b = bdef(id);
    if (!b) fail("badAction");
    if (rb.q) fail("rbBusy", { s: Math.ceil((rb.q.end - now) / 1000) });
    if (blv(rb, id) >= b.max) fail("rbMaxLv");
    const price = bcost(rb, id), steel = bsteel(rb, id);
    if (s.dates < price) fail("notEnough");
    if (steel) { settleF(rb, now); if (rb.r.steel < steel) fail("rbGoods", { n: steel }); rb.r.steel -= steel; }
    s.dates -= price; rb.q = { id, end: now + bdur(rb, id) };
    return price;
  }
  // ----- work -----
  function work(s, rb, now, id, n, hours, convoy) {
    n = int(n); hours = int(hours);
    const u = unit(id);
    if (!u || n < 1 || n > rb.u[id] || !R.WORK.HOURS.includes(hours)) fail("badAction");
    collect(s, rb, now);
    if (rb.jobs.length >= R.WORK.JOBS) fail("rbJobs", { n: R.WORK.JOBS });
    let pay = n * u.def * hours * R.WORK.RATE;
    if (convoy) { settleF(rb, now); if (rb.r.engine < 1) fail("rbGoods", { g: "engine", n: 1 }); rb.r.engine--; pay = Math.round(pay * R.CONVOY); }
    rb.u[id] -= n; rb.jobs.push({ id, n, end: now + hours * 3600000, pay });
    return pay;
  }
  // brings back every finished shift: the units return and the pay is added (limited per day)
  function collect(s, rb, now) {
    let got = 0, back = 0;
    rb.jobs = rb.jobs.filter((j) => {
      if (j.end > now) return true;
      rb.u[j.id] = Math.min(R.MAX_UNITS, rb.u[j.id] + j.n); back += j.n;
      if (rb.wd !== dayOf(now)) { rb.wd = dayOf(now); rb.wp = 0; }
      const give = Math.max(0, Math.min(j.pay, R.WORK.DAY_MAX - rb.wp)); rb.wp += give; got += give; return false;
    });
    s.dates += got; return { got, back };
  }
  // ----- scrap market -----
  const scrapPrice = (hour) => Math.round(R.SCRAP.BASE * (R.SCRAP.LO + (R.SCRAP.HI - R.SCRAP.LO) * mulberry(seedOf("scrap:" + hour))()));
  const hourOf = (now) => Math.floor(now / 3600000);
  function scrapBuy(s, rb, now, n) {
    n = int(n); const p = scrapPrice(hourOf(now));
    if (n < 1 || n > R.SCRAP.HOLD) fail("badAction");
    if (rb.sd !== dayOf(now)) { rb.sd = dayOf(now); rb.sb = 0; }
    if (rb.sc + n > R.SCRAP.HOLD) fail("rbHold", { n: R.SCRAP.HOLD });
    if (rb.sb + n > R.SCRAP.BUY_DAY) fail("rbBuyDay", { n: R.SCRAP.BUY_DAY });
    const price = Math.ceil(n * p * (1 + R.SCRAP.SPREAD));
    if (s.dates < price) fail("notEnough");
    s.dates -= price; rb.sc += n; rb.sb += n; return price;
  }
  function scrapSell(s, rb, now, n) {
    n = int(n);
    if (n < 1 || n > rb.sc) fail("badAction");
    const got = Math.floor(n * scrapPrice(hourOf(now)) * (1 - R.SCRAP.SPREAD));
    rb.sc -= n; s.dates += got; return got;
  }
  function raid(s, rb, k, now, seed, bonus) {
    k = int(k);
    if (k < 1 || k > R.CAMPS) fail("badAction");
    if (rb.rdAt + R.RAID_CD_MS > now) fail("rbWait", { s: Math.ceil((rb.rdAt + R.RAID_CD_MS - now) / 1000) });
    if (total(rb) < 1) fail("rbNoUnits");
    const c = camp(k), rnd = mulberry(seedOf(seed + ":r:" + now))();
    const mine = Math.round(power(rb) * (1 + Math.max(0, Math.min(R.ALLY_MAX, int(bonus))) / 100) * wallMul(rb) * (0.85 + rnd * 0.3));
    rb.rdAt = now; rb.rd++;
    const win = mine >= c.power;
    // casualties: 5% of each unit type on a win, 15% on a loss (at least one lost when you have any)
    const pct = (win ? 0.05 : 0.15) * (1 - R.BUILD[1].loss * blv(rb, "hosp"));
    R.UNITS.forEach((u) => { const n = rb.u[u.id]; if (n > 0) rb.u[u.id] = Math.max(0, n - Math.max(1, Math.floor(n * pct))); });
    let d = 0;
    if (win) { d = addLoot(rb, now, Math.round(c.loot * (rushDay(now) ? R.RUSH : 1))); s.dates += d; rb.rp += 15; }
    push(rb, { t: now, k: "r", ok: win ? 1 : 0, d, p: win ? 15 : 0 });
    return { win, d, mine, camp: c.power };
  }
  function goal(s, rb, now) {
    const g = goalOf(rb, now);
    if (g.c) fail("rbGoalDone");
    if (g.w < R.GOAL.N) fail("rbGoalOpen", { n: R.GOAL.N });
    g.c = 1; s.dates += R.GOAL.D; return R.GOAL.D;
  }
  function view(rb, s, now) {
    const h = hourOf(now), market = { price: scrapPrice(h), hist: Array.from({ length: 8 }, (_, i) => scrapPrice(h - 7 + i)), hold: rb.sc, holdMax: R.SCRAP.HOLD, buyLeft: Math.max(0, R.SCRAP.BUY_DAY - (rb.sd === dayOf(now) ? rb.sb : 0)), spread: R.SCRAP.SPREAD, next: (h + 1) * 3600000 };
    const nb = (rb.n + 1) % R.BOSS_EVERY === 0;
    return { rush: rushDay(now), goal: Object.assign({ n: R.GOAL.N, d: R.GOAL.D }, { w: goalOf(rb, now).w, c: goalOf(rb, now).c }), bw: rb.bw, fac: R.FACT.map((f) => Object.assign({ id: f.id, lv: flv(rb, f.id), max: f.max, good: f.good || null, next: flv(rb, f.id) < f.max ? fcost(rb, f.id) : null }, f.good ? { rate: f.rate * flv(rb, f.id), store: f.store * flv(rb, f.id) } : {})), fq: rb.fq && rb.fq.end > now ? rb.fq : null, stock: rb.r, tax: taxOf(rb), slots: slotsOf(rb), jobs: rb.jobs, market, streak: rb.st, workLeft: Math.max(0, R.WORK.DAY_MAX - (rb.wd === dayOf(now) ? rb.wp : 0)), work: R.WORK, b: rb.b, q: rb.q && rb.q.end > now ? rb.q : null, bld: R.BUILD.map((b) => ({ id: b.id, lv: blv(rb, b.id), max: b.max, cost: bcost(rb, b.id), steel: bsteel(rb, b.id), secs: Math.round(bdur(rb, b.id) / 1000) })), u: rb.u, power: power(rb), units: total(rb), prices: R.UNITS.map((u) => ({ id: u.id, def: u.def, need: u.need || null, cost: cost(rb, u.id), sell: Math.floor(cost({ u: Object.assign({}, rb.u, { [u.id]: Math.max(0, rb.u[u.id] - 1) }) }, u.id) * R.SELL_BACK) })),
      wave: { n: rb.n + 1, boss: nb, power: Math.round(wavePower(rb.n + 1) * (nb ? R.BOSS_POW : 1)), at: (waveOf(now) + 1) * R.WAVE_MS }, shield: rb.sh > now ? rb.sh : 0, rp: rb.rp, win: rb.win, lost: rb.lost, rd: rb.rd,
      raidAt: rb.rdAt + R.RAID_CD_MS > now ? rb.rdAt + R.RAID_CD_MS : 0, camps: Array.from({ length: R.CAMPS }, (_, i) => camp(i + 1)), log: rb.log, lootLeft: Math.max(0, R.LOOT_DAY_MAX - (rb.day === dayOf(now) ? rb.loot : 0)), dates: s.dates };
  }
  root.RobotsLogic = Object.assign({}, R, { R, fresh, normalize, catchUp, build, sell, work, collect, scrapBuy, scrapSell, scrapPrice, raid, upgrade, goal, rushDay, settle, settleF, factory, fcost, flv, taxOf, slotsOf, wallMul, view, power, total, cost, camp, wavePower, waveOf, unit });
})(typeof globalThis !== "undefined" ? globalThis : this);
