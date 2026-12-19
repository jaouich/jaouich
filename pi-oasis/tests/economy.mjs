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
console.log(n + " passed");
