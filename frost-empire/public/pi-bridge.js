// Pi sign-in and purchases. The server checks every payment with Pi; the game only applies what /api/claim hands out, once.
(function () {
  var token = null, user = null, busy = false;
  var origFetch = window.fetch.bind(window);
  // same-origin /api calls carry the session token; the game's first world calls wait for sign-in so they do not go out without it
  var readyP = null;
  window.fetch = function (input, init) {
    var url = null;
    try { url = new URL(input && input.url ? input.url : String(input), location.href); } catch (e) {}
    var send = function () {
      if (token && url && url.origin === location.origin && url.pathname.indexOf("/api/") === 0) {
        init = Object.assign({}, init); init.headers = Object.assign({}, init.headers, { authorization: "Bearer " + token });
      }
      return origFetch(input, init);
    };
    if (url && url.origin === location.origin && /^\/api\/(getWorld|syncCity|recordBattle)$/.test(url.pathname) && readyP) return readyP.then(send, send);
    return send();
  };
  function api(path, body) {
    return origFetch(path, { method: "POST", headers: { "Content-Type": "application/json", authorization: "Bearer " + token }, body: JSON.stringify(body || {}) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) { var e = new Error(d.error || "server"); e.code = d.error || "server"; throw e; } return d; }); });
  }
  function apply(res) { if (res && window.__feApply) window.__feApply(res); }
  function claim() { if (!token) return Promise.resolve(); return api("/api/claim").then(apply).catch(function () {}); }
  function waitApply(n) { return new Promise(function (ok) { (function t() { if (window.__feApply || n-- <= 0) ok(); else setTimeout(t, 400); })(); }); }
  var ready = new Promise(function (resolve) {
    if (!window.Pi) return resolve(false);
    try {
      window.Pi.init({ version: "2.0" });
      var to = new Promise(function (_, rej) { setTimeout(function () { rej(new Error("timeout")); }, 15000); });
      Promise.race([window.Pi.authenticate(["username", "payments"], function (p) { if (token) api("/api/payments/incomplete", { payment: p }).catch(function () {}); }), to]).then(function (a) {
        // Pi App Studio verification: it only needs to see this access token once per sign-in. Our own sign-in below does not depend on it.
        try { origFetch("https://backend.appstudio-u7cm9zhmha0ruwv8.piappengine.com/pi/auth/v1/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accessToken: a.accessToken }) }).catch(function () {}); } catch (e) {}
        return origFetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accessToken: a.accessToken }) }).then(function (r) { return r.ok ? r.json() : Promise.reject(new Error("auth")); });
      }).then(function (d) { token = d.token; user = d.user; resolve(true); }).catch(function () { resolve(false); });
    } catch (e) { resolve(false); }
  });
  readyP = ready;
  var MSG = { en: { needPi: "Open the game in Pi Browser and sign in to buy.", closed: "Purchases are not open yet.", cancelled: "Payment cancelled.", fail: "Something went wrong. Try again.", wait: "Waiting for Pi…" },
              ar: { needPi: "افتح اللعبة من Pi Browser وسجّل الدخول للشراء.", closed: "الشراء غير مفتوح بعد.", cancelled: "أُلغي الدفع.", fail: "حدث خطأ. حاول مجددًا.", wait: "في انتظار Pi…" },
              fr: { needPi: "Ouvre le jeu dans Pi Browser et connecte-toi pour acheter.", closed: "Les achats ne sont pas encore ouverts.", cancelled: "Paiement annulé.", fail: "Une erreur s'est produite. Réessaie.", wait: "En attente de Pi…" } };
  function msg(k) { var l = (document.documentElement.lang || "en").slice(0, 2); return (MSG[l] || MSG.en)[k]; }
  function toast(k) { if (window.__feToast) window.__feToast("π " + msg(k)); }
  window.GamePay = {
    buy: function (id) {
      if (busy) return Promise.resolve({ ok: false, itemId: id });
      return ready.then(function (okPi) {
        if (!okPi || !token) { toast("needPi"); return { ok: false, itemId: id }; }
        return Promise.resolve().then(function () {
          return fetch("/api/config").then(function (r) { return r.json(); }).then(function (cfg) {
            var item = cfg.catalog && cfg.catalog[id];
            if (cfg.live === false) { toast("closed"); return { ok: false, itemId: id }; }
            if (!item) { toast("fail"); return { ok: false, itemId: id }; }
            busy = true; toast("wait");
            return new Promise(function (resolve) {
              window.Pi.createPayment({ amount: item.price, memo: "Frost Empire: " + id, metadata: { item: id } }, {
                onReadyForServerApproval: function (pid) { api("/api/payments/approve", { paymentId: pid }).catch(function (e) { busy = false; toast(e.code === "payClosed" ? "closed" : "fail"); resolve({ ok: false, itemId: id }); }); },
                onReadyForServerCompletion: function (pid, txid) { api("/api/payments/complete", { paymentId: pid, txid: txid }).then(function () { return waitApply(10).then(function () { return api("/api/claim"); }); }).then(function (res) { apply(res); busy = false; resolve({ ok: true, itemId: id }); }).catch(function () { busy = false; toast("fail"); resolve({ ok: false, itemId: id }); }); },
                onCancel: function () { busy = false; toast("cancelled"); resolve({ ok: false, itemId: id }); },
                onError: function () { busy = false; toast("fail"); resolve({ ok: false, itemId: id }); },
              });
            });
          });
        });
      });
    },
    restore: function () { return ready.then(function () { return waitApply(25); }).then(claim).then(function () { return { ok: true }; }); },
    isPremium: function () { return false; },
  };
  // after sign-in: take what is owed (earlier purchases, today's monthly gems), then again each time the game comes back to the screen
  ready.then(function () { return waitApply(25); }).then(claim);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) claim(); });
  setInterval(claim, 10 * 60 * 1000);
  window.__fePi = { user: function () { return user; } };
})();
