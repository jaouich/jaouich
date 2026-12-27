// Pizza Rush: shared game rules (used by the Worker, which is the authority, and by the offline demo).
export const DAY = 86400000, WEEK = 7 * DAY;
export const weekId = (t) => Math.floor((t - 4 * DAY) / WEEK); // weeks start on Monday 00:00 UTC
export const weekEnd = (id) => (id + 1) * WEEK + 4 * DAY;
export const dayId = (t) => Math.floor(t / DAY);

export const BASE = { ENERGY: 100, REGEN_MS: 4000, GOLDEN_EVERY: 10, GOLDEN: 3, TAP_CRYSTALS: 2, FREE_CAP_H: 8, SUB_CAP_H: 24, DAILY_FREE: 20, PICK_MAX: 30, HUSKY_MAX: 50, MAX_TAPS_PER_SEC: 15, MAX_BATCH: 60, QUEUE_CAP: 8, ARRIVE_MS: 3000, START_QUEUE: 4 };
export const TIERS = {
  BRONZE:   { price: 1,  pts: 1.15, energy: 0, seats: 0, golden: 3, husky: 1, daily: 50,   refills: 1, shield: false, priority: false },
  SILVER:   { price: 3,  pts: 1.40, energy: 50, seats: 2, golden: 4, husky: 1, daily: 150,  refills: 1, shield: false, priority: false },
  GOLD:     { price: 7,  pts: 1.90, energy: 120, seats: 4, golden: 5, husky: 2, daily: 400,  refills: 1, shield: true,  priority: false },
  PLATINUM: { price: 15, pts: 2.80, energy: 300, seats: 6, golden: 6, husky: 3, daily: 1000, refills: 3, shield: true,  priority: true },
};
export const TIER_ORDER = ["BRONZE", "SILVER", "GOLD", "PLATINUM"];
export const SUB_DAYS = 30;
export const HUSKIES = { Helper: { price: 1, rate: 50 }, Cook: { price: 3, rate: 180 }, Chef: { price: 7, rate: 500 }, Pizzaiolo: { price: 15, rate: 1200 }, Master: { price: 30, rate: 3000 } }; // staff cards (internal name: huskies)
// Treasury = 10% of the Pi players paid that week. The shares below are exactly the ones in the README; they add up to 85%,
// the remaining 15% is NOT paid out (kept as reserve), see RESERVE_PCT.
export const TREASURY_PCT = 0.10;
export const SHARES = (() => { const a = []; const put = (from, to, p) => { for (let r = from; r <= to; r++) a[r - 1] = p; }; put(1, 1, 0.20); put(2, 2, 0.12); put(3, 3, 0.08); put(4, 5, 0.05); put(6, 10, 0.03); put(11, 20, 0.015); put(21, 30, 0.005); return a; })();
export const TOP_N = 30;
export const RESERVE_PCT = Math.round((1 - SHARES.reduce((s, x) => s + x, 0)) * 1000) / 1000;
export const MIN_WITHDRAW = 1;
export const floor4 = (x) => Math.floor(x * 1e4 + 1e-9) / 1e4;
export const prizeFor = (rank, treasury) => (rank >= 1 && rank <= TOP_N ? floor4(treasury * TREASURY_SHARE(rank)) : 0);
function TREASURY_SHARE(rank) { return SHARES[rank - 1] || 0; }

