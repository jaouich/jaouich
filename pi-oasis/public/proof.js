// 🔎 Proof of payouts: always shows the total Pi won in weekly prizes and the total Pi sent to wallets, with real transactions anyone can check.
(function () {
  const t = (k, v) => window.I18N.t(k, v);
  const esc = (x) => String(x == null ? "" : x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const n3 = (x) => (Math.round(Number(x || 0) * 1000) / 1000).toLocaleString("en-US", { maximumFractionDigits: 3 });
  let data = null, loading = null;
  async function load() {
    if (loading) return loading;
    loading = fetch("/api/transparency").then((r) => r.json()).then((d) => { data = d; refresh(); return d; }).catch(() => null).finally(() => { loading = null; });
    return loading;
  }
  function strip() {
    if (!data) return `<div class="pf-strip" data-pf-slot></div>`;
    return `<button class="pf-strip" data-proof type="button"><span>🏆 ${t("pf.won")}: <b dir="ltr">${n3(data.won)} π</b></span><span>✅ ${t("pf.sent")}: <b dir="ltr">${n3(data.sent)} π</b></span><em>${t("pf.see")} ›</em></button>`;
  }
  function refresh() { document.querySelectorAll("[data-pf-slot]").forEach((el) => { el.outerHTML = strip(); }); document.querySelectorAll(".pf-strip[data-proof]").forEach((el) => { el.innerHTML = strip().replace(/^<button[^>]*>|<\/button>$/g, ""); }); }
  function dt(ms) { return new Date(ms).toISOString().slice(0, 10); }
  function panel() {
    const d = data;
    if (!d) return `<p class="jm-note">…</p>`;
    const rows = d.recent.length ? d.recent.map((r) => `<div class="ct-row"><i dir="ltr">${dt(r.at)}</i><span><b>${esc(r.username || "?")}</b>${r.address ? ` <small dir="ltr">${esc(r.address)}</small>` : ""}</span><em dir="ltr">${n3(r.pi)} π</em>
      ${r.explorer ? `<a class="pf-link" href="${esc(r.explorer)}" target="_blank" rel="noopener noreferrer">${t("pf.explorer")} ↗</a>` : `<small class="pf-np">${t("pf.noProof")}</small>`}</div>`).join("") : `<p class="jm-note">${t("pf.none")}</p>`;
    return `<div class="pf-grid">
      <div><small>${t("pf.won")}</small><b dir="ltr">${n3(d.won)} π</b></div>
      <div class="ok"><small>${t("pf.sent")}</small><b dir="ltr">${n3(d.sent)} π</b></div>
      <div><small>${t("pf.requested")}</small><b dir="ltr">${n3(d.requested)} π</b></div>
      <div><small>${t("pf.waiting")}</small><b dir="ltr">${n3(d.waiting)} π</b></div>
      <div><small>${t("pf.used")}</small><b dir="ltr">${n3(d.usedInGame)} π</b></div>
      <div><small>${t("pf.players")}</small><b>${d.players} · ${d.weeks} ${t("pf.weeks")}</b></div></div>
      <h3 class="cp-h">${t("pf.recent")}</h3>${rows}
      <p class="jm-note">${t("pf.src")}</p><p class="jm-note">${t("pf.note")}</p>`;
  }
  function open() {
    let el = document.getElementById("proof");
    if (!el) { el = document.createElement("div"); el.id = "proof"; el.className = "media court"; document.body.appendChild(el); }
    const draw = () => { el.innerHTML = `<div class="jm-head"><b>🔎 ${t("pf.title")}</b><button class="btn small" data-pf-close>✕</button></div><div class="jm-body">${panel()}</div>`; };
    el.classList.remove("hidden"); draw(); load().then(draw);
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-proof]")) return open();
    if (e.target.closest("[data-pf-close]")) { const el = document.getElementById("proof"); if (el) el.classList.add("hidden"); }
  });
  window.OasisProof = { html: strip, load, open, refresh };
  // the strip also sits in the weekly prize banner of the Ranking tab
  function mount() {
    const tb = document.getElementById("prizeTable");
    if (tb && !document.getElementById("proofRank")) { const d = document.createElement("div"); d.id = "proofRank"; d.innerHTML = strip(); tb.parentNode.insertBefore(d, tb); }
  }
  const go = () => { mount(); load(); };
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", go) : go();
  document.addEventListener("langchange", () => { refresh(); });
})();
