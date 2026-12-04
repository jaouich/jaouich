// 💳 Pi Oasis Pay: the player's card (tier art, name, game number) and every balance of his in one place.
(function () {
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => window.I18N.t(k, v);
  const G = window.OasisGame, Pi = window.PiBridge;
  if (!G || !$("payCard")) return;
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmtN = (n) => Number(n).toLocaleString("en-US");
  const pi = (n) => (Math.round(Number(n) * 1e4) / 1e4).toString();
  let d = null, flipped = false, busy = false;
  const thru = (ms, life) => { if (life) return "∞"; if (!ms) return "--/--"; const x = new Date(ms); return String(x.getUTCMonth() + 1).padStart(2, "0") + "/" + String(x.getUTCFullYear()).slice(2); };
  const faceName = (x) => (x.face === "royal" ? t("pay.face.royal") : x.face === "black" ? t("pay.face.black") : t("tier." + x.tier));
  const short = (a) => (a ? a.slice(0, 6) + "…" + a.slice(-6) : "");

  async function load() {
    if (!G.account) { d = null; return render(); }
    try { d = await Pi.pay(); } catch (e) { G.toast(e.message); }
    render();
  }
  function card() {
    const p = d.perks;
    return `<div class="pc-wrap"><div class="pc-card ${flipped ? "flip" : ""}" data-pay="flip" role="button" tabindex="0" aria-label="${t("pay.flip")}">
      <div class="pc-side pc-front face-${d.face}"><img src="cards/${d.face}.webp" alt="" decoding="async">
        <span class="pc-brand">Pi Oasis Pay · ${esc(faceName(d))}</span>
        <span class="pc-num" dir="ltr">${esc(d.number)}</span>
        <span class="pc-hold"><small>${t("pay.hold")}</small>${esc(d.holder)}</span>
        <span class="pc-thru"><small>${t("pay.valid")}</small><b dir="ltr">${thru(d.until, d.lifetime)}</b></span></div>
      <div class="pc-side pc-back"><img src="cards/back.webp" alt="" decoding="async">
        <span class="pc-perks">${t("pay.perks", { s: p.slots, b: Math.round(p.boost * 100), c: p.camels, d: p.daily })}${p.royalCards ? "<br>" + t("pay.royal", { n: p.royalCards, b: Math.round(p.royalBoost * 100) }) : ""}</span>
        <span class="pc-addr" dir="ltr">${d.wallet ? esc(short(d.wallet)) : t("pay.noaddr")}</span></div></div></div>
      <p class="pc-hint">${t("pay.flip")}</p>`;
  }
  function body() {
    const b = d.balances, x = d.pi, canWd = x.held && d.wallet && x.waiting >= x.minWithdraw;
    return card() + `<div class="pc-actions"><button class="btn gold" data-pay="up" type="button">⬆️ ${t("pay.up")}</button><button class="btn" data-pay="gift" type="button">🎁 ${t("pay.gift")}</button></div>
      <h3>${t("pay.bal")}</h3>
      <div class="pc-grid"><span>🌴<b>${fmtN(b.dates)}</b><small>${t("pay.dates")}</small></span><span>🪙<b>${fmtN(b.coins)}</b><small>${t("pay.coins")}</small></span><span>💠<b>${fmtN(b.jry)}</b><small>${t("pay.jry")}</small></span><span>🎡<b>${fmtN(b.spins)}</b><small>${t("pay.spins")}</small></span></div>
      <h3>π ${t("pay.pi")}</h3>
      <div class="pc-list"><div><span>${t("pay.paidin")}</span><b dir="ltr">${pi(x.paidIn)} π</b></div><div><span>${t("pay.won")}</span><b dir="ltr">${pi(x.won)} π</b></div>
        <div><span>⏳ ${t("pay.waiting")}</span><b dir="ltr">${pi(x.waiting)} π</b></div><div><span>📤 ${t("pay.req")}</span><b dir="ltr">${pi(x.requested)} π</b></div>
        <div><span>✅ ${t("pay.sent")}</span><b dir="ltr">${pi(x.sent)} π</b></div>${x.spent > 0 ? `<div><span>🛒 ${t("pay.spent")}</span><b dir="ltr">${pi(x.spent)} π</b></div>` : ""}</div>
      ${canWd ? `<button class="btn gold pc-wd" data-pay="wd" type="button" ${busy ? "disabled" : ""}>📤 ${t("pay.wd")}</button>` : ""}
      <label class="pc-wl">${t("pay.wallet")}<input id="pcAddr" dir="ltr" autocomplete="off" spellcheck="false" placeholder="G…" value="${esc(d.wallet || "")}"></label>
      <button class="btn small" data-pay="save" type="button">${t("pay.save")}</button>
      <p class="pc-note">⚠️ ${t("pay.warn")}</p><p class="pc-note">${t("pay.note")}</p>`;
  }
  function render() {
    const el = $("payCard");
    if (el.classList.contains("hidden")) return;
    const inner = !G.account ? `<p class="jm-note">${t("t.loginFirst")}</p>` : !d ? `<p class="jm-note">…</p>` : body();
    el.innerHTML = `<header class="jm-head"><button class="jm-back" data-pay="close" type="button">‹ ${t("jm.back")}</button><b>💳 ${t("pay.t")}</b><span></span></header><div class="jm-body">${inner}</div>`;
  }
  $("payCard").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-pay]"); if (!b) return;
    const a = b.dataset.pay;
    if (a === "close") { $("payCard").classList.add("hidden"); return; }
    if (a === "flip") { flipped = !flipped; const c = $("payCard").querySelector(".pc-card"); if (c) c.classList.toggle("flip", flipped); return; }
    if (a === "up") { $("payCard").classList.add("hidden"); const x = document.querySelector("[data-tab=vip]"); if (x) x.click(); return; }
    if (a === "gift") { $("payCard").classList.add("hidden"); const x = $("boxOpen"); if (x) x.click(); return; }
    try {
      if (a === "save") { const r = await Pi.wallet(($("pcAddr").value || "").trim()); if (r.account) G.setAccount(r.account); G.toast(t("pay.saved")); await load(); }
      if (a === "wd") { busy = true; render(); const r = await Pi.piWithdraw(); if (r.account) G.setAccount(r.account); busy = false; G.toast(t("pay.wdok")); await load(); }
    } catch (err) { busy = false; G.toast(err.message); render(); }
  });
  $("payOpen").addEventListener("click", () => { $("payCard").classList.remove("hidden"); render(); load(); });
  document.addEventListener("langchange", render);
})();