export const newState = (now = 0) => ({ q: BASE.START_QUEUE, qAt: now, pts: 0, crystals: 0, energy: BASE.ENERGY, eAt: now, taps: 0, tapAt: 0, pick: 0, huskies: {}, tier: null, subUntil: 0, collectAt: now, dailyDay: -1, streak: 0, refillDay: -1, refillN: 0, spent: 0 });
export const activeTier = (s, now) => (s.tier && s.subUntil > now && TIERS[s.tier] ? s.tier : null);
export const tierOf = (s, now) => { const t = activeTier(s, now); return t ? TIERS[t] : null; };
export const maxEnergy = (s, now) => BASE.ENERGY + (tierOf(s, now)?.energy || 0);
export const baseTap = (s) => 1 + (s.pick | 0);
export const ptsMult = (s, now) => tierOf(s, now)?.pts || 1;
export const goldenMult = (s, now) => tierOf(s, now)?.golden || BASE.GOLDEN;
export const crystalsPerHour = (s, now) => { const m = tierOf(s, now)?.husky || 1; let r = 0; for (const [k, n] of Object.entries(s.huskies || {})) r += (HUSKIES[k]?.rate || 0) * (n | 0); return Math.round(r * m); };
export const pickCost = (lvl) => Math.floor(100 * Math.pow(1.6, lvl));
const r2 = (x) => Math.round(x * 100) / 100;

