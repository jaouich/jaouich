// Entry notice: dates, points and coins are counted in the planned distribution. Loaded late, shown once, closed with the X.
(function () {
  const ID = "oasis_notice_air1";
  try { if (localStorage.getItem(ID)) return; } catch (e) {}
  const T = {
    en: { t: "Planned distribution", d: "Your dates, points and coins are what we plan to count when working out each player's share of the coins distributed after Pi Network launches our coin. Details and rules will be announced later. This is not a promise of any value.", x: "Close" },
    ar: { t: "التوزيع المخطَّط", d: "تمورك ونقاطك وعملاتك هي ما نخطّط لاحتسابه عند تحديد حصة كل لاعب من العملات التي ستُوزَّع بعد أن تُطلق شبكة Pi عملتنا. سنعلن التفاصيل والقواعد لاحقًا. هذا ليس وعدًا بأي قيمة.", x: "إغلاق" },
    fr: { t: "Distribution prévue", d: "Tes dattes, tes points et tes pièces sont ce que nous prévoyons de compter pour déterminer la part de chaque joueur dans les pièces distribuées après le lancement de notre pièce par Pi Network. Les détails et les règles seront annoncés plus tard. Ce n'est pas une promesse de valeur.", x: "Fermer" }
  };
  function show() {
    if (document.getElementById("airNotice")) return;
    const host = document.getElementById("payBanner"); if (!host || !host.parentNode) return;
    let l = "en"; try { l = (window.I18N && window.I18N.lang) || localStorage.getItem("oasis_lang") || "en"; } catch (e) {}
    const s = T[l] || T.en, el = document.createElement("div");
    el.id = "airNotice"; el.className = "air-notice"; el.setAttribute("role", "note"); if (l === "ar") el.dir = "rtl";
    el.innerHTML = `<i>🪂</i><span><b></b><small></small></span><button type="button"></button>`;
    el.querySelector("b").textContent = s.t; el.querySelector("small").textContent = s.d;
    const b = el.querySelector("button"); b.textContent = "✕"; b.setAttribute("aria-label", s.x);
    b.onclick = () => { try { localStorage.setItem(ID, "1"); } catch (e) {} el.remove(); };
    host.parentNode.insertBefore(el, host);
  }
  if (document.readyState === "complete") show(); else addEventListener("load", show);
})();
