// "What's new" card on the home page: shown once per version, dismissed with ✕ (remembered on the phone).
(function () {
  const el = document.getElementById("whatsNew"); if (!el || !window.I18N) return;
  const V = "2026-12-11", K = "oasis_wn_seen";
  const t = (k) => window.I18N.t(k);
  let seen = ""; try { seen = localStorage.getItem(K) || ""; } catch (e) {}
  function draw() {
    if (seen === V) return el.classList.add("hidden");
    el.classList.remove("hidden");
    el.innerHTML = `<div class="dc-head"><b>✨ ${t("wn.t")}</b><button class="dc-more" data-wn="x" type="button" aria-label="${t("help.close")}">✕</button></div>
      <ul><li>${t("wn.1")}</li><li>${t("wn.2")}</li><li>${t("wn.3")}</li></ul>`;
  }
  el.addEventListener("click", (e) => { if (!e.target.closest("[data-wn]")) return; try { localStorage.setItem(K, V); } catch (x) {} seen = V; draw(); });
  document.addEventListener("langchange", draw);
  draw();
})();
