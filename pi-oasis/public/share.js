// Share buttons: WhatsApp, Facebook, Telegram, X, Messenger, copy, and the phone's own share sheet.
// JShare.bar(el, { url, text, labels }) fills el with the buttons.
(function () {
  const enc = encodeURIComponent;
  const NAMES = { wa: "WhatsApp", fb: "Facebook", tg: "Telegram", x: "X", ms: "Messenger" };
  const ICONS = { wa: '<b class="js-ic"></b>', fb: '<b class="js-ic"></b>', tg: '<b class="js-ic"></b>', x: '<b class="js-ic"></b>', ms: '<b class="js-ic"></b>', copy: "🔗", more: "📤" }; // the app logos are drawn in style.css
  // Every link to this app carries the sharer's ?ref so each share is attributed (one place for all surfaces)
  function withRef(url) {
    try {
      const u = new URL(url, location.href), G = window.OasisGame;
      if (u.origin === location.origin && !u.searchParams.has("ref") && G && G.account) u.searchParams.set("ref", G.account.username);
      return u.toString();
    } catch (e) { return url; }
  }
  const tracked = () => { try { if (window.PiBridge && window.OasisGame && window.OasisGame.account) window.PiBridge.track("share_click").catch(() => {}); } catch (e) {} };
  function links(url, text) {
    const both = text ? text + "\n" + url : url;
    return {
      wa: "https://wa.me/?text=" + enc(both),
      fb: "https://www.facebook.com/sharer/sharer.php?u=" + enc(url),
      tg: "https://t.me/share/url?url=" + enc(url) + "&text=" + enc(text || ""),
      x: "https://twitter.com/intent/tweet?text=" + enc(text || "") + "&url=" + enc(url),
      ms: "https://www.facebook.com/sharer/sharer.php?u=" + enc(url), // Messenger has no web page of its own: the app link is built in appLink()
    };
  }
  function appLink(k, url, text) {
    const web = links(url, text)[k], both = text ? text + "\n" + url : url;
    const A = {
      wa: ["whatsapp", "send?text=" + enc(both), "com.whatsapp"],
      fb: ["fb", "facewebmodal/f?href=" + enc(web), "com.facebook.katana"],
      tg: ["tg", "msg_url?url=" + enc(url) + "&text=" + enc(text || ""), "org.telegram.messenger"],
      x: ["twitter", "post?message=" + enc(both), "com.twitter.android"],
      ms: ["fb-messenger", "share/?link=" + enc(url), "com.facebook.orca"],
    }[k];
    const android = /Android/i.test(navigator.userAgent);
    return { web, app: android ? `intent://${A[1]}#Intent;scheme=${A[0]};package=${A[2]};S.browser_fallback_url=${enc(web)};end` : `${A[0]}://${A[1]}`, android };
  }
  function openApp(k, url, text) {
    const l = appLink(k, url, text);
    let left = false; const onHide = () => { if (document.hidden) left = true; };
    document.addEventListener("visibilitychange", onHide); window.addEventListener("pagehide", onHide);
    try { location.href = l.app; } catch (e) {}
    setTimeout(() => {
      document.removeEventListener("visibilitychange", onHide); window.removeEventListener("pagehide", onHide);
      if (left || document.hidden) return;
      if (navigator.share) navigator.share({ text: text || "", url }).catch(() => {});
      else window.open(l.web, "_blank", "noopener");
    }, 1400);
  }
  function bar(el, o) {
    o = { ...o, url: withRef(o.url) };
    const L = links(o.url, o.text), lab = o.labels || {};
    const keys = ["wa", "fb", "tg", "x", "ms"];
    el.classList.add("jshare");
    el.innerHTML = keys.map((k) => `<a class="js-b js-${k}" data-k="${k}" href="${L[k]}" target="_blank" rel="noopener"><i>${ICONS[k]}</i><span>${NAMES[k]}</span></a>`).join("")
      + `<button class="js-b js-copy" type="button"><i>${ICONS.copy}</i><span>${lab.copy || "Copy"}</span></button>`
      + (navigator.share ? `<button class="js-b js-more" type="button"><i>${ICONS.more}</i><span>${lab.more || "More"}</span></button>` : "");
    el.querySelectorAll("a.js-b").forEach((a) => a.addEventListener("click", (e) => { tracked(); e.preventDefault(); openApp(a.dataset.k, o.url, o.text); }));
    el.querySelector(".js-copy").addEventListener("click", (e) => {
      tracked();
      const done = () => { const s = e.currentTarget.querySelector("span"); s.textContent = lab.copied || "✓"; setTimeout(() => (s.textContent = lab.copy || "Copy"), 1500); };
      (navigator.clipboard ? navigator.clipboard.writeText((o.text ? o.text + "\n" : "") + o.url) : Promise.reject()).then(done, () => { prompt("", o.url); });
    });
    const more = el.querySelector(".js-more");
    if (more) more.addEventListener("click", () => { tracked(); navigator.share({ text: o.text || "", url: o.url }).catch(() => {}); });
  }
  // A picture of "my oasis" to post anywhere 
  function card(o) {
    return new Promise((res, rej) => {
      const go = () => window.__shareCard(o, tracked).then(res, rej);
      if (window.__shareCard) return go();
      const sc = document.createElement("script"); sc.src = "sharecard.js" + (window.__V ? "?v=" + window.__V : ""); sc.onload = go; sc.onerror = () => rej(new Error("load")); document.head.appendChild(sc);
    });
  }
  window.JShare = { bar, links, withRef, card };
})();
