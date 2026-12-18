// 🦊 Jerry the helper: today's plan built from the player's own state, answers to common questions (fixed texts, 3 languages),
// and the optional Jerry Assistant (5 Pi / 30 days): chores only, it never adds weekly-ranking points.
(function () {
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => window.I18N.t(k, v);
  const G = window.OasisGame, Pi = window.PiBridge, L = window.OasisLogic;
  if (!G || !L) return;
  const fmtN = (n) => Number(n).toLocaleString("en-US");
  let open = false, A = null, busy = false, msg = "";
  async function load() {
    if (!G.account) { A = null; return render(); }
    try { A = await Pi.assist(); } catch (e) { G.toast(e.message); }
    render();
  }
  function plan() {
    const S = G.S, now = G.now(), tips = [];
    if (!S) return tips;
    if (S.lastDaily !== L.dayId(now)) tips.push(t("gd.tip.daily"));
    if ((S.stakes || []).some((x) => x.end <= now)) tips.push(t("gd.tip.claim"));
    else if ((S.stakes || []).length < L.stakeSlots(S, 0) && S.dates >= L.C.MIN_STAKE) tips.push(t("gd.tip.stake"));
    if (S.palm && L.palmEnergy(S.palm, now) >= L.P.maxEnergy(S.palm.lv, S.palm.ec) * 0.9) tips.push(t("gd.tip.palm"));
    tips.push(t("gd.tip.robots"));
    return tips;
  }
  const until = (ts) => new Date(ts).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  function assistCard() {
    if (!A) return "";
    const U = A.units, on = A.until > 0;
    let h = `<h4>🤖 ${t("as.title")}</h4><p class="jm-note">${t("as.d", { p: A.price, d: A.days })}</p><p class="jm-note">${t("as.fair")}</p>`;
    if (on) {
      h += `<p class="jm-note">✅ ${t("as.active", { d: until(A.until) })}</p>
        <label class="jm-note"><input type="checkbox" id="asClaim" ${A.claim ? "checked" : ""}> ${t("as.claim")}</label>
        <p class="jm-note">${t("as.targets")}</p>
        <div class="rb-stats">${["guard", "shooter", "tower"].map((k) => `<span><input id="asU_${k}" type="number" inputmode="numeric" min="0" max="300" value="${U[k]}" style="width:70px"><small>${t("rb.u." + k)}</small></span>`).join("")}</div>
        <p><button class="btn small gold" data-gd="save">${t("as.save")}</button> <button class="btn small" data-gd="run">${t("as.run")}</button></p>`;
      if (A.last) h += `<p class="jm-note">${t("as.last", { c: A.last.claimed, b: A.last.built, d: new Date(A.last.at).toLocaleString() })}</p>`;
    }
    if (!on || A.until - A.now < 60 * 86400000) h += `<p><button class="btn small gold" data-gd="buy">${t(on ? "as.more" : "as.buy", { p: A.price })}</button></p>`;
    return h;
  }
  function render() {
    const el = $("guide");
    if (!open || el.classList.contains("hidden")) return;
    const faq = [1, 2, 3, 4, 5, 6].map((i) => `<details class="gd-q"><summary>${t("gd.q" + i)}</summary><p class="jm-note">${t("gd.a" + i)}</p></details>`).join("");
    const body = !G.account ? `<p class="jm-note">${t("t.loginFirst")}</p>` : `<h4>📋 ${t("gd.plan")}</h4>${plan().map((x) => `<p class="jm-note">• ${x}</p>`).join("")}${msg ? `<p class="jm-note">${msg}</p>` : ""}<h4>❓ ${t("gd.faq")}</h4>${faq}${assistCard()}`;
    const old = el.querySelector(".jm-body"), sc = old ? old.scrollTop : 0;
    el.innerHTML = `<header class="jm-head"><button class="jm-back" data-gd="close">‹ ${t("jm.back")}</button><b>🦊 ${t("gd.t")}</b><span></span></header><div class="jm-body">${body}</div>`;
    if (sc) el.querySelector(".jm-body").scrollTop = sc;
  }
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-gd]"); if (!b || !$("guide").contains(b) || busy) return;
    const a = b.dataset.gd;
    if (a === "close") { open = false; $("guide").classList.add("hidden"); return; }
    busy = true;
    try {
      if (a === "buy") { if (confirm(t("as.confirm", { p: A.price, d: A.days }))) { await Pi.buyAssist(); msg = t("as.bought"); await load(); } }
      else if (a === "save") { const o = { claim: $("asClaim").checked }; ["guard", "shooter", "tower"].forEach((k) => { o[k] = Number($("asU_" + k).value) || 0; }); A = await Pi.assistSet(o); msg = t("as.saved"); render(); }
      else if (a === "run") { A = await Pi.assistRun(); msg = t("as.done", { c: A.done.claimed, b: A.done.built }); render(); if (G.account) { try { const me = await Pi.me(); if (me && me.state) { G.S = me.state; G.render(); } } catch (x) {} } }
    } catch (x) { G.toast(x.message); } finally { busy = false; }
  });
  $("guideOpen").addEventListener("click", () => { try { localStorage.setItem("oasis_seen_guide", "1"); } catch (e) {} document.querySelectorAll(".hub-new[data-new=guide]").forEach((x) => x.remove()); open = true; msg = ""; $("guide").classList.remove("hidden"); render(); load(); });
  document.addEventListener("langchange", render);
})();
