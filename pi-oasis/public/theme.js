// Two looks: the classic desert theme and the VIP theme (royal indigo and gold) for members. A member can switch any time.
(function () {
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => window.I18N.t(k, v);
  const G = window.OasisGame, btn = $("themeBtn");
  if (!G || !btn) return;
  const root = document.documentElement;
  let pref = null;
  try { pref = localStorage.getItem("oasis_theme"); } catch (e) {}
  const member = () => { const a = G.account; if (!a) return false; const n = Date.now(); return a.tierId === "partner" || a.vipUntil > n || a.vipcUntil > n; };
  function apply() {
    const vip = member() && pref !== "classic";
    root.setAttribute("data-theme", vip ? "vip" : "classic");
    btn.textContent = vip ? "👑" : "🎨";
    btn.setAttribute("aria-label", t("th.t"));
    const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.setAttribute("content", vip ? "#241a4a" : "#0f6b4a");
  }
  btn.addEventListener("click", () => {
    if (!member()) { G.toast(t("th.locked")); const x = document.querySelector("[data-tab=vip]"); if (x) x.click(); return; }
    pref = root.getAttribute("data-theme") === "vip" ? "classic" : "vip";
    try { localStorage.setItem("oasis_theme", pref); } catch (e) {}
    apply(); G.toast(t(pref === "vip" ? "th.vip" : "th.classic"));
  });
  document.addEventListener("langchange", apply);
  document.addEventListener("pointerdown", () => { const v = root.getAttribute("data-theme") === "vip"; if (v !== (member() && pref !== "classic")) apply(); }, { passive: true });
  apply();
  let k = 0; const w = setInterval(() => { if (G.account) { clearInterval(w); apply(); } else if (++k > 60) clearInterval(w); }, 1000);
})();
