#!/usr/bin/env node
// Puts one version stamp (?v=<hash of all JS and CSS>) on every local script/stylesheet of the pages, so the files can be cached for a week
// and a new deploy still loads the new code at once. Run it before every commit that changes public/*.js or public/*.css:  node scripts/stamp.mjs
// `node scripts/stamp.mjs --check` exits 1 if the stamps are out of date (used by tests/perf.mjs).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
const pub = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
const files = fs.readdirSync(pub).filter((f) => /\.(js|css)$/.test(f)).sort();
const h = crypto.createHash("sha1");
for (const f of files) { h.update(f); h.update(fs.readFileSync(path.join(pub, f))); }
const V = h.digest("hex").slice(0, 8);
let stale = false;
for (const page of fs.readdirSync(pub).filter((f) => f.endsWith(".html"))) {
  const file = path.join(pub, page);
  const src = fs.readFileSync(file, "utf8");
  let out = src.replace(/(<script[^>]*\ssrc=")((?!https?:|\/\/)[^"?]+\.js)(\?v=[0-9a-f]+)?(")/g, `$1$2?v=${V}$4`)
    .replace(/(<link[^>]*\shref=")((?!https?:|\/\/)[^"?]+\.css)(\?v=[0-9a-f]+)?(")/g, `$1$2?v=${V}$4`)
    .replace(/window\.__V="[0-9a-f]*"/g, `window.__V="${V}"`);
  if (out !== src) { stale = true; if (!process.argv.includes("--check")) fs.writeFileSync(file, out); }
}
if (process.argv.includes("--check")) { if (stale) { console.error("stamps are out of date: run node scripts/stamp.mjs"); process.exit(1); } console.log("stamps ok " + V); }
else console.log("stamped " + V);
