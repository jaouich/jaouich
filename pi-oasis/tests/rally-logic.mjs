// Desert Race logic (no server needed): stages are deterministic, stats and terrain matter, the economy can be played through.
import "../public/rally-logic.js";
const R = globalThis.RallyLogic;
let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? "PASS  " : "FAIL  ") + m); c ? pass++ : fail++; };
const seeded = (a) => R.mulberry32(a);

// stages
let det = true, okT = true;
for (let n = 1; n <= 300; n++) {
  const a = R.stage(n), b = R.stage(n);
  if (JSON.stringify(a) !== JSON.stringify(b)) det = false;
  if (a.terr.length !== R.SEGS || a.terr.some((t) => !R.TERRAINS.includes(t)) || a.level < 8 || a.level > 98) okT = false;
}
ok(det && okT, "stages 1-300: same every time, 5 checkpoints, rival level 8-98");
ok(R.stage(1).level < R.stage(50).level && R.stage(50).level < R.stage(100).level, "later stages have stronger rivals");
ok(R.stage(1).theme === 0 && R.stage(26).theme === 1 && R.stage(151).theme === 0, "a new desert theme every 25 stages");

// stats and terrain
const mk = (k, s) => ({ k, s });
const st = { terr: ["sand", "sand", "sand", "sand", "sand"], level: 20 };
const tot = (v, tactic, nitroAt, seed) => R.segTimes(v, st, tactic, nitroAt, seeded(seed)).reduce((a, b) => a + b, 0);
ok(tot(mk("jeep", [50, 50, 50]), "steady", -1, 1) < tot(mk("jeep", [30, 30, 30]), "steady", -1, 1), "higher stats finish faster");
ok(tot(mk("jeep", [40, 40, 40]), "steady", 2, 1) < tot(mk("jeep", [40, 40, 40]), "steady", -1, 1), "Nitro makes a checkpoint faster");
ok(tot(mk("quad", [40, 40, 40]), "steady", -1, 1) < tot(mk("jeep", [40, 40, 40]), "steady", -1, 1), "a quad is faster than a jeep on sand with the same stats");
const rockSt = { terr: ["rock", "rock", "rock", "rock", "rock"], level: 20 };
const tr = (k) => R.segTimes(mk(k, [40, 40, 40]), rockSt, "steady", -1, seeded(3)).reduce((a, b) => a + b, 0);
ok(tr("truck") < tr("quad"), "the rally truck beats the quad on rock");
const sandEng = R.power(mk("jeep", [60, 20, 40]), "sand"), rockEng = R.power(mk("jeep", [60, 20, 40]), "rock");
ok(sandEng > rockEng, "engine matters more on sand, grip on rock");

// race
const racers = [{ v: mk("jeep", [30, 30, 30]), tactic: "steady", nitroAt: -1, me: true }, ...R.rivals({ level: 30 }, seeded(5))];
const res = R.race(racers, R.stage(5), seeded(9));
const places = res.map((r) => r.place).sort().join("");
ok(res.length === 6 && places === "123456" && res.every((r) => r.t.length === 5 && r.total > 0), "a race has 6 racers, 5 checkpoint times each and every place once");

// a better vehicle wins more often (2000 seeded races)
let wins = { strong: 0, weak: 0 };
for (let i = 0; i < 2000; i++) {
  const rnd = seeded(1000 + i);
  const r = R.race([{ v: mk("jeep", [45, 45, 45]), tactic: "steady", nitroAt: -1, id: "strong" }, { v: mk("jeep", [35, 35, 35]), tactic: "steady", nitroAt: -1, id: "weak" }], R.stage(7), rnd);
  wins[r.find((x) => x.place === 1).id]++;
}
ok(wins.strong > wins.weak * 3, `stronger vehicle wins much more often (${wins.strong} vs ${wins.weak})`);

// a tactic can win: the best tactic depends on the vehicle (endurance low -> steady helps a tired jeep)
const tired = mk("jeep", [60, 60, 10]);
const sT = tot(tired, "steady", -1, 4), fT = tot(tired, "fast", -1, 4);
ok(Math.abs(sT - fT) / sT > 0.002, "tactics change the time");

