// 🌴 The Date Palm: hit it to knock dates down (energy, levels, golden hits) + yield multipliers (Club > Shop).
(function () {
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => window.I18N.t(k, v);
  const L = window.OasisLogic, G = window.OasisGame, Pi = window.PiBridge;
  if (!L || !G || !$("palm")) return;
  const P = L.P, fmtN = (n) => Num.fmt(n);
  let pending = 0, timer = null, sending = false, last = 0;

  // Palm types: one per band of 3 levels (cosmetic only; the game rules do not depend on it).
  const TYPES = [
    { e: "🌱", b: "" }, { e: "🌴", b: "🏜️" }, { e: "🌴", b: "🍯" }, { e: "🌴", b: "💧" },
    { e: "🌴", b: "🌙" }, { e: "🌴", b: "👑" }, { e: "🌴", b: "💎" },
  ];
  const palmType = (lv) => { const i = Math.min(TYPES.length - 1, Math.max(0, Math.floor(lv / 3))); return { i, e: TYPES[i].e, b: TYPES[i].b }; };
  window.OasisPalm = { palmType, TYPES };

  // the animated scene lives in palm-art.js, loaded once the app is idle (keeps the first load small)
  const ver = (document.currentScript && document.currentScript.src.split("?v=")[1]) || "";
  const loadArt = () => { const sc = document.createElement("script"); sc.src = "palm-art.js" + (ver ? "?v=" + ver : ""); document.head.appendChild(sc); };
  // a moment after the first screen is up (keeps the first load small); the emoji shows until the scene is ready
  let artOn = false; const wantArt = () => { if (artOn) return; artOn = true; loadArt(); };
  window.addEventListener("load", () => setTimeout(wantArt, 2600));
  document.addEventListener("pointerdown", wantArt, { once: true, passive: true });
  const artKick = (g) => window.PalmArt && window.PalmArt.kick(g);
  const palm = () => { const s = G.S; if (!s.palm) s.palm = L.freshPalm(G.now()); return s.palm; };
  function draw() {
    const el = $("palm"), p = palm(), n = G.now(), e = L.palmEnergy(p, n), max = P.maxEnergy(p.lv, p.ec), acc = G.account;
    const mult = acc && acc.mult && acc.mult.until > Date.now() ? acc.mult : null;
    if (!el.firstChild) {
      el.innerHTML = `<h2>${t("palm.title")} <span id="pmBadge" class="pm-badge hidden"></span></h2>
        <button id="pmTree" class="pm-tree" type="button" aria-label="${t("palm.tap")}"><span class="pm-ring"></span><span class="pm-inner"></span><canvas id="pmCv" class="pm-cv" width="560" height="560"></canvas><span class="pm-e"></span><span class="pm-badge2"></span><small>${t("palm.tap")}</small></button>
        <div id="pmType" class="pm-type"></div>
        <div class="pm-bar"><i id="pmFill"></i><b id="pmTxt"></b></div>
        <div class="pm-row"><span id="pmLv"></span><button id="pmUp" class="btn small gold" type="button"></button></div>
        <button id="pmBoost" class="btn small gold pm-boost" type="button">⚡ ${t("pb.btn")}</button>
        <p class="hint">${t("palm.hint")}</p>`;
      $("pmBoost").addEventListener("click", openBoost);
      $("pmTree").addEventListener("pointerdown", hit);
      $("pmUp").addEventListener("click", upgrade);
    }
    $("pmFill").style.width = Math.round((100 * e) / max) + "%";
    $("pmTxt").textContent = `${t("palm.energy")} ${e} / ${max}`;
    $("pmLv").textContent = `${t("palm.lv", { n: p.lv + 1 })} · ${t("palm.per", { n: P.perHit(p.lv, p.pb) })}`;
    const up = $("pmUp"), maxed = p.lv >= P.MAX_LV;
    up.textContent = maxed ? t("palm.max") : `${t("palm.up")} · ${t("palm.upCost", { c: fmtN(P.upCost(p.lv)) })}`;
    up.disabled = maxed || G.S.dates < P.upCost(p.lv);
    const b = $("pmBadge");
    b.classList.toggle("hidden", !mult);
    if (mult) b.textContent = t("mult.badge", { f: mult.f });
    const ty = palmType(p.lv), tr = $("pmTree");
    if (tr.dataset.pt !== String(ty.i)) {
      tr.dataset.pt = ty.i;
      if (window.PalmArt) window.PalmArt.ti = ty.i; tr.querySelector(".pm-e").textContent = ty.e;
      tr.querySelector(".pm-badge2").textContent = ty.b;
    }
    $("pmType").textContent = `${t("palm.t" + ty.i)} · ${t("palm.lv", { n: p.lv + 1 })}`;
    tr.classList.toggle("tired", e <= 0);
  }
  function floatText(txt, gold) {
    const tree = $("pmTree"), f = document.createElement("span");
    f.className = "pm-float" + (gold ? " gold" : ""); f.textContent = txt;
    f.style.left = 30 + Math.random() * 40 + "%";
    tree.appendChild(f); setTimeout(() => f.remove(), 900);
  }
  function hit(ev) {
    ev.preventDefault();
    const acc = G.account, n = G.now(), p = palm();
    if (L.palmEnergy(p, n) <= 0) { G.toast(t("e.noEnergy")); return; }
    const tree = $("pmTree"); tree.classList.remove("shake"); void tree.offsetWidth; tree.classList.add("shake");
    let goldHit = false;
    try {
      const before = G.S.dates;
      const r = L.apply(G.S, { type: "pTap", n: 1 }, { now: n, tier: acc ? acc.tier : 0, mult: acc && acc.mult && acc.mult.until > Date.now() ? acc.mult.f : 1 });
      G.S = r.s;
      floatText("+" + fmtN(G.S.dates - before), r.palm && r.palm.gold);
      goldHit = !!(r.palm && r.palm.gold); artKick(goldHit);
      if (goldHit) G.burst();
    } catch (e) { return; }
    $("dates").textContent = Num.fmt(G.S.dates);
    draw();
    if (!acc) { clearTimeout(timer); timer = setTimeout(() => { G.saveGuest(); G.render(); }, 600); return; }
    pending++;
    if (!timer) timer = setTimeout(flush, 700);
  }
  async function flush() {
    timer = null;
    if (sending || !pending) { if (pending && !timer) timer = setTimeout(flush, 400); return; }
    sending = true;
    const n = Math.min(pending, P.MAX_BATCH); pending -= n;
    try {
      const r = await Pi.action({ type: "pTap", n });
      G.setClock(r.now); if (!pending) G.S = r.state;
      G.render();
    } catch (e) {
      pending = 0;
      if (e && e.code !== "noEnergy") G.toast(e.message);
      try { const r = await Pi.action({ type: "cityTick" }); G.setClock(r.now); G.S = r.state; G.render(); } catch (x) {}
    }
    sending = false;
    if (pending) timer = setTimeout(flush, 300);
  }
  async function upgrade() {
    const b = $("pmUp"); b.disabled = true;
    const before = palmType(palm().lv).i;
    try {
      if (!G.account) { const r = L.apply(G.S, { type: "pUp" }, { now: G.now(), tier: 0 }); G.S = r.s; G.saveGuest(); G.toast(G.msgText(r.msg)); }
      else { if (pending) await flush(); const r = await Pi.action({ type: "pUp" }); G.setClock(r.now); G.S = r.state; G.toast(G.msgText(r.msg)); G.burst(); }
    } catch (e) { G.toast(e.message); }
    const after = palmType(palm().lv).i;
    if (after > before) { G.toast(t("palm.newType", { n: t("palm.t" + after) })); G.burst(); }
    G.render();
  }

  // ---- Palm boosts bought with Pi: hit power, bigger energy tank, instant refill ----
  function boostBody() {
    const PP = L.PALMPI, p = palm(), acc = G.account, now = Date.now(), wait = p.fillAt && now - p.fillAt < PP.FILL_WAIT_MS ? Math.ceil((PP.FILL_WAIT_MS - (now - p.fillAt)) / 60000) : 0;
    const row = (k, id, price, txt, off) => `<div class="pb-row"><span>${txt}</span><button class="btn small gold" data-pb="${k}:${id}" ${off ? "disabled" : ""}>${price} π</button></div>`;
    const rg = p.rg || 0, pl = p.pl || 0;
    return `<p class="jm-note">${t("pb.now", { h: fmtN(P.perHit(p.lv, p.pb)), e: fmtN(P.maxEnergy(p.lv, p.ec)) })} ${t("pb.nowRg", { s: P.regenMs(rg) / 1000 })}</p>
      <h3 class="cp-h">🌴 ${t("pb.hit")}</h3>${PP.HIT.map((x) => row("hit", x.id, x.price, t("pb.hitN", { n: x.add }), (p.pb || 0) >= PP.HIT_MAX)).join("")}<small>${t("pb.hitMax", { n: PP.HIT_MAX })}</small>
      <h3 class="cp-h">🔋 ${t("pb.cap")}</h3>${PP.CAP.map((x) => row("cap", x.id, x.price, t("pb.capN", { n: x.add }), (p.ec || 0) >= PP.EC_MAX)).join("")}<small>${t("pb.capD")} ${t("pb.capMax", { n: PP.EC_MAX })}</small>
      <h3 class="cp-h">⏱️ ${t("pb.regen")}</h3>${row("regen", "", PP.REGEN_PRICE, t("pb.regenN", { a: rg, b: PP.RG_MAX }), rg >= PP.RG_MAX)}<small>${t("pb.regenD")}</small>
      <h3 class="cp-h">🌴 ${t("pb.lvl")}</h3>${row("lvl", "", PP.LVL_PRICE, t("pb.lvlN", { a: pl, b: PP.PL_MAX }), pl >= PP.PL_MAX || p.lv >= P.MAX_LV)}<small>${t("pb.lvlD")}</small>
      <h3 class="cp-h">⚡ ${t("pb.fill")}</h3>${row("fill", "", PP.FILL_PRICE, wait ? t("pb.fillWait", { m: wait }) : t("pb.fillN"), !!wait)}
      <p class="jm-note">${t("pb.warn")}</p>${acc ? "" : `<p class="jm-note">${t("t.loginFirst")}</p>`}`;
  }
  function openBoost() {
    let el = $("palmBoost");
    if (!el) { el = document.createElement("div"); el.id = "palmBoost"; el.className = "media court"; document.body.appendChild(el); }
    const drawB = () => { el.innerHTML = `<div class="jm-head"><b>⚡ ${t("pb.btn")}</b><button class="btn small" data-pbclose>✕</button></div><div class="jm-body">${boostBody()}</div>`; };
    el.classList.remove("hidden"); drawB(); el._draw = drawB;
  }
  document.addEventListener("click", async (e) => {
    if (e.target.closest("[data-pbclose]")) return $("palmBoost").classList.add("hidden");
    const b = e.target.closest("[data-pb]"); if (!b) return;
    if (!G.account) return G.toast(t("t.loginFirst"));
    const [k, id] = b.dataset.pb.split(":"), PP = L.PALMPI;
    const pk = k === "hit" ? PP.hitPack(id) : k === "cap" ? PP.capPack(id) : k === "regen" ? { price: PP.REGEN_PRICE } : k === "lvl" ? { price: PP.LVL_PRICE } : { price: PP.FILL_PRICE };
    if (!confirm(t("pb.confirm", { p: pk.price }))) return;
    b.disabled = true;
    try {
      if (pending) await flush();
      const r = await Pi.buyPalm(k, id || null);
      if (r.account) G.setAccount(r.account);
      if (r.state) G.S = r.state;
      G.toast(t("pb.bought")); G.burst();
    } catch (err) { G.toast(err.message); }
    const el = $("palmBoost"); if (el && el._draw) el._draw(); draw();
  });

  // ---- Yield multipliers (Club > Shop) ----
  function drawMult() {
    const el = $("multBox"); if (!el) return;
    const acc = G.account, cur = acc && acc.mult && acc.mult.until > Date.now() ? acc.mult : null;
    el.innerHTML = `<h2>⚡ ${t("mult.t")}</h2><p class="hint">${t("mult.d")}</p>
      ${cur ? `<p class="mult-on">✅ ${t("mult.active", { f: cur.f, d: new Date(cur.until).toLocaleDateString() })}</p>` : ""}
      <div class="mult-grid">${L.MULT.map((m) => `<div class="mult-card mult-${m.id}"><b>×${m.f}</b><small>${t("mult.price", { p: m.price, d: m.days })}</small>
        <button class="btn small gold" data-mult="${m.id}" ${cur && m.f < cur.f ? "disabled" : ""}>${t("mult.buy")}</button></div>`).join("")}</div>`;
  }
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-mult]"); if (!b) return;
    if (!G.account) return G.toast(t("t.loginFirst"));
    const m = L.multById(b.dataset.mult);
    if (!confirm(t("mult.confirm", { f: m.f, p: m.price, d: m.days }))) return;
    b.disabled = true;
    try {
      const r = await Pi.buyMult(m.id);
      if (r.account) G.setAccount(r.account);
      if (r.state) G.S = r.state;
      G.toast(t("mult.bought")); G.burst();
    } catch (err) { G.toast(err.message); }
    drawMult(); draw();
  });

  const tick = () => { draw(); drawMult(); };
  tick();
  // nothing is redrawn while the app is in the background
  setInterval(() => { if (!document.hidden) draw(); }, 500);
  setInterval(() => { if (!document.hidden) drawMult(); }, 5000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });
  document.addEventListener("langchange", () => { $("palm").innerHTML = ""; tick(); });
  const orig = G.render; // keep the palm in step with every redraw of the game
  G.render = () => { orig(); draw(); };
})();
