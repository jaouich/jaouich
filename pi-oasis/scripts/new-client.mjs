#!/usr/bin/env node
// Builds an independent copy of the game for a customer (white label): own name, own Pi app, own database, own prizes.
// Usage: node scripts/new-client.mjs --slug acme --name "Acme Oasis" --company "Acme Studio" --url https://acme1234.pinet.com \
//          --validation <validation key from Pi Developers> --admin acme_owner [--crypto] [--fireside] [--photos] [--out clients]
// Output: <out>/<slug>/ with public/, src/, wrangler.toml and CHECKLIST.md. No secrets are written: the customer's
// PI_NETWORK_API_KEY, PI_WALLET_SEED and ADMIN_TOKEN are set with `wrangler secret put`.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = {}; const rest = process.argv.slice(2);
for (let i = 0; i < rest.length; i++) { if (rest[i].startsWith("--")) { const k = rest[i].slice(2); const v = rest[i + 1] && !rest[i + 1].startsWith("--") ? rest[++i] : true; args[k] = v; } }
const need = (k) => { if (!args[k] || args[k] === true) { console.error("Missing --" + k); process.exit(1); } return String(args[k]); };
const slug = need("slug"), name = need("name"), url = need("url").replace(/\/+$/, ""), validation = need("validation"), admin = need("admin");
if (!/^[a-z0-9][a-z0-9-]{1,30}$/.test(slug)) { console.error("--slug: lowercase letters, digits and dashes (2-31)"); process.exit(1); }
if (!/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}$/i.test(url)) { console.error("--url must be the https address of the customer's Pi app (like https://name1234.pinet.com)"); process.exit(1); }
if (!/^[0-9a-f]{64,200}$/i.test(validation)) { console.error("--validation looks wrong (hex string from Pi Developers)"); process.exit(1); }
const company = args.company && args.company !== true ? String(args.company) : name;
const out = path.resolve(args.out && args.out !== true ? String(args.out) : path.join(root, "clients"), slug);
const host = new URL(url).host;
const OWN = { host: "jerryoasis9559.pinet.com", host2: "oasisgame6033.pinet.com", name: "Pi Oasis", company: "Jerry Development" };
const logic = fs.readFileSync(path.join(root, "public/logic.js"), "utf8");
const secrets = [...logic.matchAll(/(?:EVM|BTC): "([^"]+)"/g)].map((m) => m[1]); // our own wallets must never ship in a client build

function copyDir(from, to, filter) {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, e.name), b = path.join(to, e.name);
    if (filter && !filter(a, e)) continue;
    if (e.isDirectory()) copyDir(a, b, filter); else fs.copyFileSync(a, b);
  }
}
const TEXT = /\.(html|js|css|json|txt|md|webmanifest|xml)$/i;
function rewrite(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) { rewrite(f); continue; }
    if (!TEXT.test(e.name)) continue;
    let s = fs.readFileSync(f, "utf8");
    for (const w of secrets) s = s.split(w).join("");
    s = s.split(OWN.host.replace(/\./g, "\\.")).join(host.replace(/\./g, "\\.")).split(OWN.host).join(host).split(OWN.host2).join(host).split("oasisgame6033").join("legacy-unused-app").split("jerryoasis9559").join(host.split(".")[0]).split(OWN.company).join(company).split(OWN.name).join(name);
    fs.writeFileSync(f, s);
  }
}
fs.rmSync(out, { recursive: true, force: true });
// the car photos (real-car pictures) never ship unless the customer provides his own: leave them out
copyDir(path.join(root, "public"), path.join(out, "public"), (a) => !/[\\/]public[\\/](cars|videos|promo)([\\/]|$)/.test(a) && !/pi-app-validation\.txt$/.test(a));
copyDir(path.join(root, "src"), path.join(out, "src"));
rewrite(path.join(out, "public")); rewrite(path.join(out, "src"));
// feature switches and brand in the client's config.js
const cfgFile = path.join(out, "public/config.js");
let cfg = fs.readFileSync(cfgFile, "utf8");
cfg = cfg.replace(/CAR_PHOTOS: (true|false),/, "CAR_PHOTOS: " + (args.photos ? "true" : "false") + ",")
  .replace(/FEATURES: \{[^}]*\},/, "FEATURES: { crypto: " + (args.crypto ? "true" : "false") + ", fireside: " + (args.fireside ? "true" : "false") + " },");
fs.writeFileSync(cfgFile, cfg);
fs.writeFileSync(path.join(out, "public/pi-app-validation.txt"), validation + "\n");
const toml = `name = "${slug}"
main = "src/worker.js"
compatibility_date = "2025-09-01"
workers_dev = true

[assets]
directory = "./public"
binding = "ASSETS"

# Created by: npx wrangler d1 create ${slug}-db   (then paste the database_id below)
[[d1_databases]]
binding = "DB"
database_name = "${slug}-db"
database_id = "PASTE_DATABASE_ID_HERE"

[vars]
VALIDATION_KEY = "${validation}"
PUBLIC_URL = "${url}"
ADMIN_USERNAMES = "${admin}"
PAYMENTS_LIVE = "1"
# Weekly Pi prizes and other payouts stay queued until Pi approves the app's outgoing wallet; then set "1" (or remove) and deploy.
A2U_LIVE = "0"
COMMUNITY_CHAT_URL = ""

[triggers]
crons = ["23 * * * *"]

# Secrets (never in this file):  npx wrangler secret put PI_NETWORK_API_KEY | PI_WALLET_SEED | ADMIN_TOKEN
`;
fs.writeFileSync(path.join(out, "wrangler.toml"), toml);
fs.writeFileSync(path.join(out, "CHECKLIST.md"), `# ${name}: setup checklist

Owner of the game: @${admin}. This copy is independent: its own Pi app, database, players and prizes.

1. Pi Developers (the customer's own account): register the app, choose Mainnet, set the frontend URL to ${url}, copy the validation key (already in wrangler.toml) and generate the API key.
2. Create the database: \`npx wrangler d1 create ${slug}-db\` and paste the id in wrangler.toml.
3. Secrets: \`npx wrangler secret put PI_NETWORK_API_KEY\`, \`PI_WALLET_SEED\` (only for payouts), \`ADMIN_TOKEN\` (a long password).
4. Deploy: \`npx wrangler deploy\`. Open ${url} in Pi Browser and sign in with @${admin}.
5. Test a small payment, then ask Pi to approve the outgoing wallet; when approved set A2U_LIVE = "1" and deploy again.
6. Rules: the owner is responsible for his Pi app, his players, his prizes and the Pi rules. No income promises. The car pictures and our magazine are not included.
`);
console.log("Client build written to " + out);
console.log("Features: crypto=" + !!args.crypto + " fireside=" + !!args.fireside + " photos=" + !!args.photos);