export const queueCap = (s, now) => BASE.QUEUE_CAP + (tierOf(s, now)?.seats || 0);
// Customers waiting: a new one arrives every 3 s while there is room; serving a pizza takes one away.
export function queueNow(s, now) {
  const cap = queueCap(s, now); s.q = Math.min(Math.max(0, s.q | 0), cap);
  if (s.q >= cap || !s.qAt) { s.qAt = now; return s; }
  const add = Math.floor((now - s.qAt) / BASE.ARRIVE_MS);
  if (add > 0) { s.q = Math.min(cap, s.q + add); s.qAt = s.q >= cap ? now : s.qAt + add * BASE.ARRIVE_MS; }
  return s;
}
// Energy now (regenerates 1 per 4 s while below the maximum)
export function regen(s, now) {
  const max = maxEnergy(s, now);
  if (s.energy >= max) { s.energy = Math.min(s.energy, max); s.eAt = now; return s; }
  const add = Math.floor((now - s.eAt) / BASE.REGEN_MS);
  if (add > 0) { s.energy = Math.min(max, s.energy + add); s.eAt = s.energy >= max ? now : s.eAt + add * BASE.REGEN_MS; }
  return s;
}
// n taps. Returns {gain, crystals, taps, golden, refused}. Mutates s.
export function tap(s, n, now) {
  regen(s, now); queueNow(s, now);
  n = Math.max(0, Math.min(BASE.MAX_BATCH, n | 0));
  const since = s.tapAt ? Math.max(0, now - s.tapAt) : 5000;
  const allowed = Math.floor(Math.min(since, 5000) / 1000 * BASE.MAX_TAPS_PER_SEC) + 3; // a human can't tap faster than this
  const k = Math.min(n, allowed, Math.floor(s.energy), s.q | 0);
  if (k <= 0) return { gain: 0, crystals: 0, taps: 0, golden: 0, refused: n > 0 };
  const per = baseTap(s) * ptsMult(s, now), gm = goldenMult(s, now);
  let gain = 0, golden = 0;
  for (let i = 0; i < k; i++) { s.taps++; let g = per; if (s.taps % BASE.GOLDEN_EVERY === 0) { g *= gm; golden++; } gain += g; }
  gain = r2(gain);
  const cr = k * BASE.TAP_CRYSTALS;
  s.pts = r2(s.pts + gain); s.crystals += cr; s.q -= k; s.energy -= k; if (s.energy < maxEnergy(s, now) && s.eAt > now) s.eAt = now; s.tapAt = now;
  if (s.energy + k >= maxEnergy(s, now)) s.eAt = now; // regeneration clock starts when we leave the full state
  return { gain, crystals: cr, taps: k, golden, refused: k < n };
}
export const pending = (s, now) => { const cap = (tierOf(s, now) ? BASE.SUB_CAP_H : BASE.FREE_CAP_H) * 3600000; return Math.floor(crystalsPerHour(s, now) * Math.min(Math.max(0, now - s.collectAt), cap) / 3600000); };
export function collect(s, now) { const c = pending(s, now); s.crystals += c; s.collectAt = now; return c; }
export function daily(s, now) {
  const d = dayId(now); if (s.dailyDay === d) return { ok: false, error: "dailyDone" };
  const t = tierOf(s, now);
  if (s.dailyDay === d - 1) s.streak++; else if (s.dailyDay === d - 2 && t?.shield && !s.shieldUsedDay) { s.streak++; s.shieldUsedDay = d; } else s.streak = 1;
  const c = BASE.DAILY_FREE + (t?.daily || 0); s.crystals += c; s.dailyDay = d; return { ok: true, crystals: c, streak: s.streak };
}
export function refill(s, now) {
  const d = dayId(now); if (s.refillDay !== d) { s.refillDay = d; s.refillN = 0; }
  const lim = tierOf(s, now)?.refills || 1; if (s.refillN >= lim) return { ok: false, error: "refillDone" };
  regen(s, now); if (s.energy >= maxEnergy(s, now)) return { ok: false, error: "energyFull" };
  s.energy = maxEnergy(s, now); s.eAt = now; s.refillN++; return { ok: true };
}
export function upgradePick(s) { const lvl = s.pick | 0; if (lvl >= BASE.PICK_MAX) return { ok: false, error: "maxLevel" }; const c = pickCost(lvl); if (s.crystals < c) return { ok: false, error: "needCrystals" }; s.crystals -= c; s.pick = lvl + 1; return { ok: true, cost: c }; }
// What a verified payment grants. Returns false when the item is unknown or not allowed.
export function priceOf(item) { const [k, id] = String(item).split(":"); if (k === "sub" && TIERS[id]) return TIERS[id].price; if (k === "husky" && HUSKIES[id]) return HUSKIES[id].price; return null; }
export function canBuy(s, item, now) {
  const [k, id] = String(item).split(":");
  if (k === "sub") { const cur = activeTier(s, now); if (cur && TIER_ORDER.indexOf(id) < TIER_ORDER.indexOf(cur)) return "lowerTier"; return null; }
  if (k === "husky") { if ((s.huskies[id] | 0) >= BASE.HUSKY_MAX) return "maxCards"; return null; }
  return "badItem";
}
export function grant(s, item, now) {
  const [k, id] = String(item).split(":");
  if (k === "sub") { collect(s, now); const cur = activeTier(s, now); const start = cur === id ? s.subUntil : now; s.tier = id; s.subUntil = start + SUB_DAYS * DAY; return true; }
  if (k === "husky") { collect(s, now); s.huskies[id] = (s.huskies[id] | 0) + 1; return true; }
  return false;
}
export const isWallet = (w) => typeof w === "string" && /^G[A-Z2-7]{55}$/.test(w);
export const isTx = (t) => typeof t === "string" && /^[0-9a-f]{64}$/.test(t);
export const shortAddr = (a) => (a ? a.slice(0, 4) + "…" + a.slice(-6) : "");

// What the client is shown (never the raw state)
export function view(s, now) {
  regen(s, now); queueNow(s, now);
  const t = activeTier(s, now);
  return { q: s.q, qCap: queueCap(s, now), qAt: s.qAt, pts: s.pts, crystals: s.crystals, energy: s.energy, maxEnergy: maxEnergy(s, now), eAt: s.eAt, taps: s.taps, pick: s.pick, pickCost: s.pick >= BASE.PICK_MAX ? null : pickCost(s.pick), perTap: Math.round(baseTap(s) * ptsMult(s, now) * 100) / 100, golden: goldenMult(s, now), huskies: s.huskies, perHour: crystalsPerHour(s, now), pending: pending(s, now), tier: t, subUntil: t ? s.subUntil : 0, streak: s.streak, dailyReady: s.dailyDay !== dayId(now), refillsLeft: Math.max(0, (tierOf(s, now)?.refills || 1) - (s.refillDay === dayId(now) ? s.refillN : 0)), now };
}
