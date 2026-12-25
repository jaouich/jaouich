// Palm types (cosmetic): one per band of levels, names in all three languages. No harness needed.
import fs from "node:fs";
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || x === undefined ? "" : " -> " + JSON.stringify(x))); c ? pass++ : fail++; };
const read = (f) => fs.readFileSync(new URL("../public/" + f, import.meta.url), "utf8");
globalThis.window = globalThis;
globalThis.document = { getElementById: () => null };
await import("../public/logic.js");
await import("../public/palm.js").catch(() => {});
const src = read("palm.js");
const tiers = [...src.matchAll(/\{ e: "[^"]+", b: "[^"]*" \}/g)].length;
ok(tiers === 7, "7 palm types defined", tiers);
const MAX = globalThis.OasisLogic.P.MAX_LV;
ok(Math.min(6, Math.floor(MAX / 3)) === 6, "top level reaches the last type", MAX);
for (const f of ["i18n.js", "i18n-ar.js", "i18n-fr.js"]) {
  const s = read(f);
  ok([0, 1, 2, 3, 4, 5, 6].every((i) => s.includes(`"palm.t${i}"`)) && s.includes('"palm.newType"'), f + " has the palm type names");
}
ok(!/[ًٌٍَُِّ]?(شو|دابا|بزاف|ديال)/.test(read("i18n-ar.js").match(/"palm\.t\d"[^\n]*/g).join("")), "Arabic type names are not Darija");
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