// player data
const d = R.fresh(1000);
ok(d.veh.length === 1 && d.veh[0].k === "jeep" && d.fuel === R.FUEL_MAX && d.nitro === 1, "a new player has a jeep, 5 fuel and 1 Nitro");
const bad = R.norm({ veh: [{ k: "jeep", s: [999, -5, "x"] }, { k: "jeep", s: [1, 1, 1] }, { k: "ufo", s: [1, 1, 1] }, { k: "truck", s: [1, 1, 1] }], act: 9, nitro: 999, parts: 99999, bank: 99, cl: 3, sr: "q9", fuel: 99 }, 5000);
ok(bad.veh.length === 2 && bad.veh[0].s[0] === 100 && bad.veh[0].s[1] === 10 && bad.veh[1].k === "truck" && bad.veh[1].s[0] === 40, "bad saved data is cleaned (unknown vehicles, duplicates, stats, minimum = base)");
ok(bad.act === 0 && bad.nitro === 60 && bad.parts === 400 && bad.bank === 25 && bad.fuel === 5 && bad.sr.length === 3, "caps and stars cleaned");
const f = R.norm({ ...R.fresh(0), fuel: 0, at: 1 }, 3 * R.REGEN_MS + 6);
ok(f.fuel === 3, "one fuel comes back every 20 minutes");
const f2 = R.norm({ ...R.fresh(0), fuel: 2, at: 100 }, 1);
ok(f2.at === 1 && f2.fuel === 2, "a clock in the future is pulled back");
const d3 = R.fresh(0); d3.fuel = 0; d3.bank = 2;
R.spendFuel(d3);
ok(d3.bank === 1 && R.canRace(d3), "bought fuel is used when the tank is empty");

// prices and rewards
ok(R.reward(1, 1) === 81 && R.reward(1, 3) === 32 && R.reward(500, 1) === 180 && R.reward(1, 6) === 4, "dates by place");
ok(R.firstBonus(1) === 102 && R.firstBonus(500) === 300, "first-clear bonus");
ok(R.starsOf(1) === 3 && R.starsOf(3) === 1 && R.starsOf(4) === 0, "top 3 clears, 1st is 3 stars");
ok(["nitro", "fuel", "p5", "p30", "p140", "buggy", "quad", "truck"].every((id) => R.packById(id)) && !R.packById("x"), "all packs exist");

// the economy can be played: a player who trains with all the dates keeps clearing stages without the owner paying anything
function career(seed, minutes) {
  const rnd = seeded(seed), d = R.fresh(0);
  let now = 0, races = 0;
  while (now < minutes * 60000) {
    R.norm(d, now);
    if (!R.canRace(d)) { now += 5 * 60000; continue; }
    const n = Math.min(d.cl + 1, d.cl + 1), stg = R.stage(n), v = d.veh[d.act];
    // best tactic: simulate a few
    const mine = { v, tactic: "steady", nitroAt: -1, me: true };
    const out = R.race([mine, ...R.rivals(stg, rnd)], stg, rnd);
    const place = out.find((x) => x.me).place;
    R.spendFuel(d); races++;
    let dates = R.reward(n, place);
    if (place <= 3) { d.cl = n; d.sr += String(R.starsOf(place)); dates += R.firstBonus(n); }
    // spend all dates on the cheapest stat
    let pool = dates + (d.pool || 0);
    for (;;) {
      const i = v.s.indexOf(Math.min(...v.s)), c = R.trainCost(v.s[i]);
      if (pool < c || v.s[i] >= R.MAX_STAT) break;
      pool -= c; v.s[i]++;
    }
    d.pool = pool;
    now += 90 * 60000; // a regular player races about 16 times a day
  }
  return { cl: d.cl, races, stats: d.veh[0].s };
}
const c1 = career(1, 24 * 60); // one day of playing
ok(c1.cl >= 5, `one day of regular play clears at least 5 stages (${c1.cl} cleared, ${c1.races} races, stats ${c1.stats})`);
const c2 = career(2, 10 * 24 * 60);
ok(c2.cl > c1.cl && c2.cl < 120, `ten days keep going but stage 120 is not reached for free (${c2.cl} cleared)`);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
