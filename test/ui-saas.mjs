// Interface des abonnements : node test/ui-saas.mjs (Playwright + serveur local)
// panneau Magiscom, codes, inscription avec code, options, messages, fin d'abonnement
import { start } from "./server.mjs";
import { createRequire } from "node:module"; const { chromium } = createRequire(import.meta.url)(process.env.PW || "playwright");
const OUT = process.env.OUT || "/tmp";
const PORT = 8794, B = `http://localhost:${PORT}`;
const { server } = await start(PORT);
const b = await chromium.launch();
const errs = [], res = {};
const shot = (p, n) => p.screenshot({ path: `${OUT}/${n}.png` });
const watch = (p, who) => { p.on("pageerror", (e) => errs.push(who + " pageerror " + e.message)); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(who + " " + m.text()); }); };
const ok = (k, v) => { res[k] = !!v; };
const okBtn = async (p) => { const x = p.locator(".sheet button:has-text('OK')"); if (await x.count()) await x.first().click(); };

// ---- Magiscom (plateforme) sur ordinateur
const ca = await b.newContext({ viewport: { width: 1280, height: 860 } });
const pa = await ca.newPage(); watch(pa, "platform");
await pa.goto(B);
await pa.waitForSelector("text=Première configuration");
await pa.fill("form input >> nth=1", "Aziza Démo");
await pa.fill("form input >> nth=2", "direction");
await pa.fill("form input >> nth=3", "directionpass1");
await pa.click("button[type=submit]");
await pa.waitForSelector("text=Tableau de bord >> nth=0");
await okBtn(pa);
ok("sideHasPlatform", await pa.locator(".side a[href='#/platform']").count());
ok("sideHasMessages", await pa.locator(".side a[href='#/messages']").count());
await pa.click(".side a[href='#/platform']");
await pa.waitForSelector("text=Générer des codes");
// codes : sans IA ni Magi, avec pipeline, 2 utilisateurs
await pa.click("button:has-text('Générer des codes')");
let sh = pa.locator(".sheet");
const boxes = sh.locator(".fchips input[type=checkbox]");
await boxes.nth(0).uncheck(); await boxes.nth(1).uncheck();
await sh.locator("input[type=number]").nth(0).fill("2");
await sh.locator("input[placeholder='1200 MAD / an']").fill("900 MAD / an");
await sh.locator("input[placeholder='Mouloud / Société X']").fill("Atlas Distribution (démo)");
await sh.locator("input[type=number]").nth(1).fill("2");
await sh.locator("button:has-text('Générer des codes')").click();
await pa.waitForSelector("text=Codes créés");
await shot(pa, "s01-codes");
const codes = await pa.locator(".sheet .pw").allTextContents();
ok("twoCodes", codes.length === 2 && codes.every((c) => /^MAGI-/.test(c)));
await okBtn(pa);
// création manuelle d'un espace
await pa.waitForSelector("text=Créer un espace");
await pa.click("button:has-text('Créer un espace')");
sh = pa.locator(".sheet");
await sh.locator("label:has-text('Nom de l’espace') input").fill("Rif Négoce (démo)");
await sh.locator("label:has-text('Nom de la personne') input").fill("Youssef Démo");
await sh.locator("label:has-text('GSM') input").fill("0600000001");
await sh.locator("label:has-text('Identifiant') input").fill("youssef.demo");
await sh.locator("button:has-text('Créer')").last().click();
await pa.waitForSelector("text=Espace créé");
ok("manualRecovery", /Code de secours : \w{4}-\w{4}-\w{4}/.test(await pa.locator(".sheet pre").textContent()));
await shot(pa, "s02-espace-cree");
await okBtn(pa);
await pa.waitForSelector("text=Rif Négoce (démo)");

// ---- abonné sur téléphone : inscription avec un code
const cm = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const pm = await cm.newPage(); watch(pm, "abonné");
await pm.goto(B);
await pm.waitForSelector("text=Créer mon espace avec un code d’abonnement");
await pm.click("text=Créer mon espace avec un code d’abonnement");
await pm.fill("form input >> nth=0", codes[0]);
await pm.fill("form input >> nth=1", "Atlas Distribution (démo)");
await pm.fill("form input >> nth=2", "Salma Démo");
await pm.fill("form input >> nth=3", "0600000002");
await pm.fill("form input >> nth=4", "salma.demo");
await pm.fill("form input >> nth=5", "salmapass123");
await pm.click("button[type=submit]");
await pm.waitForSelector(".sheet .pw");      // code de secours
await okBtn(pm);
await pm.waitForSelector(".tabs-bottom");
await pm.waitForTimeout(600);
ok("noMagiFab", !(await pm.locator(".magi-fab").count()));
await pm.goto(B + "/#/me");
await pm.waitForSelector("text=Abonnement");
ok("subCard", await pm.locator("text=Valable jusqu’au").count());
ok("featOff", await pm.locator(".fchip.off").count() === 2);
await shot(pm, "s03-moi-abonnement");
// réutiliser le même code : refusé
const reuse = await pm.evaluate(async (c) => (await fetch("/api/signup", { method: "POST", headers: { "Content-Type": "application/json", "X-Requested-With": "terrain" }, body: JSON.stringify({ code: c, name: "X", login: "xx-demo", password: "xxxxxxxx1" }) })).status, codes[0]);
ok("codeSingleUse", reuse === 400);
// message à Magiscom
await pm.goto(B + "/#/messages");
await pm.waitForSelector(".composer textarea");
await pm.fill(".composer textarea", "Bonjour, je voudrais ajouter l’option IA.");
await pm.click(".composer .btn.primary");
await pm.waitForSelector(".msg.me");
await shot(pm, "s04-messages-abonne");

