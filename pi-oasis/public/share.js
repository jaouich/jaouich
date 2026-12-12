// Share buttons: WhatsApp, Facebook, Telegram, X, Messenger, copy, and the phone's own share sheet.
// JShare.bar(el, { url, text, labels }) fills el with the buttons.
(function () {
  const enc = encodeURIComponent;
  const ICONS = { wa: "🟢", fb: "🔵", tg: "✈️", x: "✖️", ms: "💬", copy: "🔗", more: "📤" };
  const NAMES = { wa: "WhatsApp", fb: "Facebook", tg: "Telegram", x: "X", ms: "Messenger" };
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
      ms: "fb-messenger://share/?link=" + enc(url),
    };
  }
  function bar(el, o) {
    o = { ...o, url: withRef(o.url) };
    const L = links(o.url, o.text), lab = o.labels || {};
    const keys = ["wa", "fb", "tg", "x", "ms"];
    el.classList.add("jshare");
    el.innerHTML = keys.map((k) => `<a class="js-b js-${k}" href="${L[k]}" target="_blank" rel="noopener"><i>${ICONS[k]}</i><span>${NAMES[k]}</span></a>`).join("")
      + `<button class="js-b js-copy" type="button"><i>${ICONS.copy}</i><span>${lab.copy || "Copy"}</span></button>`
      + (navigator.share ? `<button class="js-b js-more" type="button"><i>${ICONS.more}</i><span>${lab.more || "More"}</span></button>` : "");
    el.querySelectorAll("a.js-b").forEach((a) => a.addEventListener("click", tracked));
    el.querySelector(".js-copy").addEventListener("click", (e) => {
      tracked();
      const done = () => { const s = e.currentTarget.querySelector("span"); s.textContent = lab.copied || "✓"; setTimeout(() => (s.textContent = lab.copy || "Copy"), 1500); };
      (navigator.clipboard ? navigator.clipboard.writeText((o.text ? o.text + "\n" : "") + o.url) : Promise.reject()).then(done, () => { prompt("", o.url); });
    });
    const more = el.querySelector(".js-more");
    if (more) more.addEventListener("click", () => { tracked(); navigator.share({ text: o.text || "", url: o.url }).catch(() => {}); });
  }
  // A picture of "my oasis" to post anywhere: name, dates and the invite link. Nothing here promises a prize or income.
  async function card(o) {
    const W = 1080, H = 1350, c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d"), rtl = !!o.rtl; if (rtl) g.direction = "rtl";
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#0b3d2e"); bg.addColorStop(1, "#0b1a2e"); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const rg = g.createRadialGradient(W / 2, 520, 40, W / 2, 520, 620); rg.addColorStop(0, "rgba(245,197,66,.35)"); rg.addColorStop(1, "rgba(245,197,66,0)"); g.fillStyle = rg; g.fillRect(0, 0, W, H);
    g.textAlign = "center"; g.fillStyle = "#fff";
    g.font = "bold 150px system-ui, sans-serif"; g.fillText("🌴", W / 2, 260);
    g.font = "bold 70px system-ui, sans-serif"; g.fillText("Pi Oasis", W / 2, 370);
    g.fillStyle = "#f5c542"; g.font = "bold 84px system-ui, sans-serif"; g.fillText(o.name, W / 2, 560, 960);
    g.fillStyle = "#fff"; g.font = "bold 150px system-ui, sans-serif"; g.fillText(o.dates, W / 2, 780, 960);
    g.font = "52px system-ui, sans-serif"; g.fillStyle = "#e6e6e6"; g.fillText(o.datesLabel, W / 2, 860);
    if (o.tier) { g.fillStyle = "#f5c542"; g.font = "bold 56px system-ui, sans-serif"; g.fillText(o.tier, W / 2, 970, 960); }
    g.fillStyle = "#cfd8dc"; g.font = "40px system-ui, sans-serif"; g.fillText(o.line, W / 2, 1120, 960);
    g.fillStyle = "#f5c542"; g.font = "bold 40px system-ui, sans-serif"; g.fillText(o.link, W / 2, 1220, 1000);
    g.fillStyle = "#8aa"; g.font = "30px system-ui, sans-serif"; g.fillText(o.foot, W / 2, 1290, 1000);
    const blob = await new Promise((r) => c.toBlob(r, "image/png"));
    const file = new File([blob], "pi-oasis.png", { type: "image/png" });
    tracked();
    if (navigator.canShare && navigator.canShare({ files: [file] })) { try { return await navigator.share({ files: [file], text: o.text, url: o.url }); } catch (e) { if (e && e.name === "AbortError") return; } }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "pi-oasis.png"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  window.JShare = { bar, links, withRef, card };
})();
