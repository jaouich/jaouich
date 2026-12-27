// No level caps: palm, garage, camels, Kombat cards/boosts/rebirth (pure rules, no server needed)
import "../public/kombat-logic.js";
import "../public/logic.js";
const L = globalThis.OasisLogic, K = globalThis.KombatLogic;
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (!c && x) console.log(x); console.log((c ? "PASS  " : "FAIL  ") + m); c ? pass++ : fail++; };
const now = 1.8e12, ctx = { now, tier: 0, rand: () => 0.5 };
const A = (st, a) => { try { return L.apply(st, a, ctx); } catch (e) { return { error: e.message || String(e) }; } };
let s = L.normalize(L.fresh(now), now); s.dates = 1e15;
// palm: far beyond the old maximum of 20
s.palm.lv = 20; let r = A(s, { type: "pUp" });
ok(!r.error && r.s.palm.lv === 21, "palm level 21: no maximum", r.error);
ok(L.P.upCost(21) > L.P.upCost(20) && Number.isFinite(L.P.upCost(5000)), "palm cost keeps rising and stays finite");
// garage: level 3 -> 4 -> 5
s = L.normalize(L.fresh(now), now); s.dates = 1e15; s.garage.own = { g1: 3 };
r = A(s, { type: "gUp", id: "g1" });
ok(!r.error && r.s.garage.own.g1 === 4, "garage car level 4: no maximum", r.error);
ok(L.GARAGE.mult(4) > L.GARAGE.mult(3) && L.GARAGE.upCost(L.GARAGE.byId("g1"), 4) > L.GARAGE.upCost(L.GARAGE.byId("g1"), 3), "higher level: more bonus, higher price");
// camels merge
s = L.normalize(L.fresh(now), now); s.dates = 1e6;
s.animals = [{ id: 1, rarity: 1, born: now, lastCollect: now, lastBred: 0 }, { id: 2, rarity: 1, born: now, lastCollect: now, lastBred: 0 }, { id: 3, rarity: 0, born: now, lastCollect: now, lastBred: 0 }]; s.nextAnimal = 4;
ok(A(s, { type: "camelMerge", a: 1, b: 3 }).error, "camels of another rarity do not merge");
r = A(s, { type: "camelMerge", a: 1, b: 2 });
ok(!r.error && r.s.animals.length === 2 && r.s.animals[0].lv === 2 && r.s.dates === 1e6 - L.A.MERGE_COST, "two same camels become one of level 2 (herd slot freed)", r.error);
ok(L.animalReady({ ...r.s.animals[0], lastCollect: now - 3600e3 }, now) === Math.floor(20 * 2.2), "level 2 camel earns 2.2x");
const again = { ...r.s, animals: [...r.s.animals, { id: 9, rarity: 1, lv: 2, born: now, lastCollect: now, lastBred: 0 }], dates: 1e6 };
const r2 = A(again, { type: "camelMerge", a: 1, b: 9 });
ok(!r2.error && r2.s.animals.find((x) => x.id === 1).lv === 3 && r2.s.dates === 1e6 - 2 * L.A.MERGE_COST, "level 2 + level 2 -> level 3, costs more");
ok(A(r2.s, { type: "camelMerge", a: 1, b: 1 }).error, "a camel can't merge with itself");
// Kombat: cards, boosts and rebirth have no maximum
const KL = K; ok(KL.KUP.REB.need(0) === 50 && KL.KUP.REB.need(10) === 100, "rebirth: each one needs 5 more card levels");
ok(KL.KUP.REB.MAX >= 1e6, "rebirth has no maximum");
ok(Number.isFinite(KL.cardCost(KL.CARDS[0], 3000)) && Number.isFinite(KL.boostCost(KL.BOOSTS[0], 3000)), "Kombat costs stay finite at very high levels");
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
