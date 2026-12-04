// UI smoke test: the demo (offline rules) in a phone-size browser, English / Arabic / French.
const { chromium } = require("/opt/node-tools/node_modules/playwright");
(async () => {
  const b = await chromium.launch(); const errs = [];
  for (const lang of ["en", "ar", "fr"]) {
    const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
    p.on("pageerror", (e) => errs.push(lang + " " + e.message)); p.on("console", (m) => m.type() === "error" && !/sdk.minepi|Failed to load resource/.test(m.text()) && errs.push(lang + " " + m.text()));
    await p.addInitScript((l) => { try { localStorage.setItem("jf.lang", l); } catch {} }, lang);
    await p.goto("http://localhost:3460/"); await p.waitForSelector("#bDemo", { state: "visible", timeout: 8000 });
    await p.screenshot({ path: `/tmp/jf-${lang}-gate.png` });
    await p.click("#bDemo"); await p.waitForTimeout(300);
    await p.click('[data-b="mine"]'); await p.waitForTimeout(300);
    await p.screenshot({ path: `/tmp/jf-${lang}-castle.png`, fullPage: false });
    await p.click('#tabs [data-v=battle]'); await p.waitForTimeout(300); await p.screenshot({ path: `/tmp/jf-${lang}-chapters.png` });
    await p.click('[data-play="0"]'); await p.waitForSelector("#cv", { state: "visible" }); await p.waitForTimeout(300);
    // place 5 towers along the first road and play the first waves at speed
    const box = await p.locator("#cv").boundingBox(); const cell = box.width / 9;
    const spots = [[1, 1], [2, 2], [3, 1], [0, 2], [7, 2]];
    for (const [x, y] of spots) { await p.mouse.click(box.x + (x + 0.5) * cell, box.y + (y + 0.5) * (box.height / 13)); await p.waitForTimeout(80); }
    await p.click("#bSpeed"); await p.click("#bSpeed"); await p.click("#bWave"); await p.waitForTimeout(2500);
    await p.screenshot({ path: `/tmp/jf-${lang}-battle.png` });
    await p.click("#bEnd"); await p.waitForSelector("#res:not([hidden])", { timeout: 15000 }); await p.screenshot({ path: `/tmp/jf-${lang}-result.png` });
    await p.click("#bBack");
    for (const v of ["shop", "rank", "wallet"]) { await p.click(`#tabs [data-v=${v}]`); await p.waitForTimeout(400); await p.screenshot({ path: `/tmp/jf-${lang}-${v}.png` }); }
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    if (overflow) errs.push(lang + " horizontal overflow");
    await p.close();
  }
  await b.close(); console.log(errs.length ? "FAIL " + errs.join("\n") : "ui ok"); process.exit(errs.length ? 1 : 0);
})();
