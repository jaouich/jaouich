// 🏭 Robot economy screen part: four factories + the player market (offers and swaps). Mounted inside the Robots screen.
// The server decides everything (robots-logic.js + /api/robots/market*); this file only shows and sends the player's choices.
(function () {
  const t = (k, v) => window.I18N.t(k, v);
  const G = window.OasisGame, Pi = window.PiBridge, RL = window.RobotsLogic;
  if (!G || !RL) return;
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmtN = (n) => Number(n).toLocaleString("en-US");
  const GI = { grain: "🌾", steel: "⚙️", engine: "🔧" }, FI = { farm: "🌾", arms: "⚙️", car: "🚗", trade: "🏬" };
  let M = null, box = null, busy = false, loading = false, msg = "";
  const S = () => window.RobotsScreen;
  const good = (g) => `${GI[g]} ${t("ec.g." + g)}`;
  const opts = (sel) => RL.GOODS.map((g) => `<option value="${g}" ${g === sel ? "selected" : ""}>${good(g)}</option>`).join("");
  const cdw = (at) => `<span data-cd="${at}">${S() ? S().left(at) : ""}</span>`;
  function factHtml(V) {
    const stock = RL.GOODS.map((g) => `<span>${GI[g]} <b data-count="${V.stock[g]}" data-ck="ec.${g}">${fmtN(V.stock[g])}</b><small>${t("ec.g." + g)}</small></span>`).join("");
    const rows = V.fac.map((f) => {
      const d = f.good ? t("ec.f." + f.id + ".d", { r: f.lv ? f.rate : "—", s: f.store || "—" }) : t("ec.f.trade.d", { s: V.slots, x: (V.tax * 100).toFixed(1).replace(/\.0$/, "") });
      const c = f.next, busyQ = !!V.fq;
      const btn = f.lv >= f.max ? "✅" : `<button class="btn small gold" data-eco="fbuild" data-id="${f.id}" ${busyQ ? "disabled" : ""}>${f.lv ? t("ec.up") : t("ec.build")} · ${fmtN(c.dates)} 🌴${c.steel ? " + " + c.steel + " ⚙️" : ""} · ${Math.round(c.ms / 60000)}m</button>`;
      return `<div class="ct-row"><i>${FI[f.id]}</i><span><b>${t("ec.f." + f.id)} · ${t("rb.lv", { n: f.lv, m: f.max })}</b><small>${d}</small></span><em>${btn}</em></div>`;
    }).join("");
    return `<h4>🏭 ${t("ec.t")}</h4><p class="jm-note">${t("ec.how")}</p><div class="rb-stats">${stock}</div>${V.fq ? `<p class="jm-note">⏳ ${t("ec.f." + V.fq.id)} → ${cdw(V.fq.end)}</p>` : ""}${rows}<p class="jm-note">${t("ec.units")}</p>`;
  }
  function marketHtml(V) {
    if (!M) return `<h4>🛒 ${t("ec.mkt")}</h4><p class="jm-note">…</p>`;
    const ib = M.inbox, has = ib.dates + ib.grain + ib.steel + ib.engine > 0;
    const inbox = has ? `<p class="jm-note">📥 ${t("ec.inbox", { d: fmtN(ib.dates), g: ib.grain, s: ib.steel, e: ib.engine })} <button class="btn small gold" data-eco="collect">${t("ec.collect")}</button></p>` : "";
    const tradeOk = M.slots > 0;
    const form = tradeOk ? `<div class="ct-row"><span><b>${t("ec.sell")}</b><small>${t("ec.sellD", { s: M.slots, x: (M.tax * 100).toFixed(1).replace(/\.0$/, "") })}</small>
        <select id="ecoItem">${opts("steel")}</select> <input id="ecoQty" type="number" min="1" max="500" value="10" style="width:64px"> × <input id="ecoPrice" type="number" min="1" value="${M.ref.steel}" style="width:64px"> 🌴
        <small>${t("ec.ref", { g: RL.GOODS.map((g) => GI[g] + " " + M.ref[g]).join(" · ") })}</small></span><em><button class="btn small gold" data-eco="list">${t("ec.listIt")}</button></em></div>` : `<p class="jm-note">${t("ec.needTrade")}</p>`;
    const offers = M.list.length ? M.list.map((o) => `<div class="ct-row"><i>${GI[o.item]}</i><span><b>${o.qty} × ${t("ec.g." + o.item)} · ${fmtN(o.price)} 🌴</b><small>${esc(o.name)}${o.mate ? " 🤝" : ""} · ${cdw(o.left)}</small></span><em>${o.mine ? `<button class="btn small" data-eco="cancel" data-id="${o.id}">${t("ec.cancel")}</button>` : `<button class="btn small gold" data-eco="buy" data-id="${o.id}" data-q="1">×1</button> ${o.qty >= 10 ? `<button class="btn small gold" data-eco="buy" data-id="${o.id}" data-q="10">×10</button>` : ""}`}</em></div>`).join("") : `<p class="jm-note">${t("ec.none")}</p>`;
    const swapForm = tradeOk ? `<div class="ct-row"><span><b>${t("ec.swap")}</b><small>${t("ec.swapD")}</small>
        <select id="swGive">${opts("steel")}</select> <input id="swGq" type="number" min="1" max="200" value="10" style="width:56px"> ⇄ <select id="swWant">${opts("grain")}</select> <input id="swWq" type="number" min="1" max="200" value="20" style="width:56px">
        <input id="swTo" type="text" maxlength="40" placeholder="${t("ec.swapTo")}" style="width:110px"></span><em><button class="btn small gold" data-eco="swapNew">${t("ec.swapNew")}</button></em></div>` : "";
    const swaps = M.swaps.length ? M.swaps.map((x) => `<div class="ct-row"><i>⇄</i><span><b>${x.gq} ${GI[x.give]} ⇄ ${x.wq} ${GI[x.want]}</b><small>${esc(x.name)}${x.to ? " → @" + esc(x.to) : ""} · ${cdw(x.left)}</small></span><em>${x.mine ? `<button class="btn small" data-eco="swapCancel" data-id="${x.id}">${t("ec.cancel")}</button>` : `<button class="btn small gold" data-eco="swapAccept" data-id="${x.id}">${t("ec.accept")}</button>`}</em></div>`).join("") : "";
    const deals = M.deals.length ? M.deals.slice(0, 8).map((d) => `<p class="jm-note">${d.kind === "m" ? "🛒" : "⇄"} ${esc(d.bname)} ⇐ ${esc(d.sname)} · ${d.qty} ${GI[d.item]}${d.value ? " · " + fmtN(d.value) + " 🌴" : ""}</p>`).join("") : `<p class="jm-note">${t("ec.deals0")}</p>`;
    return `<h4>🛒 ${t("ec.mkt")}</h4><p class="jm-note">${t("ec.mktD", { q: M.buyLeft.q, v: fmtN(M.buyLeft.v) })}</p>${M.top ? `<p class="jm-note">🏆 ${t("ec.top", { n: esc(M.top.name), d: M.top.n })}</p>` : ""}${msg ? `<p class="jm-note">${msg}</p>` : ""}${inbox}${form}${offers}${swapForm}${swaps}<h4>🧾 ${t("ec.deals")}</h4>${deals}<p class="jm-note">${t("ec.fair")}</p>`;
  }
  function paint() {
    if (!box || !S() || !S().V) return;
    const keep = box.closest(".jm-body"), sc = keep ? keep.scrollTop : 0;
    box.innerHTML = factHtml(S().V) + marketHtml(S().V);
    if (keep && sc) keep.scrollTop = sc;
    if (window.Joy) window.Joy.countUp(box);
  }
  async function refresh() {
    if (loading || !G.account) return; loading = true;
    try { M = (await Pi.robotsMarket()).market; } catch (e) { M = null; } finally { loading = false; }
    paint();
  }
  async function market(call) {
    if (busy) return; busy = true;
    try {
      const r = await call(); M = r.market; msg = "";
      const J = window.Joy; if (J && r.got) { J.burst("small"); msg = J.say("work"); }
      if (S()) await S().reload();
    } catch (e) { G.toast(e.message); }
    finally { busy = false; paint(); }
  }
  const val = (id) => { const e = document.getElementById(id); return e ? e.value : ""; };
  document.addEventListener("click", async (e) => {
    const b = e.target.closest ? e.target.closest("[data-eco]") : null; if (!b || !box || !box.contains(b)) return;
    const a = b.dataset.eco, id = Number(b.dataset.id);
    if (a === "fbuild") { if (busy) return; busy = true; try { await S().act({ type: "fbuild", id: b.dataset.id }); } finally { busy = false; } }
    else if (a === "list") market(() => Pi.robotsMarketList({ item: val("ecoItem"), qty: Number(val("ecoQty")), price: Number(val("ecoPrice")) }));
    else if (a === "buy") market(() => Pi.robotsMarketBuy({ id, qty: Number(b.dataset.q) }));
    else if (a === "cancel") market(() => Pi.robotsMarketCancel({ id }));
    else if (a === "collect") market(() => Pi.robotsMarketCollect());
    else if (a === "swapNew") market(() => Pi.robotsSwapNew({ give: val("swGive"), gq: Number(val("swGq")), want: val("swWant"), wq: Number(val("swWq")), to: val("swTo") }));
    else if (a === "swapAccept") market(() => Pi.robotsSwapAccept({ id }));
    else if (a === "swapCancel") market(() => Pi.robotsSwapCancel({ id }));
  });
  document.addEventListener("change", (e) => { if (e.target && e.target.id === "ecoItem" && M) { const p = document.getElementById("ecoPrice"); if (p) p.value = M.ref[e.target.value]; } });
  window.RobotsEco = { mount(el) { box = el; if (!el) return; paint(); if (!M) refresh(); }, refresh };
  document.addEventListener("langchange", paint);
})();
