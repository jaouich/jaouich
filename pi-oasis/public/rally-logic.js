// Desert Race: a stage-based desert rally. Pick a vehicle, a tactic and (maybe) a Nitro checkpoint, race five rivals over
// five checkpoints and finish in the top 3 to clear the stage. Shared by the server (which runs every race) and the app
// (which only animates the times it gets back). Free to play; Pi buys digital items (Nitro, fuel, golden parts, vehicles).
// Nothing here is a bet: there is no entry fee and nothing is paid out in Pi.
(function (root) {
  const VEHICLES = [
    { id: "jeep", e: "🚙", base: 10, price: 0, color: "#c98a4b", aff: "all" },
    { id: "buggy", e: "🏎️", base: 18, price: 1, color: "#e0b062", aff: "dune" },
    { id: "quad", e: "🏍️", base: 28, price: 5, color: "#8e5cff", aff: "sand" },
    { id: "truck", e: "🚛", base: 40, price: 15, color: "#ffc21a", aff: "rock" },
  ];
  const STATS = ["eng", "grip", "end"]; // engine, grip, endurance
  const MAX_STAT = 100;
  const TERRAINS = ["sand", "rock", "dune"];
  const TW = { sand: [0.5, 0.2, 0.3], rock: [0.2, 0.5, 0.3], dune: [0.3, 0.3, 0.4] }; // which stat matters on which terrain
  const THEMES = ["dunes", "oasis", "sunset", "canyon", "night", "salt"]; // changes every 25 stages
  const SEGS = 5; // checkpoints
  const SEG_M = 400;
  const RACERS = 6;
  const TACTICS = ["fast", "steady", "late"];
  const NITRO_GAIN = 1.12; // speed on the checkpoint where Nitro is used
  const AFF_GAIN = 1.08; // a vehicle on the terrain it likes
  const FUEL_MAX = 5, REGEN_MS = 20 * 60000, BANK_MAX = 25, ADS_PER_DAY = 3;
  const INV_MAX = 60, PARTS_MAX = 400, PART_GAIN = 2;
  const PLACE_DATES = [1, 0.6, 0.4, 0.2, 0.1, 0.05];
  const PACKS = [
    { id: "nitro", price: 0.2, nitro: 5 },
    { id: "fuel", price: 0.5, fuel: 5 },
    { id: "p5", price: 0.1, parts: 5 },
    { id: "p30", price: 0.5, parts: 30 },
    { id: "p140", price: 2, parts: 140 },
    { id: "buggy", price: 1, veh: "buggy" },
    { id: "quad", price: 5, veh: "quad" },
    { id: "truck", price: 15, veh: "truck" },
  ];
  const GIFT = { nitro: 1, parts: 2 }; // free, once a day
  const BOT_NAMES = ["sahara", "wind", "dune", "storm", "moon", "pearl", "falcon", "mirage"];
  const packById = (id) => PACKS.find((p) => p.id === id) || null;
  const vehById = (id) => VEHICLES.find((v) => v.id === id) || VEHICLES[0];
  const day = (t) => Math.floor(t / 86400000);
  const trainCost = (v) => Math.round(40 * Math.pow(1.07, v)); // dates for +1 at value v

  function mulberry32(a) {
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- stages ----------
  const levelOf = (n) => Math.min(98, Math.round(8 + 0.8 * (n - 1))); // how strong the rivals are
  function stage(n) {
    n = Math.max(1, Math.floor(n) || 1);
    const rnd = mulberry32(n * 7919 + 13);
    const terr = [];
    for (let i = 0; i < SEGS; i++) {
      let t = TERRAINS[Math.floor(rnd() * 3)];
      if (i > 0 && n > 3 && rnd() < 0.25) t = terr[i - 1]; // sometimes long stretches of the same ground
      terr.push(t);
    }
    return { n, terr, level: levelOf(n), theme: Math.floor((n - 1) / 25) % THEMES.length, len: SEGS * SEG_M };
  }
  // dates for a finishing place; the first clear of a stage pays a bonus
  const base = (n) => 80 + Math.min(n, 100);
  const reward = (n, place) => Math.round(base(n) * PLACE_DATES[place - 1]);
  const firstBonus = (n) => 100 + 2 * Math.min(n, 100);
  const starsOf = (place) => (place === 1 ? 3 : place === 2 ? 2 : place === 3 ? 1 : 0);

  // ---------- the race ----------
  const power = (v, terr) => {
    const w = TW[terr], s = v.s;
    const x = s[0] * w[0] + s[1] * w[1] + s[2] * w[2];
    const o = vehById(v.k);
    return x * (o.aff === terr ? AFF_GAIN : 1);
  };
  // Seconds for each checkpoint. rnd() in [0,1).
  function segTimes(v, st, tactic, nitroAt, rnd) {
    const end = v.s[2];
    const tired = Math.max(0, 0.1 - end * 0.0007); // how much speed is lost by the end of the stage
    const out = [];
    for (let i = 0; i < SEGS; i++) {
      let f = 1 - tired * (tactic === "steady" ? 0.4 : 1) * (i / (SEGS - 1));
      if (tactic === "fast") f *= i < 2 ? 1.05 : 0.985;
      else if (tactic === "late") f *= i < 2 ? 0.965 : 1.045;
      else f *= 1.01;
      if (i === nitroAt) f *= NITRO_GAIN;
      const speed = (14 + power(v, st.terr[i]) * 0.06) * f; // m/s
      out.push(+(SEG_M / (speed * (1 + (rnd() - 0.5) * 0.08))).toFixed(3));
    }
    return out;
  }
  // racers: [{ v:{k,s}, tactic, nitroAt, ... }] -> same list with t[], total and place
  function race(racers, st, rnd) {
    const out = racers.map((r) => { const t = segTimes(r.v, st, r.tactic, r.nitroAt === undefined ? -1 : r.nitroAt, rnd); return { ...r, t, total: +t.reduce((a, b) => a + b, 0).toFixed(3) }; });
    const order = out.map((r, i) => i).sort((a, b) => out[a].total - out[b].total);
    order.forEach((i, p) => { out[i].place = p + 1; });
    return out;
  }
  function bot(st, rnd, i) {
    const s = STATS.map(() => Math.max(5, Math.min(MAX_STAT, Math.round(st.level * (0.85 + rnd() * 0.3)))));
    const k = VEHICLES[Math.floor(rnd() * VEHICLES.length)].id;
    return { v: { k, s }, tactic: TACTICS[Math.floor(rnd() * 3)], nitroAt: -1, bot: BOT_NAMES[(i + Math.floor(rnd() * 8)) % BOT_NAMES.length] };
  }
  // Five computer rivals for a stage, drawn from rnd
  const rivals = (st, rnd) => Array.from({ length: RACERS - 1 }, (_, i) => bot(st, rnd, i));

  // ---------- player data ----------
  const newVeh = (k) => ({ k, s: [vehById(k).base, vehById(k).base, vehById(k).base], w: 0, r: 0 });
  const fresh = (now) => ({ v: 1, veh: [newVeh("jeep")], act: 0, fuel: FUEL_MAX, at: now, bank: 0, parts: 0, nitro: 1, cl: 0, sr: "", day: day(now), ads: 0, gift: 0, races: 0, wk: 0 });
  function norm(d, now) {
    if (!d || typeof d !== "object" || !Array.isArray(d.veh) || !d.veh.length) d = fresh(now);
    const seen = {};
    d.veh = d.veh.filter((x) => x && VEHICLES.some((o) => o.id === x.k) && !seen[x.k] && (seen[x.k] = 1)).slice(0, VEHICLES.length);
    if (!d.veh.length) d.veh = [newVeh("jeep")];
    for (const x of d.veh) {
      const b = vehById(x.k).base;
      x.s = (Array.isArray(x.s) ? x.s : []).concat([b, b, b]).slice(0, 3).map((n) => Math.max(b, Math.min(MAX_STAT, Math.floor(n) || b)));
      x.w = Math.max(0, Math.floor(x.w) || 0); x.r = Math.max(0, Math.floor(x.r) || 0);
    }
    if (!(d.act >= 0 && d.act < d.veh.length)) d.act = 0;
    d.nitro = Math.max(0, Math.min(INV_MAX, Math.floor(d.nitro) || 0));
    d.parts = Math.max(0, Math.min(PARTS_MAX, Math.floor(d.parts) || 0));
    d.bank = Math.max(0, Math.min(BANK_MAX, Math.floor(d.bank) || 0));
    d.cl = Math.max(0, Math.floor(d.cl) || 0);
    d.sr = typeof d.sr === "string" ? d.sr.replace(/[^0-3]/g, "").slice(0, d.cl) : "";
    while (d.sr.length < d.cl) d.sr += "1";
    d.fuel = Math.max(0, Math.min(FUEL_MAX, Math.floor(d.fuel) || 0));
    if (!(d.at > 0) || d.at > now) d.at = now;
    if (d.fuel >= FUEL_MAX) d.at = now;
    else { const k = Math.floor((now - d.at) / REGEN_MS); if (k > 0) { d.fuel = Math.min(FUEL_MAX, d.fuel + k); d.at = d.fuel >= FUEL_MAX ? now : d.at + k * REGEN_MS; } }
    if (d.day !== day(now)) { d.day = day(now); d.ads = 0; d.gift = 0; }
    d.ads = Math.max(0, Math.floor(d.ads) || 0); d.gift = d.gift ? 1 : 0;
    d.races = Math.max(0, Math.floor(d.races) || 0); d.wk = Math.max(0, Math.floor(d.wk) || 0);
    return d;
  }
  const canRace = (d) => d.fuel + d.bank > 0;
  function spendFuel(d) { if (d.fuel > 0) d.fuel--; else if (d.bank > 0) d.bank--; }
  const vpower = (v) => Math.round((v.s[0] + v.s[1] + v.s[2]) / 3);

  root.RallyLogic = { VEHICLES, STATS, MAX_STAT, TERRAINS, TW, THEMES, SEGS, SEG_M, RACERS, TACTICS, NITRO_GAIN, AFF_GAIN, FUEL_MAX, REGEN_MS, BANK_MAX, ADS_PER_DAY,
    INV_MAX, PARTS_MAX, PART_GAIN, PLACE_DATES, PACKS, GIFT, BOT_NAMES, packById, vehById, trainCost, levelOf, stage, base, reward, firstBonus, starsOf,
    power, segTimes, race, bot, rivals, newVeh, fresh, norm, canRace, spendFuel, vpower, day, mulberry32 };
})(typeof globalThis !== "undefined" ? globalThis : this);
