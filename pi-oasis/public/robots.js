// 🤖 Robot Invasion screen: shows the oasis defence, the next robot wave, the camps to raid and the Robot War ranking.
// All rules are decided by the server (robots-logic.js); this page only shows and sends the player's choices.
(function () {
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => window.I18N.t(k, v);
  const RL = window.RobotsLogic, G = window.OasisGame, Pi = window.PiBridge;
  if (!RL || !G) return;
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmtN = (n) => Number(n).toLocaleString("en-US");
  const ICON = { guard: "🪖", shooter: "🔫", tower: "🗼" };
  let open = false, V = null, top = null, busy = false, timer = 0, offset = 0, notes = [];

  const seen = (k) => { try { localStorage.setItem("oasis_seen_" + k, "1"); } catch (e) {} document.querySelectorAll(".hub-new[data-new=" + k + "]").forEach((x) => x.remove()); };
  async function load(act) {
    if (!G.account) { V = null; return render(); }
    try {
      const r = act ? await Pi.robotsAct(act) : await Pi.robots();
      V = r.robots; offset = r.now - Date.now();
      notes = [];
      (r.missed || []).forEach((m) => notes.push(m.ok ? t("rb.n.win", { d: fmtN(m.d) }) : m.d ? t("rb.n.lose", { d: fmtN(-m.d) }) : t("rb.n.safe")));
      if (r.res && act && act.type === "raid") notes.push(r.res.win ? t("rb.n.rwin", { d: fmtN(r.res.d) }) : t("rb.n.rlose"));
      if (G.S && V) { G.S.dates = V.dates; G.render(); }
    } catch (e) { G.toast(e.message); }
    try { top = (await Pi.robotsTop()).top; } catch (e) {}
    render();
  }
  const left = (at) => { const s = Math.max(0, Math.ceil((at - (Date.now() + offset)) / 1000)); return s >= 3600 ? Math.floor(s / 3600) + "h " + Math.floor((s % 3600) / 60) + "m" : Math.floor(s / 60) + "m " + (s % 60) + "s"; };
  const cd = (at) => `<span data-cd="${at}">${left(at)}</span>`;
  function tick() { const el = $("robots"); if (!open || el.classList.contains("hidden")) return; el.querySelectorAll("[data-cd]").forEach((x) => { x.textContent = left(Number(x.dataset.cd)); }); }
  function advice() {
    if (!V) return "";
    if (V.units === 0) return t("rb.tip.none");
    if (V.power < V.wave.power) return t("rb.tip.low", { n: V.wave.power - V.power });
    if (!V.raidAt) return t("rb.tip.raid");
    return t("rb.tip.ok");
  }
  function render() {
    const el = $("robots");
    if (!open || el.classList.contains("hidden")) return;
    let body;
    if (!G.account) body = `<p class="jm-note">${t("t.loginFirst")}</p>`;
    else if (!V) body = `<p class="jm-note">…</p>`;
    else {
      body = `<p class="jm-note">${t("rb.how")}</p>
        <div class="rb-stats"><span>🛡️ <b>${fmtN(V.power)}</b><small>${t("rb.power")}</small></span><span>🤖 <b>${fmtN(V.wave.power)}</b><small>${t("rb.next", { t: cd(V.wave.at) })}</small></span><span>🏅 <b>${fmtN(V.rp)}</b><small>${t("rb.rp")}</small></span></div>
        ${V.shield ? `<p class="jm-note">🛡️ ${t("rb.shield", { t: cd(V.shield) })}</p>` : ""}
        <p class="jm-note rb-tip">💡 ${advice()}</p>
        ${notes.map((x) => `<p class="jm-note">${x}</p>`).join("")}
        <h4>🪖 ${t("rb.units")}</h4>` +
        V.prices.map((p) => `<div class="ct-row"><i>${ICON[p.id]}</i><span><b>${t("rb.u." + p.id)} × ${V.u[p.id]}</b><small>+${p.def} ${t("rb.power")} · ${fmtN(p.cost)} 🌴</small></span><em><button class="btn small gold" data-rb="build" data-id="${p.id}">${t("rb.build")}</button> ${V.u[p.id] ? `<button class="btn small" data-rb="sell" data-id="${p.id}">${t("rb.sell", { d: fmtN(p.sell) })}</button>` : ""}</em></div>`).join("") +
        `<h4>🏕️ ${t("rb.camps")}</h4><p class="jm-note">${t("rb.campsD", { n: fmtN(V.lootLeft) })}</p>` +
        V.camps.map((c) => `<div class="ct-row"><i>🏕️</i><span><b>${t("rb.camp", { k: c.k })}</b><small>${t("rb.power")} ${fmtN(c.power)} · +${fmtN(c.loot)} 🌴</small></span><em><button class="btn small gold" data-rb="raid" data-k="${c.k}" ${V.raidAt ? "disabled" : ""}>${V.raidAt ? cd(V.raidAt) : t("rb.raid")}</button></em></div>`).join("") +
        `<h4>📜 ${t("rb.log")}</h4>` + (V.log.length ? V.log.map((e) => `<p class="jm-note">${e.k === "r" ? "🏕️" : "🤖"} ${e.ok ? "✅" : "❌"} ${e.d ? (e.d > 0 ? "+" : "") + fmtN(e.d) + " 🌴" : ""} ${e.p ? "· " + (e.p > 0 ? "+" : "") + e.p + " 🏅" : ""}</p>`).join("") : `<p class="jm-note">${t("rb.log0")}</p>`) +
        `<h4>🏆 ${t("rb.top")}</h4><p class="jm-note">${t("rb.topD")}</p>` + ((top || []).length ? top.map((x, i) => `<div class="ct-row"><i>${i + 1}</i><span><b>${esc(x.name)}</b><small>${t("rb.power")} ${fmtN(x.power)}</small></span><em dir="ltr">${fmtN(x.rp)} 🏅</em></div>`).join("") : `<p class="jm-note">${t("rb.top0")}</p>`) +
        `<p class="jm-note">${t("rb.fair")}</p>`;
    }
    const old = el.querySelector(".jm-body"), sc = old ? old.scrollTop : 0;
    el.innerHTML = `<header class="jm-head"><button class="jm-back" data-rb="close">‹ ${t("jm.back")}</button><b>🤖 ${t("rb.t")}</b><span></span></header><div class="jm-body">${body}</div>`;
    if (sc) el.querySelector(".jm-body").scrollTop = sc;
  }
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-rb]"); if (!b || !$("robots").contains(b) || busy) return;
    const a = b.dataset.rb;
    if (a === "close") { open = false; clearInterval(timer); $("robots").classList.add("hidden"); return; }
    busy = true;
    try {
      if (a === "build") await load({ type: "build", id: b.dataset.id, n: 1 });
      else if (a === "sell") await load({ type: "sell", id: b.dataset.id, n: 1 });
      else if (a === "raid") await load({ type: "raid", k: Number(b.dataset.k) });
    } finally { busy = false; }
  });
  $("robotsOpen").addEventListener("click", () => { seen("robots"); open = true; notes = []; $("robots").classList.remove("hidden"); render(); load(); clearInterval(timer); timer = setInterval(tick, 1000); });
  document.addEventListener("langchange", render);
})();
