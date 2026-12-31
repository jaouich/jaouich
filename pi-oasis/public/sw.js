// Offline shell: pages and scripts are fetched fresh when online (and kept for later); with no connection the last copy opens,
// or a friendly screen is shown. The game's data (/api) is never cached.
const C = "oasis-shell-v1";
self.addEventListener("install", (e) => { self.skipWaiting(); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
const OFF = { en: ["You are offline", "Pi Oasis needs a connection to load your oasis. Check your internet and try again.", "Try again"], ar: ["لا يوجد اتصال", "يحتاج Pi Oasis إلى اتصال بالإنترنت لتحميل واحتك. تحقق من الشبكة وحاول مجددًا.", "حاول مجددًا"], fr: ["Hors ligne", "Pi Oasis a besoin d'une connexion pour charger votre oasis. Vérifiez votre réseau et réessayez.", "Réessayer"] };
function offlinePage(lang) {
  const o = OFF[lang] || OFF.en, dir = lang === "ar" ? "rtl" : "ltr";
  return new Response(`<!doctype html><html lang="${lang}" dir="${dir}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pi Oasis</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:linear-gradient(#3d2a73,#c9506a 55%,#ffb45e);font-family:system-ui,sans-serif;color:#fff;text-align:center;padding:24px"><div><div style="font-size:64px">🌴</div><h1>${o[0]}</h1><p style="opacity:.9;max-width:320px;margin:8px auto 20px">${o[1]}</p><button onclick="location.reload()" style="font:inherit;font-weight:800;padding:12px 26px;border-radius:999px;border:0;background:#ffd34d;color:#3a2600">${o[2]}</button></div></body></html>`, { headers: { "content-type": "text/html; charset=utf-8" } });
}
self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api") || r.headers.has("range")) return;
  const lang = (r.headers.get("accept-language") || "en").slice(0, 2);
  if (r.mode === "navigate") {
    e.respondWith(fetch(r).then((res) => { if (res.ok) { const cp = res.clone(); caches.open(C).then((c) => c.put("/", cp)); } return res; }).catch(() => caches.match("/").then((m) => m || offlinePage(lang))));
    return;
  }
  e.respondWith(caches.open(C).then(async (c) => {
    const hit = await c.match(r);
    const net = fetch(r).then((res) => { if (res.ok) c.put(r, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  }));
});
