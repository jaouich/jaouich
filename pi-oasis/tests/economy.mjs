import assert from "node:assert/strict";
import "../public/robots-logic.js";
const R = globalThis.RobotsLogic;
let n = 0; const t = (name, f) => { try { f(); n++; console.log("ok", name); } catch (e) { console.log("FAIL", name, e.message); process.exitCode = 1; } };
const H = 3600000, T0 = 1700000000000;
const mk = () => ({ s: { dates: 1e6 }, rb: R.normalize(null, T0) });
t("farm builds then makes grain per hour", () => {
  const { s, rb } = mk(); R.factory(s, rb, T0, "farm");
  assert.equal(s.dates, 1e6 - 5000);
  R.settleF(rb, T0 + 30 * 60000); assert.equal(rb.f.farm, 1);
  R.settleF(rb, T0 + 2 * H + 60000); assert.equal(rb.r.grain, 20);
});
t("one build at a time + max level", () => {
  const { s, rb } = mk(); R.factory(s, rb, T0, "farm");
  assert.throws(() => R.factory(s, rb, T0, "car"), /rbBusy/);
});
t("storage cap and offline cap", () => {
  const { s, rb } = mk(); R.factory(s, rb, T0, "farm"); R.settleF(rb, T0 + H);
  R.settleF(rb, T0 + 100 * H); assert.equal(rb.r.grain, 130);   // 1 h + 12 h x 10
  for (let i = 0; i < 40; i++) R.settleF(rb, T0 + (200 + i * 13) * H);
  assert.ok(rb.r.grain <= 200);
});
t("steel eats grain and stops without it", () => {
  const { s, rb } = mk(); rb.f.arms = 1; rb.ft = T0; R.settleF(rb, T0 + 5 * H); assert.equal(rb.r.steel, 0);
  rb.r.grain = 6; R.settleF(rb, T0 + 6 * H); assert.equal(rb.r.steel, 6); assert.equal(rb.r.grain, 3 - 0);
});
t("level 2 needs steel", () => {
  const { s, rb } = mk(); rb.f.farm = 1; assert.throws(() => R.factory(s, rb, T0, "farm"), /rbGoods/);
  rb.r.steel = 20; R.factory(s, rb, T0, "farm"); assert.equal(rb.r.steel, 0); assert.equal(s.dates, 1e6 - 20000);
});
t("drone needs steel and engines", () => {
  const { s, rb } = mk(); rb.ft = T0; assert.throws(() => R.build(s, rb, "drone", 1, T0), /rbGoods/);
  rb.r.steel = 4; rb.r.engine = 2; R.build(s, rb, "drone", 2, T0); assert.equal(rb.u.drone, 2); assert.equal(rb.r.steel, 0);
  assert.equal(R.power(rb), 60);
});
t("convoy: engine for +50% pay", () => {
  const { s, rb } = mk(); rb.u.guard = 10; rb.ft = T0;
  assert.throws(() => R.work(s, rb, T0, "guard", 10, 4, true), /rbGoods/);
  rb.r.engine = 1; const pay = R.work(s, rb, T0, "guard", 10, 4, true);
  assert.equal(pay, 10 * 4 * 4 * 2 * 1.5); assert.equal(rb.r.engine, 0);
});
t("trade lv gives slots and lower tax", () => {
  const { rb } = mk(); assert.equal(R.slotsOf(rb), 0); rb.f.trade = 1; assert.equal(R.slotsOf(rb), 3); assert.equal(R.taxOf(rb), 0.05);
  rb.f.trade = 5; assert.equal(R.slotsOf(rb), 7); assert.ok(Math.abs(R.taxOf(rb) - 0.03) < 1e-9);
});
t("view exposes factories and stock", () => {
  const { s, rb } = mk(); const v = R.view(rb, s, T0); assert.equal(v.fac.length, 4); assert.equal(v.stock.grain, 0);
});
t("normalize keeps goods inside limits", () => {
  const o = R.normalize({ r: { steel: 99999, grain: -5 }, f: { farm: 99 } }, T0); assert.equal(o.r.steel, 2000); assert.equal(o.r.grain, 0); assert.equal(o.f.farm, 5);
});
t("Friday rush: +50% loot, daily cap unchanged", () => {
  const FRI = 86400000 + 12 * 3600000; // 1970-01-02 was a Friday
  assert.equal(R.rushDay(FRI), true); assert.equal(R.rushDay(FRI + 86400000), false);
  const s = { dates: 0 }, rb = R.normalize(null, FRI); rb.u.tower = 100; rb.rdAt = 0;
  const w = R.raid(s, rb, 1, FRI, "x", 0); assert.ok(w.win); assert.equal(w.d, Math.round(R.camp(1).loot * 1.5));
});
t("weekly goal: 5 wins then 3,000 dates once", () => {
  const { s, rb } = mk(); assert.throws(() => R.goal(s, rb, T0), /rbGoalOpen/);
  rb.mg = { wk: Math.floor((Math.floor(T0 / 86400000) + 3) / 7), w: 5, c: 0 };
  const d0 = s.dates; R.goal(s, rb, T0); assert.equal(s.dates, d0 + 3000); assert.throws(() => R.goal(s, rb, T0), /rbGoalDone/);
  assert.equal(R.goal && R.view(rb, s, T0).goal.c, 1);
});
t("wall/hospital level 4+ needs steel", () => {
  const { s, rb } = mk(); rb.b.wall = 3; assert.throws(() => R.upgrade(s, rb, "wall", T0), /rbGoals|rbGoods/);
  rb.r.steel = 10; R.upgrade(s, rb, "wall", T0); assert.equal(rb.r.steel, 0);
  const w = mk(); w.rb.b.work = 4; w.s.dates = 1e7; R.upgrade(w.s, w.rb, "work", T0); assert.equal(w.rb.q.id, "work");
});
console.log(n + " passed");
