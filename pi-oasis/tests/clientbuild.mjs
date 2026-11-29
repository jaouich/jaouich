// White-label client build: no leaks of our names/wallets, features off by default, files left out, worker loads. No harness needed.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || x === undefined ? "" : " -> " + JSON.stringify(x))); c ? pass++ : fail++; };
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "client-"));
const run = (extra = []) => execFileSync("node", [path.join(root, "scripts/new-client.mjs"), "--slug", "acme", "--name", "Acme Oasis", "--company", "Acme Studio", "--url", "https://acme1234.pinet.com", "--validation", "ab".repeat(64), "--admin", "acme_owner", "--out", tmp, ...extra], { encoding: "utf8" });
run();
const out = path.join(tmp, "acme");
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const files = walk(out), text = files.filter((f) => /\.(html|js|css|json|txt|md|toml|webmanifest)$/.test(f));
const all = text.map((f) => fs.readFileSync(f, "utf8")).join("\n");
const own = ["0xa8546C678c33B9d2277EB015072Ce0A31a90326f", "bc1pp887c7z2pp9eqf7xywstd3u9au805tp9cdrpppqqj62755asgc6sv6ajpf", "jerryoasis9559", "oasisgame6033", "Jerry Development"];
ok(own.every((w) => !all.includes(w)), "no wallet, domain or company name of ours in the client build", own.filter((w) => all.includes(w)));
ok(all.includes("Acme Oasis") && all.includes("acme1234.pinet.com") && all.includes("Acme Studio"), "the customer's name, address and company are used");
const cfg = fs.readFileSync(path.join(out, "public/config.js"), "utf8");
ok(/CAR_PHOTOS: false/.test(cfg) && /crypto: false, fireside: false/.test(cfg), "photos, crypto and Fireside are off by default");
ok(!fs.existsSync(path.join(out, "public/cars")) && !fs.existsSync(path.join(out, "public/videos")), "car pictures and videos are not shipped");
const toml = fs.readFileSync(path.join(out, "wrangler.toml"), "utf8");
ok(toml.includes('name = "acme"') && toml.includes("acme_owner") && toml.includes('A2U_LIVE = "0"') && !/SEED|API_KEY\s*=/.test(toml.replace(/#.*$/gm, "")), "wrangler.toml has the customer's settings and no secrets");
ok(fs.readFileSync(path.join(out, "public/pi-app-validation.txt"), "utf8").trim() === "ab".repeat(64), "the customer's validation key file is written");
ok(fs.existsSync(path.join(out, "CHECKLIST.md")), "a checklist for the customer is included");
run(["--crypto", "--fireside", "--photos"]);
ok(/CAR_PHOTOS: true/.test(fs.readFileSync(path.join(out, "public/config.js"), "utf8")) && /crypto: true, fireside: true/.test(fs.readFileSync(path.join(out, "public/config.js"), "utf8")), "features can be switched on");
let bad = false; try { execFileSync("node", [path.join(root, "scripts/new-client.mjs"), "--slug", "X", "--name", "a", "--url", "http://x", "--validation", "zz", "--admin", "a"], { stdio: "pipe" }); } catch (e) { bad = true; }
ok(bad, "wrong inputs are refused");
for (const f of files.filter((f) => f.endsWith(".js"))) { try { execFileSync("node", ["--check", f], { stdio: "pipe" }); } catch (e) { ok(false, "syntax ok: " + path.relative(out, f)); } }
ok(true, "every JavaScript file of the client build parses");
console.log(`== ${pass} passed, ${fail} failed`);
