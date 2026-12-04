// UI smoke test: runs the Worker (via a tiny node server on the in-memory D1 test shim), plays in a phone-size browser.
const { chromium } = require("/opt/node-tools/node_modules/playwright");
(async () => {
  const b = await chromium.launch(); const errs = [];
  for (const lang of ["en", "ar", "fr"]) {
    const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
    p.on("pageerror", (e) => errs.push(lang + " " + e.message)); p.on("console", (m) => m.type() === "error" && !/sdk.minepi|Failed to load resource/.test(m.text()) && errs.push(lang + " " + m.text()));
    await p.addInitScript((l) => { try { localStorage.setItem("ok.lang", l); } catch {} }, lang);
    await p.goto("http://localhost:3460/"); await p.waitForSelector("#bDemo", { state: "visible", timeout: 8000 });
    await p.screenshot({ path: `/tmp/ok-${lang}-gate.png` });
    await p.click("#bDemo"); for (let i = 0; i < 12; i++) { await p.click("#gem"); await p.waitForTimeout(90); }
    await p.screenshot({ path: `/tmp/ok-${lang}-play.png` });
    for (const v of ["cards", "rank", "card"]) { await p.click(`#tabs [data-v=${v}]`); await p.waitForTimeout(400); await p.screenshot({ path: `/tmp/ok-${lang}-${v}.png` }); if (v === "card") { await p.click("#flip"); await p.waitForTimeout(700); await p.screenshot({ path: `/tmp/ok-${lang}-card-back.png` }); } }
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    if (overflow) errs.push(lang + " horizontal overflow");
    await p.close();
  }
  await b.close(); console.log(errs.length ? "FAIL " + errs.join("\n") : "ui ok"); process.exit(errs.length ? 1 : 0);
})();
