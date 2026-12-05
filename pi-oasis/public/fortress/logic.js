// Jerry Fortress: shared rules for the castle (build, income, chapters, purchases). The Worker is the authority; the
// battle itself (battle.js) is replayed by the server from the player's action log.
import { B } from "./battle.js?v=d61bb5db";
export const DAY = 86400000, WEEK = 7 * DAY;
export const weekId = (t) => Math.floor((t - 4 * DAY) / WEEK); // weeks start on Monday 00:00 UTC
export const weekEnd = (id) => (id + 1) * WEEK + 4 * DAY;
export const dayId = (t) => Math.floor(t / DAY);
export const CHAPTERS = B.MAPS.length; // 12 chapters of 20 waves, then the weekly Siege (endless)

// ---- one block of numbers to tune ----
export const BASE = { FREE_CAP_H: 8, DAILY_GOLD: 100, FAIL_FOR_AID: 2, BATTLE_MAX_MS: 3600000, ENDLESS_RUNS_DAY: 10, ENDLESS_GOLD: 15 };
export const BUILD = {
  keep:     { max: 20, g: 100, s: 60 },
  mine:     { max: 20, g: 80,  s: 40 },
  quarry:   { max: 20, g: 80,  s: 40 },
  forge:    { max: 20, g: 120, s: 80 },
  barracks: { max: 20, g: 120, s: 80 },
  market:   { max: 20, g: 150, s: 100 },
  wall:     { max: 20, g: 100, s: 100 },
};
export const BUILD_IDS = Object.keys(BUILD);
export const buildCost = (b, lvl) => { const p = Math.pow(1.55, lvl); return { gold: Math.floor(BUILD[b].g * p), stone: Math.floor(BUILD[b].s * p) }; };
export const buildSecs = (b, lvl) => Math.min(86400, Math.floor(45 * Math.pow(1.75, lvl)));
export const TIERS = {
  SQUIRE: { price: 1,  inc: 1.15, capH: 16, builder: 0, gold: 20,  daily: 50,   priority: false },
  KNIGHT: { price: 3,  inc: 1.40, capH: 24, builder: 0, gold: 50,  daily: 150,  priority: false },
  BARON:  { price: 7,  inc: 1.90, capH: 36, builder: 1, gold: 100, daily: 400,  priority: false },
  ROYAL:  { price: 15, inc: 2.80, capH: 48, builder: 1, gold: 200, daily: 1000, priority: true },
};
export const TIER_ORDER = ["SQUIRE", "KNIGHT", "BARON", "ROYAL"];
export const SUB_DAYS = 30;
// What the owner can sell for Pi (prices are checked on the server)
export const SHOP = { builder2: 2, builder3: 5, finish: 0.1, aidGold: 0.1, aidHp: 0.2, skip: 1, starter: 1 };
export const AID = { gold: 150, hp: 10 };

// Treasury = 10% of the Pi players paid that week IN THIS GAME. The shares add up to 85%; the other 15% is a reserve.
export const TREASURY_PCT = 0.10;
export const SHARES = (() => { const a = []; const put = (from, to, p) => { for (let r = from; r <= to; r++) a[r - 1] = p; }; put(1, 1, 0.20); put(2, 2, 0.12); put(3, 3, 0.08); put(4, 5, 0.05); put(6, 10, 0.03); put(11, 20, 0.015); put(21, 30, 0.005); return a; })();
export const TOP_N = 30;
export const RESERVE_PCT = Math.round((1 - SHARES.reduce((s, x) => s + x, 0)) * 1000) / 1000;
export const MIN_WITHDRAW = 1;
export const floor4 = (x) => Math.floor(x * 1e4 + 1e-9) / 1e4;
export const prizeFor = (rank, treasury) => (rank >= 1 && rank <= TOP_N ? floor4(treasury * (SHARES[rank - 1] || 0)) : 0);

export const newState = (now = 0) => ({ gold: 200, stone: 100, b: { keep: 1, mine: 1, quarry: 1, forge: 0, barracks: 0, market: 0, wall: 0 }, q: [], collectAt: now, ch: {}, fails: {}, skipped: {}, builders: 1, tier: null, subUntil: 0, aid: null, bt: null, dailyDay: -1, streak: 0, starter: 0, erun: { d: -1, n: 0 }, best: 0, spent: 0 });
export const activeTier = (s, now) => (s.tier && s.subUntil > now && TIERS[s.tier] ? s.tier : null);
export const tierOf = (s, now) => { const t = activeTier(s, now); return t ? TIERS[t] : null; };
export const builders = (s, now) => Math.min(3, Math.max(1, s.builders | 0, 1 + (tierOf(s, now)?.builder || 0)));
export const lvl = (s, b) => s.b[b] | 0;
const mult = (s, now) => (1 + 0.04 * lvl(s, "market")) * (tierOf(s, now)?.inc || 1);
export const goldPerHour = (s, now) => Math.round(30 * lvl(s, "mine") * mult(s, now));
export const stonePerHour = (s, now) => Math.round(20 * lvl(s, "quarry") * mult(s, now));
export const capMs = (s, now) => (tierOf(s, now)?.capH || BASE.FREE_CAP_H) * 3600000;
export const power = (s) => BUILD_IDS.reduce((a, b) => a + lvl(s, b) * (b === "keep" ? 3 : 1), 0);
// What the castle gives to a battle (battle.js mods)
export const mods = (s, now) => ({ gold: 15 * lvl(s, "barracks") + (tierOf(s, now)?.gold || 0), hp: Math.floor(lvl(s, "keep") / 2) + 2 * lvl(s, "wall"), dmg: 100 + 3 * lvl(s, "forge") });
const r0 = (x) => Math.floor(x);

