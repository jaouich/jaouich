#!/usr/bin/env node
// Jerry Fortress lives inside this app at /fortress/ (same origin, so the Pi payment dialog and the Pi Oasis session work).
// This copies ../fortress/public into public/fortress/ and puts one version stamp (?v=<hash>) on every script, stylesheet and
// module import, so the files can be cached and a new deploy still loads the new code. Run it after any change in fortress/public:
//   node scripts/embed-fortress.mjs          (writes)      node scripts/embed-fortress.mjs --check   (exit 1 if out of date)
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(here, "..", "..", "fortress", "public"), dst = path.resolve(here, "..", "public", "fortress");
const files = fs.readdirSync(src).filter((f) => fs.statSync(path.join(src, f)).isFile()).sort();
const h = crypto.createHash("sha1");
for (const f of files) { h.update(f); h.update(fs.readFileSync(path.join(src, f))); }
const V = h.digest("hex").slice(0, 8);
const out = new Map();
for (const f of files) {
  let txt = fs.readFileSync(path.join(src, f));
  if (/\.js$/.test(f)) txt = Buffer.from(txt.toString("utf8").replace(/(from\s+")(\.\/[^"?]+\.js)(\?v=[0-9a-f]+)?(")/g, `$1$2?v=${V}$4`));
  if (/\.html$/.test(f)) txt = Buffer.from(txt.toString("utf8")
    .replace(/(<script[^>]*\ssrc=")((?!https?:|\/\/)[^"?]+\.js)(\?v=[0-9a-f]+)?(")/g, `$1$2?v=${V}$4`)
    .replace(/(<link[^>]*\shref=")((?!https?:|\/\/)[^"?]+\.css)(\?v=[0-9a-f]+)?(")/g, `$1$2?v=${V}$4`));
  out.set(f, txt);
}
let stale = !fs.existsSync(dst) || fs.readdirSync(dst).some((f) => !out.has(f));
for (const [f, buf] of out) { const p = path.join(dst, f); if (!fs.existsSync(p) || !fs.readFileSync(p).equals(buf)) stale = true; }
if (process.argv.includes("--check")) { if (stale) { console.error("public/fortress is out of date: run node scripts/embed-fortress.mjs"); process.exit(1); } console.log("fortress embed up to date " + V); process.exit(0); }
fs.rmSync(dst, { recursive: true, force: true }); fs.mkdirSync(dst, { recursive: true });
for (const [f, buf] of out) fs.writeFileSync(path.join(dst, f), buf);
console.log(`embedded ${out.size} files, stamp ${V}`);