// ---- Magiscom voit le message et répond
await pa.goto(B + "/#/platform"); await pa.reload();
await pa.waitForSelector(".item.tn:has-text('Atlas Distribution')");
ok("platformUnread", await pa.locator(".item.tn .nbadge").count());
await shot(pa, "s05-panneau");
await pa.goto(B + "/#/messages");
await pa.waitForSelector("text=Salma Démo");
await pa.click("a.item:has-text('Salma Démo')");
await pa.waitForSelector(".msg.them");
ok("callBtn", await pa.locator("a[href^='tel:']").count());
await pa.fill(".composer textarea", "C’est noté, je vous envoie un nouveau code.");
await pa.click(".composer .btn.primary");
await pa.waitForSelector(".msg.me");
await shot(pa, "s06-messages-magiscom");

// ---- options : activer l'IA depuis le panneau
const tid = await pa.evaluate(async () => (await (await fetch("/api/platform/overview")).json()).tenants.find((x) => x.name.startsWith("Atlas")).id);
await pa.goto(B + "/#/platform");
await pa.waitForSelector(".item.tn:has-text('Atlas Distribution')");
await pa.click(".item.tn:has-text('Atlas Distribution')");
await pa.waitForSelector(".sheet >> text=Personnes de l’espace");
await pa.waitForSelector(".sheet >> text=salma.demo");
await shot(pa, "s07-fiche-espace");
await pa.click(".sheet summary");
await pa.locator(".sheet .fchips input[type=checkbox]").nth(1).check();
await pa.click(".sheet button:has-text('Enregistrer')");
await pa.waitForTimeout(500);
await pm.goto(B + "/#/clients"); await pm.reload();
await pm.waitForSelector(".tabs-bottom");
await pm.evaluate(() => new Promise((r) => setTimeout(r, 300)));
await pm.click("#sync"); await pm.waitForTimeout(1200); await pm.goto(B + "/#/agenda"); await pm.waitForTimeout(400);
ok("magiNowOn", await pm.locator(".magi-fab").count());

// ---- fin d'abonnement dans 10 jours : alerte et point rouge
await pa.evaluate(async ([id]) => { await fetch("/api/platform/tenants/" + id, { method: "PATCH", headers: { "Content-Type": "application/json", "X-Requested-With": "terrain" }, body: JSON.stringify({ expires_at: Date.now() + 10 * 86400000 }) }); }, [tid]);
await pm.click("#sync"); await pm.waitForTimeout(1200); await pm.goto(B + "/#/clients"); await pm.waitForTimeout(400);
ok("banner", await pm.locator(".sub-banner").count());
ok("redDot", await pm.locator(".tabs-bottom .rdot:not([hidden])").count());
await shot(pm, "s08-alerte-fin");

// ---- abonnement terminé : écran bloqué, puis nouveau code
await pa.evaluate(async ([id]) => { await fetch("/api/platform/tenants/" + id, { method: "PATCH", headers: { "Content-Type": "application/json", "X-Requested-With": "terrain" }, body: JSON.stringify({ expires_at: Date.now() - 86400000 }) }); }, [tid]);
await pm.click("#sync");
await pm.waitForSelector("text=Abonnement terminé", { timeout: 8000 });
ok("blocked", true);
await pm.goto(B + "/#/clients"); await pm.waitForTimeout(500);
ok("staysBlocked", await pm.locator("text=Abonnement terminé").count());
await shot(pm, "s09-bloque");
await pm.fill("input[placeholder='MAGI-XXXX-XXXX-XXXX']", codes[1]);
await pm.click("button:has-text('Activer le code')");
await pm.waitForSelector(".tabs-bottom", { timeout: 8000 });
ok("reopened", !(await pm.locator("text=Abonnement terminé").count()));
await shot(pm, "s10-rouvert");

// ---- espace suspendu
await pa.evaluate(async ([id]) => { await fetch("/api/platform/tenants/" + id, { method: "PATCH", headers: { "Content-Type": "application/json", "X-Requested-With": "terrain" }, body: JSON.stringify({ status: "suspended" }) }); }, [tid]);
await pm.click("#sync");
await pm.waitForSelector("text=Espace suspendu", { timeout: 8000 });
ok("suspended", true);
await pm.click("a:has-text('Écrire à Magiscom')");
await pm.waitForSelector(".composer textarea");
ok("msgWhileBlocked", await pm.locator(".msg").count());

// ---- l'abonné ne voit jamais le panneau
const forbidden = await pm.evaluate(async () => (await fetch("/api/platform/overview")).status);
ok("panelForbidden", forbidden === 403 || forbidden === 402);
await pm.goto(B + "/#/platform"); await pm.waitForTimeout(400);
ok("noPanelUi", !(await pm.locator("text=Générer des codes").count()));

console.log(JSON.stringify({ ...res, errs }));
await b.close(); server.close();
process.exit(Object.values(res).every(Boolean) && !errs.length ? 0 : 1);