export const pending = (s, now) => {
  const ms = Math.min(Math.max(0, now - s.collectAt), capMs(s, now));
  return { gold: r0((goldPerHour(s, now) * ms) / 3600000), stone: r0((stonePerHour(s, now) * ms) / 3600000) };
};
export function collect(s, now) { const p = pending(s, now); s.gold += p.gold; s.stone += p.stone; s.collectAt = now; return p; }
// Finished upgrades are applied in order; income is banked up to each finish so the new level only counts afterwards.
export function settle(s, now) {
  s.q.sort((a, b) => a.at - b.at);
  while (s.q.length && s.q[0].at <= now) { const q = s.q.shift(); collect(s, Math.max(s.collectAt, q.at)); s.b[q.b] = Math.min(BUILD[q.b].max, lvl(s, q.b) + 1); }
  return s;
}
export function upgrade(s, b, now) {
  settle(s, now);
  if (!BUILD[b]) return { ok: false, error: "badItem" };
  const l = lvl(s, b);
  if (l >= BUILD[b].max) return { ok: false, error: "maxLevel" };
  if (b !== "keep" && l >= lvl(s, "keep") + 1) return { ok: false, error: "needKeep" };
  if (s.q.some((q) => q.b === b)) return { ok: false, error: "busy" };
  if (s.q.length >= builders(s, now)) return { ok: false, error: "noBuilder" };
  const c = buildCost(b, l);
  if (s.gold < c.gold || s.stone < c.stone) return { ok: false, error: "needRes" };
  collect(s, now); // bank the income at the old rates before spending
  s.gold -= c.gold; s.stone -= c.stone;
  s.q.push({ b, at: now + buildSecs(b, l) * 1000 });
  return { ok: true, cost: c };
}
export function daily(s, now) {
  const d = dayId(now); if (s.dailyDay === d) return { ok: false, error: "dailyDone" };
  s.streak = s.dailyDay === d - 1 ? s.streak + 1 : 1;
  const g = BASE.DAILY_GOLD + (tierOf(s, now)?.daily || 0) + Math.min(s.streak, 7) * 10; s.gold += g; s.dailyDay = d;
  return { ok: true, gold: g, streak: s.streak };
}

// ---- chapters ----
export const chStars = (s, i) => s.ch[i] | 0;
export const unlocked = (s, i) => i >= 0 && i < CHAPTERS && (i === 0 || chStars(s, i - 1) >= 1) && lvl(s, "keep") >= i;
export const needKeep = (i) => i;
export const chReward = (i, stars) => ({ gold: (200 + 120 * i) * stars, stone: (100 + 60 * i) * stars });
export function startBattle(s, ch, endless, now) {
  settle(s, now);
  if (!endless && !unlocked(s, ch)) return { ok: false, error: "locked" };
  if (endless) { if (lvl(s, "keep") < 3) return { ok: false, error: "locked" }; ch = endlessMap(weekId(now)); }
  const m = mods(s, now);
  if (!endless && s.aid && s.aid.ch === ch) { m.gold += s.aid.gold | 0; m.hp += s.aid.hp | 0; s.aid = null; }
  s.bt = { ch, endless: !!endless, mods: m, at: now };
  return { ok: true, ch, mods: m, endless: !!endless };
}
export const endlessMap = (wk) => ((wk % CHAPTERS) + CHAPTERS) % CHAPTERS;
// Applies a replayed battle. Returns { ok, score? , stars?, reward, won }.
export function endBattle(s, g, now) {
  const bt = s.bt; s.bt = null;
  if (bt.endless) {
    const d = dayId(now); if (s.erun.d !== d) s.erun = { d, n: 0 };
    const cleared = B.cleared(g), sc = B.score(g);
    let gold = 0; if (s.erun.n < BASE.ENDLESS_RUNS_DAY) { gold = cleared * BASE.ENDLESS_GOLD; s.gold += gold; s.erun.n++; }
    if (sc > s.best) s.best = sc;
    return { ok: true, endless: true, score: sc, waves: cleared, reward: { gold, stone: 0 } };
  }
  const i = bt.ch, st = B.stars(g), prev = chStars(s, i);
  if (!g.won) { if (g.tick >= 300) s.fails[i] = (s.fails[i] | 0) + 1; // a real attempt, not an empty run
    return { ok: true, won: false, stars: 0, fails: s.fails[i] | 0, reward: { gold: 0, stone: 0 } }; }
  let reward = { gold: 0, stone: 0 };
  if (st > prev) { const a = chReward(i, st - prev); reward = a; s.gold += a.gold; s.stone += a.stone; s.ch[i] = st; delete s.skipped[i]; }
  delete s.fails[i];
  return { ok: true, won: true, stars: st, reward, newBest: st > prev };
}

