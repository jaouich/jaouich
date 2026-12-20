// Shared by the Worker (authority). Digital in-game packs only.
export const DAY = 86400000;
export const CATALOG = {
  starter: { price: 0.1 },
  gems150: { price: 0.25 },
  monthly: { price: 0.5 },
  builder: { price: 0.75 },
  hero: { price: 1 },
  empire: { price: 3 },
};
export const fresh = () => ({ pending: [], dailyLeft: 0, lastDay: 0 });
export const dayOf = (now) => Math.floor(now / DAY);
// A paid pack is queued for the game to apply once (claim). Monthly card = 20 gems a day for 30 days.
export function grant(s, item, now) {
  if (!CATALOG[item]) return false;
  if (item === "monthly") {
    if (!(s.dailyLeft > 0)) s.lastDay = dayOf(now) - 1; // first day's gems are claimable right away
    s.dailyLeft += 30;
  } else s.pending.push(item);
  return true;
}
// Takes what is owed: queued packs and the days of monthly gems not yet taken.
export function claim(s, now) {
  const items = s.pending; s.pending = [];
  let dailyGems = 0;
  if (s.dailyLeft > 0) {
    const days = Math.min(s.dailyLeft, Math.max(0, dayOf(now) - s.lastDay));
    if (days > 0) { dailyGems = days * 20; s.dailyLeft -= days; s.lastDay += days; }
  }
  return { items, dailyGems, dailyLeft: s.dailyLeft };
}
