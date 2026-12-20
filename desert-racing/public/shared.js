// Shared by the Worker (authority) and the game (display). Digital items, in-game only.
export const DAY = 86400000;
export const CATALOG = {
  coins_pack: { price: 0.5 }, // +500 coins
  extra_lives: { price: 0.5 }, // +3 extra lives, used 3 per run
  skin_gold: { price: 1 }, // golden car, kept forever
  boost: { price: 1 }, // 5 boosts (x2 score for 10 s each)
  premium_30: { price: 2 }, // 30 days: golden car, +1 life per run
};
export const fresh = () => ({ coins: 0, extra: 0, boosts: 0, skins: ["default"], skin: "default", premium_until: 0, best: 0 });
// Adds what the item gives. Returns false for an unknown item.
export function grant(s, item, now) {
  switch (item) {
    case "coins_pack": s.coins += 500; return true;
    case "extra_lives": s.extra += 3; return true;
    case "skin_gold": if (!s.skins.includes("skin_gold")) s.skins.push("skin_gold"); s.skin = "skin_gold"; return true;
    case "boost": s.boosts += 5; return true;
    case "premium_30": s.premium_until = Math.max(s.premium_until || 0, now) + 30 * DAY; return true;
    default: return false;
  }
}
export const isPremium = (s, now) => (s.premium_until || 0) > now;
// Lives for a new run: 3, +1 for premium, plus up to 3 paid extra lives.
export function runLives(s, now) {
  const usedExtra = Math.min(3, s.extra || 0);
  return { lives: 3 + (isPremium(s, now) ? 1 : 0) + usedExtra, usedExtra };
}
export const view = (s, now) => ({ coins: s.coins, extra: s.extra, boosts: s.boosts, skins: s.skins, skin: s.skin, premium: isPremium(s, now), premium_until: s.premium_until, best: s.best });