// ---- purchases ----
const parse = (item) => String(item).split(":");
export function priceOf(item) {
  const [k, a, b] = parse(item);
  if (k === "sub" && TIERS[a]) return TIERS[a].price;
  if (k === "builder" && (a === "2" || a === "3")) return SHOP["builder" + a];
  if (k === "finish" && a === undefined) return SHOP.finish;
  if (k === "aid" && (a === "gold" || a === "hp") && /^\d{1,2}$/.test(b || "")) return a === "gold" ? SHOP.aidGold : SHOP.aidHp;
  if (k === "skip" && /^\d{1,2}$/.test(a || "")) return SHOP.skip;
  if (k === "pack" && a === "starter") return SHOP.starter;
  return null;
}
const stuck = (s, i) => i >= 0 && i < CHAPTERS && (s.fails[i] | 0) >= BASE.FAIL_FOR_AID && chStars(s, i) < 1;
export function canBuy(s, item, now) {
  settle(s, now);
  const [k, a, b] = parse(item);
  if (k === "sub") { const cur = activeTier(s, now); return cur && TIER_ORDER.indexOf(a) < TIER_ORDER.indexOf(cur) ? "lowerTier" : null; }
  if (k === "builder") { const n = Number(a); return (s.builders | 0) >= n ? "owned" : n === 3 && (s.builders | 0) < 2 ? "needBuilder2" : null; }
  if (k === "finish") return s.q.some((q) => q.at > now) ? null : "nothingToFinish";
  if (k === "aid") { const i = Number(b); return stuck(s, i) && unlocked(s, i) ? null : "notStuck"; }
  if (k === "skip") { const i = Number(a); return stuck(s, i) && unlocked(s, i) ? null : "notStuck"; }
  if (k === "pack") return s.starter ? "owned" : null;
  return "badItem";
}
export function grant(s, item, now) {
  settle(s, now);
  const [k, a, b] = parse(item);
  if (k === "sub") { collect(s, now); const cur = activeTier(s, now); s.tier = a; s.subUntil = (cur === a ? s.subUntil : now) + SUB_DAYS * DAY; return true; }
  if (k === "builder") { s.builders = Math.max(s.builders | 0, Number(a)); return true; }
  if (k === "finish") { const q = [...s.q].sort((x, y) => x.at - y.at).find((x) => x.at > now); if (!q) return false; q.at = now; settle(s, now); return true; }
  if (k === "aid") { const i = Number(b); s.aid = { ch: i, gold: (s.aid?.ch === i ? s.aid.gold | 0 : 0) + (a === "gold" ? AID.gold : 0), hp: (s.aid?.ch === i ? s.aid.hp | 0 : 0) + (a === "hp" ? AID.hp : 0) }; return true; }
  if (k === "skip") { const i = Number(a); if (chStars(s, i) < 1) s.ch[i] = 1; s.skipped[i] = 1; delete s.fails[i]; s.gold += 100 + 60 * i; return true; } // 1 star, a little gold, NO rank points
  if (k === "pack") { s.starter = 1; s.gold += 1500; s.stone += 800; return true; }
  return false;
}
export const isWallet = (w) => typeof w === "string" && /^G[A-Z2-7]{55}$/.test(w);
export const isTx = (t) => typeof t === "string" && /^[0-9a-f]{64}$/.test(t);
export const shortAddr = (a) => (a ? a.slice(0, 4) + "…" + a.slice(-6) : "");

// What the client is shown
export function view(s, now) {
  settle(s, now);
  const t = activeTier(s, now), p = pending(s, now);
  return {
    gold: s.gold, stone: s.stone, b: s.b, q: s.q, builders: builders(s, now), goldPerHour: goldPerHour(s, now), stonePerHour: stonePerHour(s, now), pending: p, capH: capMs(s, now) / 3600000,
    power: power(s), mods: mods(s, now), ch: s.ch, fails: s.fails, skipped: s.skipped, aid: s.aid, unlocked: Array.from({ length: CHAPTERS }, (_, i) => unlocked(s, i)),
    costs: Object.fromEntries(BUILD_IDS.map((b) => [b, lvl(s, b) >= BUILD[b].max ? null : { ...buildCost(b, lvl(s, b)), secs: buildSecs(b, lvl(s, b)) }])),
    tier: t, subUntil: t ? s.subUntil : 0, streak: s.streak, dailyReady: s.dailyDay !== dayId(now), starter: !!s.starter, best: s.best, battle: s.bt ? { ch: s.bt.ch, endless: s.bt.endless, mods: s.bt.mods } : null, now,
  };
}
