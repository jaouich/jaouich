// Ocean Kingdom: shared game rules (used by the Worker, which is the authority, and by the offline demo).
// All numbers a game owner may want to change are in BASE, TIERS, CREATURES and the treasury block below.
export const DAY = 86400000, WEEK = 7 * DAY;
export const weekId = (t) => Math.floor((t - 4 * DAY) / WEEK); // weeks start on Monday 00:00 UTC
export const weekEnd = (id) => (id + 1) * WEEK + 4 * DAY;
export const dayId = (t) => Math.floor(t / DAY);

export const BASE = { ENERGY: 100, ENERGY_PER_LEVEL: 10, REGEN_MS: 4000, GOLDEN_EVERY: 10, GOLDEN: 3, TAP_PEARLS: 2, FREE_CAP_H: 8, SUB_CAP_H: 24, DAILY_FREE: 20, COLL_MAX: 25, CREATURE_MAX: 50, MAX_TAPS_PER_SEC: 15, MAX_BATCH: 60, COLL_BASE: 50, COLL_GROWTH: 1.85 };
export const TIERS = {
  CORAL:   { price: 1,  pts: 1.15, energy: 0,   golden: 3, creature: 1, daily: 50,   refills: 1, shield: false, priority: false },
  LAGOON:   { price: 3,  pts: 1.40, energy: 50,  golden: 4, creature: 1, daily: 150,  refills: 1, shield: false, priority: false },
  ABYSS:   { price: 7,  pts: 1.90, energy: 120, golden: 5, creature: 2, daily: 400,  refills: 1, shield: true,  priority: false },
  ROYAL: { price: 15, pts: 2.80, energy: 300, golden: 6, creature: 3, daily: 1000, refills: 3, shield: true,  priority: true },
};
export const TIER_ORDER = ["CORAL", "LAGOON", "ABYSS", "ROYAL"];
export const SUB_DAYS = 30;
export const CREATURES = { Clownfish: { price: 1, rate: 50 }, Octopus: { price: 3, rate: 180 }, "Sea Turtle": { price: 7, rate: 500 }, Dolphin: { price: 15, rate: 1200 }, Shark: { price: 30, rate: 3000 } };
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

export const newState = (now = 0) => ({ pts: 0, pearls: 0, energy: BASE.ENERGY, eAt: now, taps: 0, tapAt: 0, coll: 0, creatures: {}, tier: null, subUntil: 0, collectAt: now, dailyDay: -1, streak: 0, refillDay: -1, refillN: 0, spent: 0 });
export const activeTier = (s, now) => (s.tier && s.subUntil > now && TIERS[s.tier] ? s.tier : null);
export const tierOf = (s, now) => { const t = activeTier(s, now); return t ? TIERS[t] : null; };
export const maxEnergy = (s, now) => BASE.ENERGY + BASE.ENERGY_PER_LEVEL * (s.coll | 0) + (tierOf(s, now)?.energy || 0);
export const baseTap = (s) => 1 + (s.coll | 0);
export const ptsMult = (s, now) => tierOf(s, now)?.pts || 1;
export const goldenMult = (s, now) => tierOf(s, now)?.golden || BASE.GOLDEN;
export const pearlsPerHour = (s, now) => { const m = tierOf(s, now)?.creature || 1; let r = 0; for (const [k, n] of Object.entries(s.creatures || {})) r += (CREATURES[k]?.rate || 0) * (n | 0); return Math.round(r * m); };
export const collCost = (lvl) => Math.floor(BASE.COLL_BASE * Math.pow(BASE.COLL_GROWTH, lvl)); // from the Ocean Kingdom prototype: 50 x 1.85^level
const r2 = (x) => Math.round(x * 100) / 100;

