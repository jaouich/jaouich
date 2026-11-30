// The gate for players who open the game through the old App Studio app: it points to the real game and one tap anywhere goes there. Needs the harness + Playwright.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || "playwright");
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS  " : "FAIL  ") + m + (c || x === undefined ? "" : " -> " + JSON.stringify(x))); c ? pass++ : fail++; };
const b = await chromium.launch();
// The page is shown inside a frame of another page (like App Studio): top-level navigation is only allowed after a tap, as in a real browser.
// The "other site" is a page of the harness whose address contains the host name we want to simulate.
async function open(parentName, query = "") {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, userAgent: "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36 PiBrowser/1.0" }), p = await ctx.newPage();
  const nav = [];
  await p.route("**/*", (r) => {
    const u = r.request().url();
    if (/pinet\.com/.test(u) && r.request().isNavigationRequest()) { nav.push(u); return r.fulfill({ status: 200, contentType: "text/html", body: "new app" }); }
    if (parentName && u.includes("/parent-" + parentName)) return r.fulfill({ status: 200, contentType: "text/html", body: `<iframe id="f" referrerpolicy="unsafe-url" sandbox="allow-scripts allow-same-origin allow-top-navigation-by-user-activation" src="http://localhost:3457/${query}" style="width:390px;height:844px;border:0"></iframe>` });
    return r.continue();
  });
  if (parentName) await p.goto("http://localhost:3457/parent-" + parentName); else await p.goto("http://localhost:3457/" + query);
  await p.waitForTimeout(1500);
  const frame = () => (parentName ? p.frames().find((x) => x !== p.mainFrame()) : p);
  // real mouse clicks (a real tap is what lets a frame change the top address)
  const tap = async (sel) => { const r = await frame().evaluate((q) => { const e = document.querySelector(q).getBoundingClientRect(); return { x: e.x + e.width / 2, y: e.y + e.height / 2 }; }, sel); const off = parentName ? await p.locator("#f").boundingBox() : { x: 0, y: 0 }; await p.mouse.click(off.x + r.x, off.y + r.y); };
  return { tap, p, nav, ctx, get fr() { return frame(); }, f: parentName ? p.frameLocator("#f") : p };
}
const STUDIO = "appstudio.piappengine.com";
let s = await open(STUDIO);
const vis = (fr, id) => fr.evaluate((i) => !document.getElementById(i).classList.contains("hidden"), id);
ok(await vis(s.fr, "gate"), "opened from an App Studio page: the gate shows at once, before sign-in");
ok((await s.fr.evaluate(() => document.getElementById("gateLink").href)) === "https://jerryoasis9559.pinet.com/", "the gate points to the real game, not the closed Testnet address");
ok(!(await s.fr.evaluate(() => document.documentElement.innerHTML)).includes("oasisgame6033.pinet.com"), "the closed Testnet address is not in the page any more");
await s.tap("#gate .gate-card h2");
await s.p.waitForTimeout(500);
ok(s.nav.some((u) => u.startsWith("https://jerryoasis9559.pinet.com")), "one tap anywhere on the gate opens the new app", s.nav);
await s.ctx.close();
s = await open(STUDIO, "?ref=bob");
ok((await s.fr.evaluate(() => document.getElementById("gateLink").href)) === "https://jerryoasis9559.pinet.com/?ref=bob", "the invite link (?ref) is kept");
await s.tap("#gateStay"); await s.p.waitForTimeout(200);
ok(!(await vis(s.fr, "gate")), "\"keep playing here\" hides the gate");
await s.p.reload(); await s.p.waitForTimeout(1500);
ok(!(await vis(s.fr, "gate")), "and the choice is remembered");
await s.ctx.close();
s = await open(null);
ok(!(await vis(s.fr, "gate")), "a normal visit does not show the gate");
await s.ctx.close();
s = await open("jerryoasis9559");
ok(!(await vis(s.fr, "gate")), "inside the real app the gate never shows");
await s.ctx.close();
await b.close();
console.log(`== ${pass} passed, ${fail} failed`);
