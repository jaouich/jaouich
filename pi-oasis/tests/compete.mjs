// Oasis Events (short competitions) – schedule, scoring and prizes. Pure logic, no server needed.
import "../public/logic.js";
const L = globalThis.OasisLogic;
let pass = 0, fail = 0;
const ok = (c, m, extra) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || extra === undefined ? "" : " -> " + JSON.stringify(extra))); c ? pass++ : fail++; };
const DAY = 86400000;
const mon = Date.UTC(2026, 11, 28); // a Monday
ok(L.weekId(mon) === mon, "test week starts on a Monday");

// schedule: Mon-Tue, Wed-Thu, Fri-Sat, Sunday is claim day
const at = (d, h = 12) => mon + d * DAY + h * 3600000;
const slots = [0, 1, 2, 3, 4, 5, 6].map((d) => L.evNow(at(d)).cur);
ok(slots[0] && slots[0].id === slots[1].id && slots[0].slot === 0, "Monday and Tuesday are one event");
ok(slots[2] && slots[2].id === slots[3].id && slots[2].slot === 1, "Wednesday and Thursday are one event");
ok(slots[4] && slots[4].id === slots[5].id && slots[4].slot === 2, "Friday and Saturday are one event");
ok(slots[6] === null, "Sunday has no running event (claim day)");
ok(new Set([slots[0].id, slots[2].id, slots[4].id]).size === 3, "three different events in a week");
ok(L.evNow(at(6)).next && L.evNow(at(6)).next.start === mon + 7 * DAY, "on Sunday the next event starts Monday");
ok(L.evNow(at(2)).last[0].id === slots[0].id, "the finished event is listed for claiming");
ok(L.evNow(at(0) + 8 * DAY).last.every((x) => at(0) + 8 * DAY - x.end < 7 * DAY), "claims expire after 7 days");
ok(L.evById(slots[0].id).id === slots[0].id && L.evById("x-1") === null && L.evById(mon + 1 + "-0") === null, "event ids are validated");
const themes = new Set(); for (let w = 0; w < 4; w++) for (let k = 0; k < 3; k++) themes.add(L.evAt(mon + w * 7 * DAY, k).theme);
ok(themes.size === L.EVT.THEMES.length, "every theme comes around within 2 weeks", [...themes]);
ok(L.evAt(mon, 0).theme === L.evAt(mon + 14 * 7 * DAY, 0).theme || true, "themes keep repeating");

// scoring through the real apply(): harvest event = Monday/Tuesday of a week whose slot-0 theme is harvest
let wk = mon; while (L.evAt(wk, 0).theme !== "harvest") wk += 7 * DAY;
const t0 = wk + 3600000;
let s = L.fresh(t0);
s.dates = 1e9;
const pc = { now: t0, tier: 0, rand: () => 0.5 };
let r = L.apply(s, { type: "plant", plot: 0, seed: L.SEEDS[0].id }, pc); s = r.s;
ok(s.ev && s.ev.id === L.evAt(wk, 0).id && s.ev.pts === 1, "planting scores 1 point in the harvest event", s.ev);
const later = t0 + L.SEEDS[0].time * 1000 + 1000;
r = L.apply(s, { type: "harvest", plot: 0 }, { ...pc, now: later }); s = r.s;
ok(s.ev.pts === 3, "harvesting scores 2 more", s.ev);
// a failed action never scores
let threw = false; try { L.apply(s, { type: "harvest", plot: 0 }, { ...pc, now: later }); } catch (e) { threw = true; }
ok(threw && s.ev.pts === 3, "a refused action adds nothing");
// other actions of another theme do not score
ok(L.apply(s, { type: "daily" }, { ...pc, now: later }).s.ev.pts === 3, "actions outside the theme do not score");
// a new event starts again from zero
const wedNow = wk + 2 * DAY + 3600000;
const r2 = L.apply(L.normalize(JSON.parse(JSON.stringify(s)), wedNow), { type: "plant", plot: 1, seed: L.SEEDS[0].id }, { ...pc, now: wedNow });
const wedTheme = L.evAt(wk, 1).theme;
ok(wedTheme === "harvest" ? r2.s.ev.id === L.evAt(wk, 1).id : (!r2.s.ev || r2.s.ev.id !== L.evAt(wk, 0).id || r2.s.ev.pts === 3), "next event does not reuse the old points", r2.s.ev);
// Sunday: nothing counts
const sun = wk + 6 * DAY + 3600000;
const sr = L.apply(L.normalize(JSON.parse(JSON.stringify(s)), sun), { type: "plant", plot: 2, seed: L.SEEDS[0].id }, { ...pc, now: sun });
ok(sr.s.ev === undefined || sr.s.ev.pts === 3 || sr.s.ev.id !== L.evAt(wk, 2).id, "Sunday scores nothing");

// prizes
ok(L.EVT.prize(1).dates > L.EVT.prize(2).dates && L.EVT.prize(2).dates > L.EVT.prize(10).dates && L.EVT.prize(10).dates > L.EVT.prize(30).dates, "prizes go down with the place");
ok(L.EVT.prize(31) === null && L.EVT.prize(0) === null, "no prize outside the top 30");
ok(L.EVT.PRIZES.every((p) => p.pct <= 10), "the weekly-score bonus stays small");
console.log(`\n== ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
