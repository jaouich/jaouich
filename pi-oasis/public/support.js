// 💛 Support the project with crypto (for players without Pi) + buy cards with crypto. Every transaction is checked by hand by the owner; rewards follow.
(function () {
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => window.I18N.t(k, v);
  const L = window.OasisLogic, G = window.OasisGame, Pi = window.PiBridge;
  if (!L || !G || !$("support")) return;
  const FT = (window.OASIS_CONFIG && window.OASIS_CONFIG.FEATURES) || {};
  if (FT.crypto === false || !(L.CRYPTO.EVM || L.CRYPTO.BTC)) { const b = $("supportOpen"); if (b) b.remove(); return; } // no wallets configured: no support tile
  const C = L.CRYPTO, F = L.SUPPORT_FREE, fmtN = (n) => Number(n).toLocaleString("en-US");
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  let tab = "support", net = "bsc", kind = "bbox", tier = 1, mine = [], busy = false;
  const addr = (n) => (C.NETS.find((x) => x.id === n).addr === "BTC" ? C.BTC : C.EVM);
  const price = () => (kind === "partner" ? L.PARTNER_PI : kind === "bbox" ? tier : (L.CARS.of(tier) || { price: 0 }).price) * C.USD_PER_PI;
  const stat = { pending: "sp.st.pending", approved: "sp.st.approved", rejected: "sp.st.rejected", grant_failed: "sp.st.pending" };

  function netBox() {
    const N = C.NETS.find((x) => x.id === net);
    return `<div class="sp-nets">${C.NETS.map((x) => `<button type="button" data-sp="net" data-n="${x.id}" class="${x.id === net ? "on" : ""}">${x.name}</button>`).join("")}</div>
      <div class="sp-addr"><small>${t("sp.send", { net: N.name, sym: N.sym })}</small><code dir="ltr" id="spAddr">${addr(net)}</code>
        <button class="btn small gold" data-sp="copy">${t("sp.copy")}</button></div>
      <p class="sp-warn">⚠️ ${t("sp.warn", { net: N.name })}</p>`;
  }
  function form(needUsd) {
    return `<div class="sp-form"><label>${t("sp.tx")}<input id="spTx" dir="ltr" placeholder="${net === "btc" ? "a1b2…(64)" : "0x…(66)"}" autocomplete="off" spellcheck="false"></label>
      <label>${t("sp.usd")}<input id="spUsd" type="number" inputmode="decimal" min="${needUsd || C.MIN_USD}" step="0.01" dir="ltr" value="${needUsd || ""}"></label>
      <button class="btn gold" data-sp="send" ${busy ? "disabled" : ""}>${t("sp.sent")}</button></div>`;
  }
  function supportTab() {
    return `<p class="jm-note">${t("sp.intro")}</p>
      <div class="sp-reward"><b>🎁 ${t("sp.reward.t")}</b><small>${t("sp.reward.d", { j: fmtN(F.JRY), d: fmtN(F.DATES), u: C.USD_PER_PI })}</small></div>
      ${netBox()}${G.account ? form() : `<p class="jm-note">${t("t.loginFirst")}</p>`}`;
  }
  function buyTab() {
    const opts = kind === "bbox" ? L.BBOX.TIERS.map((b) => `<option value="${b.p}" ${b.p === tier ? "selected" : ""}>${t("n.c.box" + b.p)} · $${b.p * C.USD_PER_PI}</option>`).join("")
      : kind === "car" ? L.CARS.TIERS.map((c) => `<option value="${c.n}" ${c.n === tier ? "selected" : ""}>${t("n.c.car" + c.n)} · $${c.price * C.USD_PER_PI}</option>`).join("") : "";
    return `<p class="jm-note">${t("sp.buy.d")}</p>
      <div class="sp-nets">${["bbox", "car", "partner"].map((k) => `<button type="button" data-sp="kind" data-k="${k}" class="${k === kind ? "on" : ""}">${t("sp.k." + k)}</button>`).join("")}</div>
      ${kind !== "partner" ? `<select id="spTier" data-sp="tier">${opts}</select>` : ""}
      <p class="sp-price">${t("sp.price", { n: price() })}</p>${netBox()}${G.account ? form(price()) : `<p class="jm-note">${t("t.loginFirst")}</p>`}`;
  }
  function claimsTab() {
    return mine.length ? mine.map((c) => `<div class="ct-row"><i>#${c.id}</i><span><b>${t("sp.k." + c.kind)}${c.tier ? " " + c.tier : ""} · $${c.usd}</b><small>${C.NETS.find((x) => x.id === c.net).name}</small></span><em>${t(stat[c.status] || "sp.st.pending")}</em></div>`).join("") : `<p class="jm-note">${t("ct.empty")}</p>`;
  }
  function draw() {
    const el = $("support"); if (el.classList.contains("hidden")) return;
    const keep = el.querySelector(".jm-body"), top = keep ? keep.scrollTop : 0;
    const tabs = ["support", "buy", "mine"].map((k) => `<button data-sp="tab" data-t="${k}" class="${k === tab ? "on" : ""}">${t("sp.tab." + k)}</button>`).join("");
    el.innerHTML = `<header class="jm-head"><button class="jm-back" data-sp="close">‹ ${t("ct.back")}</button><b>💛 ${t("sp.title")}</b><span></span></header>
      <div class="ct-tabs">${tabs}</div><div class="jm-body">${tab === "support" ? supportTab() : tab === "buy" ? buyTab() : claimsTab()}
      <p class="jm-note">${t("sp.rules")}</p></div>`;
    const nb = el.querySelector(".jm-body"); if (nb && top) nb.scrollTop = top;
  }
  async function loadMine() { if (!G.account) return; try { mine = (await Pi.crypto()).mine; } catch (e) {} draw(); }
  document.addEventListener("click", async (e) => {
    if (e.target.closest("#supportOpen")) { $("support").classList.remove("hidden"); draw(); return loadMine(); }
    const b = e.target.closest("#support [data-sp]"); if (!b) return;
    const a = b.dataset.sp;
    if (a === "close") return $("support").classList.add("hidden");
    if (a === "tab") { tab = b.dataset.t; draw(); return tab === "mine" ? loadMine() : null; }
    if (a === "net") { net = b.dataset.n; return draw(); }
    if (a === "kind") { kind = b.dataset.k; tier = 1; return draw(); }
    if (a === "copy") { try { await navigator.clipboard.writeText(addr(net)); G.toast(t("t.copied")); } catch (x) { const r = document.createRange(); r.selectNode($("spAddr")); getSelection().removeAllRanges(); getSelection().addRange(r); } return; }
    if (a === "send") {
      if (busy) return; busy = true; draw();
      const body = { net, txid: ($("spTx").value || "").trim(), usd: Number($("spUsd").value), kind: tab === "buy" ? kind : "support", tier: tab === "buy" && kind !== "partner" ? tier : undefined };
      try { const r = await Pi.cryptoClaim(body); mine = r.mine; G.toast(t("sp.thanks")); tab = "mine"; } catch (x) { G.toast(x.message); }
      busy = false; draw();
    }
  });
  document.addEventListener("change", (e) => { if (e.target && e.target.id === "spTier") { tier = Number(e.target.value); draw(); } });
  document.addEventListener("langchange", draw);
})();
