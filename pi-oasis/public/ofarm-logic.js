// Pi Oasis - Farm. Build. Play.: pure rules (levels, crops, missions, Pi shop items). No server, no randomness that matters.
// The server uses the same prices (checkPaymentInner) and keeps the purchases; the browser keeps coins, XP and plots.
(function (root) {
  const MAX_LEVEL = 10;
  const LV_XP = [0, 40, 100, 180, 280, 400, 550, 730, 940, 1200]; // XP needed to REACH level 1..10
  const levelOf = (xp) => { let l = 1; for (let i = 1; i < LV_XP.length; i++) if (xp >= LV_XP[i]) l = i + 1; return Math.min(MAX_LEVEL, l); };
  const levelBar = (xp) => { const l = levelOf(xp); if (l >= MAX_LEVEL) return { level: l, cur: 1, need: 1, pct: 100 }; const a = LV_XP[l - 1], b = LV_XP[l]; return { level: l, cur: xp - a, need: b - a, pct: Math.floor(((xp - a) / (b - a)) * 100) }; };
  const levelReward = (l) => 20 * l; // coins for reaching level l

  const BASE_PLOTS = 12, FIELD_PLOTS = 3;
  const GROW_MS = 14000;            // seed to ripe
  const PLANT_COST = 2, HARVEST_COINS = 10, DELIVER_COINS = 6;
  const XP_PLANT = 2, XP_HARVEST = 10, XP_DELIVER = 3;
  const START_COINS = 50, COINS_MAX = 5e6, XP_MAX = 1e6;

  // Shop prices as the owner chose them (0.1 to 0.5 Pi). `max` = how many a player can own.
  const PACKS = [
    { id: "palm", name: "Extra Palm", price: 0.1, max: 3, desc: "+10% harvest coins for each palm" },
    { id: "fountain", name: "Golden Fountain", price: 0.5, max: 1, desc: "+50% coins for every crate delivered" },
    { id: "camel", name: "Fast Camel", price: 0.3, max: 1, desc: "Faster trips and 2 crates at once" },
    { id: "field", name: "Extra Field", price: 0.2, max: 1, desc: "+3 plots to grow crops" },
    { id: "lantern", name: "Night Lanterns", price: 0.15, max: 1, desc: "Lights the road and gives +25% XP at night" },
  ];
  const packById = (id) => PACKS.find((p) => p.id === id) || null;
  const freeBuys = () => ({ palm: 0, fountain: 0, camel: 0, field: 0, lantern: 0 });
  function normBuys(b) {
    const o = freeBuys(); b = b && typeof b === "object" ? b : {};
    for (const p of PACKS) o[p.id] = Math.max(0, Math.min(p.max, Math.floor(Number(b[p.id]) || 0)));
    return o;
  }
  const packCheck = (buys, pk) => (buys[pk.id] >= pk.max ? (pk.max > 1 ? "ofMax" : "ofOwned") : "");
  const packApply = (buys, pk) => { const o = normBuys(buys); o[pk.id] = Math.min(pk.max, o[pk.id] + 1); return o; };
  const plotCount = (buys) => BASE_PLOTS + (buys.field ? FIELD_PLOTS : 0);
  const harvestCoins = (buys) => Math.round(HARVEST_COINS * (1 + 0.1 * buys.palm));
  const deliverCoins = (buys) => Math.round(DELIVER_COINS * (buys.fountain ? 1.5 : 1));
  const xpGain = (base, buys, night) => Math.round(base * (night && buys.lantern ? 1.25 : 1));
  const camelCarry = (buys) => (buys.camel ? 2 : 1);
  const tripMs = (buys) => (buys.camel ? 4200 : 7600);

  // Missions: progress counters pl (planted), ha (harvested), de (delivered) and the level
  const MISSIONS = [
    { id: "m1", txt: "Plant 5 seeds", k: "pl", n: 5, coins: 20 },
    { id: "m2", txt: "Harvest 5 crops", k: "ha", n: 5, coins: 30 },
    { id: "m3", txt: "Deliver 5 crates to the fountain", k: "de", n: 5, coins: 40 },
    { id: "m4", txt: "Reach Level 3", k: "lv", n: 3, coins: 60 },
    { id: "m5", txt: "Harvest 25 crops", k: "ha", n: 25, coins: 100 },
    { id: "m6", txt: "Deliver 20 crates", k: "de", n: 20, coins: 120 },
    { id: "m7", txt: "Reach Level 6", k: "lv", n: 6, coins: 150 },
    { id: "m8", txt: "Reach Level 10", k: "lv", n: 10, coins: 400 },
  ];
  const missionProg = (m, st) => Math.min(m.n, m.k === "lv" ? levelOf(st.xp) : st.mp[m.k] || 0);

  const fresh = () => ({ coins: START_COINS, xp: 0, plots: new Array(BASE_PLOTS + FIELD_PLOTS).fill(0), cq: 0, mp: { pl: 0, ha: 0, de: 0 }, mc: [], at: 0 });
  // Safe shape for anything read from storage or the network
  function norm(s) {
    const f = fresh(); s = s && typeof s === "object" ? s : {};
    const n = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
    f.coins = s.coins === undefined ? START_COINS : n(s.coins, COINS_MAX); f.xp = n(s.xp, XP_MAX); f.cq = n(s.cq, 50); f.at = n(s.at, 9e15);
    if (Array.isArray(s.plots)) for (let i = 0; i < f.plots.length; i++) f.plots[i] = n(s.plots[i], 9e15);
    const mp = s.mp && typeof s.mp === "object" ? s.mp : {}; f.mp = { pl: n(mp.pl, 1e7), ha: n(mp.ha, 1e7), de: n(mp.de, 1e7) };
    f.mc = Array.isArray(s.mc) ? MISSIONS.map((m) => m.id).filter((id) => s.mc.includes(id)) : [];
    return f;
  }
  const api = { MAX_LEVEL, LV_XP, levelOf, levelBar, levelReward, BASE_PLOTS, FIELD_PLOTS, GROW_MS, PLANT_COST, HARVEST_COINS, DELIVER_COINS, XP_PLANT, XP_HARVEST, XP_DELIVER, START_COINS, COINS_MAX, XP_MAX, PACKS, packById, freeBuys, normBuys, packCheck, packApply, plotCount, harvestCoins, deliverCoins, xpGain, camelCarry, tripMs, MISSIONS, missionProg, fresh, norm };
  root.OFarmLogic = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
