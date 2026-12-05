// First-load weight guard: the JavaScript a new player downloads at start (gzipped, as Cloudflare serves it). Needs the harness (page server) and Playwright.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || "playwright"); // set PLAYWRIGHT_PATH when Playwright is installed globally (CI: /opt/node-tools/node_modules/playwright)
import fs from "node:fs";
import zlib from "node:zlib";
import { execFileSync } from "node:child_process";
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || x === undefined ? "" : " -> " + JSON.stringify(x))); c ? pass++ : fail++; };
try { execFileSync("node", ["scripts/stamp.mjs", "--check"], { stdio: "pipe" }); ok(true, "version stamps on the pages are up to date"); } catch (e) { ok(false, "version stamps are out of date: run node scripts/stamp.mjs"); }
try { execFileSync("node", ["scripts/embed-fortress.mjs", "--check"], { stdio: "pipe" }); ok(true, "the castle copy in public/fortress is up to date"); } catch (e) { ok(false, "the castle copy is out of date: run node scripts/embed-fortress.mjs"); }
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } });
const js = [], css = [];
p.on("request", (r) => { const u = new URL(r.url()); if (u.host !== "localhost:3457") return; if (r.resourceType() === "script") js.push(u.pathname); if (r.resourceType() === "stylesheet") css.push(u.pathname); });
await p.goto("http://localhost:3457/"); await p.waitForTimeout(2000);
const gz = (f) => zlib.gzipSync(fs.readFileSync("public" + f), { level: 6 }).length;
const jsKB = Math.round(js.reduce((a, f) => a + gz(f), 0) / 1024), cssKB = Math.round(css.reduce((a, f) => a + gz(f), 0) / 1024);
console.log(`first load: ${js.length} scripts, ${jsKB} KB JS gzipped, ${cssKB} KB CSS gzipped`);
ok(jsKB <= 190, "first-load JavaScript is at most 190 KB gzipped", jsKB);
ok(js.length <= 30, "at most 30 scripts at start", js.length);
ok(!js.some((f) => /i18n-(ar|fr)\.js$/.test(f)), "the Arabic and French files are not loaded for an English player");
ok(!js.some((f) => /\/(garage|board|support|compete|castle|derby|mag|merge|court|vipc)\.js$/.test(f)), "the big screens are not loaded at start");
await b.close();
console.log(`== ${pass} passed, ${fail} failed`);