// Energy now (regenerates 1 per 4 s while below the maximum)
export function regen(s, now) {
  const max = maxEnergy(s, now);
  if (s.energy >= max) { s.energy = Math.min(s.energy, max); s.eAt = now; return s; }
  const add = Math.floor((now - s.eAt) / BASE.REGEN_MS);
  if (add > 0) { s.energy = Math.min(max, s.energy + add); s.eAt = s.energy >= max ? now : s.eAt + add * BASE.REGEN_MS; }
  return s;
}
// n taps. Returns {gain, pearls, taps, golden, refused}. Mutates s.
export function tap(s, n, now) {
  regen(s, now);
  n = Math.max(0, Math.min(BASE.MAX_BATCH, n | 0));
  const since = s.tapAt ? Math.max(0, now - s.tapAt) : 5000;
  const allowed = Math.floor(Math.min(since, 5000) / 1000 * BASE.MAX_TAPS_PER_SEC) + 3; // a human can't tap faster than this
  const k = Math.min(n, allowed, Math.floor(s.energy));
  if (k <= 0) return { gain: 0, pearls: 0, taps: 0, golden: 0, refused: n > 0 };
  const per = baseTap(s) * ptsMult(s, now), gm = goldenMult(s, now);
  let gain = 0, golden = 0;
  for (let i = 0; i < k; i++) { s.taps++; let g = per; if (s.taps % BASE.GOLDEN_EVERY === 0) { g *= gm; golden++; } gain += g; }
  gain = r2(gain);
  const cr = k * BASE.TAP_PEARLS;
  s.pts = r2(s.pts + gain); s.pearls += cr; s.energy -= k; if (s.energy < maxEnergy(s, now) && s.eAt > now) s.eAt = now; s.tapAt = now;
  if (s.energy + k >= maxEnergy(s, now)) s.eAt = now; // regeneration clock starts when we leave the full state
  return { gain, pearls: cr, taps: k, golden, refused: k < n };
}
export const pending = (s, now) => { const cap = (tierOf(s, now) ? BASE.SUB_CAP_H : BASE.FREE_CAP_H) * 3600000; return Math.floor(pearlsPerHour(s, now) * Math.min(Math.max(0, now - s.collectAt), cap) / 3600000); };
export function collect(s, now) { const c = pending(s, now); s.pearls += c; s.collectAt = now; return c; }
export function daily(s, now) {
  const d = dayId(now); if (s.dailyDay === d) return { ok: false, error: "dailyDone" };
  const t = tierOf(s, now);
  if (s.dailyDay === d - 1) s.streak++; else if (s.dailyDay === d - 2 && t?.shield && !s.shieldUsedDay) { s.streak++; s.shieldUsedDay = d; } else s.streak = 1;
  const c = BASE.DAILY_FREE + (t?.daily || 0); s.pearls += c; s.dailyDay = d; return { ok: true, pearls: c, streak: s.streak };
}
export function refill(s, now) {
  const d = dayId(now); if (s.refillDay !== d) { s.refillDay = d; s.refillN = 0; }
  const lim = tierOf(s, now)?.refills || 1; if (s.refillN >= lim) return { ok: false, error: "refillDone" };
  regen(s, now); if (s.energy >= maxEnergy(s, now)) return { ok: false, error: "energyFull" };
  s.energy = maxEnergy(s, now); s.eAt = now; s.refillN++; return { ok: true };
}
export function upgradeColl(s) { const lvl = s.coll | 0; if (lvl >= BASE.COLL_MAX) return { ok: false, error: "maxLevel" }; const c = collCost(lvl); if (s.pearls < c) return { ok: false, error: "needPearls" }; s.pearls -= c; s.coll = lvl + 1; return { ok: true, cost: c }; }
// What a verified payment grants. Returns false when the item is unknown or not allowed.
export function priceOf(item) { const [k, id] = String(item).split(":"); if (k === "sub" && TIERS[id]) return TIERS[id].price; if (k === "creature" && CREATURES[id]) return CREATURES[id].price; return null; }
export function canBuy(s, item, now) {
  const [k, id] = String(item).split(":");
  if (k === "sub") { const cur = activeTier(s, now); if (cur && TIER_ORDER.indexOf(id) < TIER_ORDER.indexOf(cur)) return "lowerTier"; return null; }
  if (k === "creature") { if ((s.creatures[id] | 0) >= BASE.CREATURE_MAX) return "maxCards"; return null; }
  return "badItem";
}
export function grant(s, item, now) {
  const [k, id] = String(item).split(":");
  if (k === "sub") { collect(s, now); const cur = activeTier(s, now); const start = cur === id ? s.subUntil : now; s.tier = id; s.subUntil = start + SUB_DAYS * DAY; return true; }
  if (k === "creature") { collect(s, now); s.creatures[id] = (s.creatures[id] | 0) + 1; return true; }
  return false;
}
export const isWallet = (w) => typeof w === "string" && /^G[A-Z2-7]{55}$/.test(w);
export const isTx = (t) => typeof t === "string" && /^[0-9a-f]{64}$/.test(t);
// Membership card: a short, non-secret number derived from the player id (NOT a real card number) and the expiry month.
export function cardNo(uid) { let h = 2166136261; const t = String(uid); for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } let g = 1; for (let i = 0; i < 8; i++) { h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; g = g * 10 + (h % 10); } const d = String(g).slice(1); return d.slice(0, 4) + " " + d.slice(4); }
export const validThru = (ms) => { const d = new Date(ms); return String(d.getUTCMonth() + 1).padStart(2, "0") + "/" + String(d.getUTCFullYear() % 100).padStart(2, "0"); };
// Estimate shown on the card: what the current rank would earn from the treasury as it stands now (it changes until the week closes).
export const estimateFor = (rank, treasury) => (rank ? prizeFor(rank, treasury) : 0);
export const shortAddr = (a) => (a ? a.slice(0, 4) + "…" + a.slice(-6) : "");

// What the client is shown (never the raw state)
export function view(s, now) {
  regen(s, now);
  const t = activeTier(s, now);
  return { pts: s.pts, pearls: s.pearls, energy: s.energy, maxEnergy: maxEnergy(s, now), eAt: s.eAt, taps: s.taps, coll: s.coll, collCost: s.coll >= BASE.COLL_MAX ? null : collCost(s.coll), perTap: Math.round(baseTap(s) * ptsMult(s, now) * 100) / 100, golden: goldenMult(s, now), creatures: s.creatures, perHour: pearlsPerHour(s, now), pending: pending(s, now), tier: t, subUntil: t ? s.subUntil : 0, streak: s.streak, dailyReady: s.dailyDay !== dayId(now), refillsLeft: Math.max(0, (tierOf(s, now)?.refills || 1) - (s.refillDay === dayId(now) ? s.refillN : 0)), now };
}
