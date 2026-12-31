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

  // ---- Animated date palm (canvas): sways in the wind, shakes when hit, ripe dates fall and bounce. Look follows the 7 palm types. ----
  const PAL = [
    { sky: ["#86cdf5", "#eaf8ff"], d1: "#d9b672", d2: "#c8a05c", f1: "#5cc063", f2: "#2c8a3a", dt: ["#7a2f0e", "#c4621c"], night: 0 },
    { sky: ["#4fa8ee", "#d3ecfa"], d1: "#e0bb78", d2: "#cba360", f1: "#78ad40", f2: "#4a7d22", dt: ["#7a2f0e", "#c4621c"], night: 0 },
    { sky: ["#f2a65a", "#ffe3b0"], d1: "#d59a55", d2: "#b97a3c", f1: "#6fb04a", f2: "#3f7f2e", dt: ["#8a3410", "#d9741f"], night: 0 },
    { sky: ["#2b8fe0", "#bfe8f7"], d1: "#cfc08a", d2: "#9fb88a", f1: "#35c0a0", f2: "#1d8a7a", dt: ["#6a2a14", "#b8561c"], night: 0 },
    { sky: ["#101a3f", "#3a4a82"], d1: "#5a6384", d2: "#434a6c", f1: "#9fc4b0", f2: "#5d8a78", dt: ["#8a7a9a", "#d8d2ee"], night: 1 },
    { sky: ["#ff9b32", "#ffe08a"], d1: "#e6a948", d2: "#c98a2c", f1: "#b6c43a", f2: "#7e8f1c", dt: ["#d99a10", "#ffe26a"], night: 0 },
    { sky: ["#1a0b45", "#5b3bb8"], d1: "#3d2a7a", d2: "#2a1a5e", f1: "#4be3d4", f2: "#7c5cff", dt: ["#3aa7ff", "#bdf4ff"], night: 1 },
  ];
  const RM = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ART = { ti: 0, t: 0, kx: 0, kv: 0, flash: 0, gold: false, drops: [], sparks: [], miss: 0, last: 0 };
  const phash = (n) => { let h = Math.imul(n + 1, 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
  function artKick(gold) {
    ART.kv += RM ? 0 : 150; ART.flash = gold ? 1 : .25; ART.gold = !!gold;
    const n = gold ? 7 : 3 + Math.floor(Math.random() * 3), cy = 236 - (ART.ti === 0 ? 50 : 66 + ART.ti * 11) + 12, tops = [[139, cy], [161, cy + 2], [150, cy + 6]];
    for (let i = 0; i < n; i++) { const o = tops[i % 3]; ART.drops.push({ x: o[0] + (Math.random() - .5) * 18, y: o[1], vx: (Math.random() - .5) * 60, vy: -20 + Math.random() * 20, life: 1.6, gold: !!gold || Math.random() < .08, rot: Math.random() * 6 }); }
    ART.miss = Math.min(10, ART.miss + n);
    if (gold) for (let i = 0; i < 22; i++) { const a = Math.random() * 6.283, v = 40 + Math.random() * 90; ART.sparks.push({ x: 150, y: 236 - (ART.ti === 0 ? 50 : 66 + ART.ti * 11), vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, life: .9 }); }
  }
  function dateAt(c, x, y, r, pal, rot, glow) { const g = c.createLinearGradient(x - r, y - r, x + r, y + r); g.addColorStop(0, pal[1]); g.addColorStop(1, pal[0]); c.save(); c.translate(x, y); c.rotate(rot); c.beginPath(); c.ellipse(0, 0, r * .75, r * 1.2, 0, 0, 6.2832); c.fillStyle = g; c.fill(); c.fillStyle = "rgba(255,255,255,.35)"; c.beginPath(); c.ellipse(-r * .25, -r * .4, r * .18, r * .4, 0, 0, 6.2832); c.fill(); if (glow) { c.shadowColor = "#ffe27a"; c.shadowBlur = 8; c.fillStyle = "rgba(255,226,122,.0)"; c.fill(); } c.restore(); }
  function paintPalm(c, t) {
    const p = PAL[ART.ti] || PAL[0], ti = ART.ti, tall = ti === 0 ? 50 : 66 + ti * 11, GY = 236;
    c.save(); c.beginPath(); c.arc(150, 150, 128, 0, 6.2832); c.clip();
    let g = c.createLinearGradient(0, 0, 0, 215); g.addColorStop(0, p.sky[0]); g.addColorStop(1, p.sky[1]); c.fillStyle = g; c.fillRect(0, 0, 300, 300);
    if (p.night) { for (let i = 0; i < 46; i++) { c.fillStyle = "rgba(255,255,240," + (.3 + .7 * Math.abs(Math.sin(t * 1.2 + i))) + ")"; c.beginPath(); c.arc(phash(i * 3) * 300, phash(i * 5) * 150, .6 + phash(i * 7) * 1.1, 0, 6.2832); c.fill(); } }
    const sx = 222, sy = 66; const sg = c.createRadialGradient(sx, sy, 3, sx, sy, p.night ? 46 : 70); sg.addColorStop(0, p.night ? "rgba(200,215,255,.55)" : "rgba(255,244,190,.9)"); sg.addColorStop(1, "rgba(255,244,190,0)"); c.fillStyle = sg; c.fillRect(sx - 80, sy - 80, 160, 160);
    c.fillStyle = p.night ? "#f2f0e0" : "#fffbe0"; c.beginPath(); c.arc(sx, sy, p.night ? 13 : 15, 0, 6.2832); c.fill();
    if (!p.night) for (let i = 0; i < 3; i++) { const cx = ((i * 120 + t * 5) % 380) - 40, cy = 38 + i * 22; c.fillStyle = "rgba(255,255,255,.6)"; c.beginPath(); c.ellipse(cx, cy, 34, 8, 0, 0, 6.2832); c.ellipse(cx + 16, cy - 5, 20, 7, 0, 0, 6.2832); c.fill(); }
    for (const [amp, base, col, ph] of [[14, 188, p.d2, 1.2], [18, 205, p.d1, 4]]) { c.beginPath(); c.moveTo(0, 300); for (let x = 0; x <= 300; x += 10) c.lineTo(x, base - amp * (.5 + .5 * Math.sin(x / 55 + ph)) - amp * .3 * Math.sin(x / 23 + ph)); c.lineTo(300, 300); c.closePath(); c.fillStyle = col; c.fill(); }
    g = c.createLinearGradient(0, 214, 0, 300); g.addColorStop(0, p.d1); g.addColorStop(1, p.d2); c.fillStyle = g; c.fillRect(0, 214, 300, 90);
    c.beginPath(); c.ellipse(88, 252, 52, 10, 0, 0, 6.2832); c.fillStyle = p.night ? "#2b4a9a" : "#3aa6d8"; c.fill(); c.strokeStyle = "rgba(255,255,255,.5)"; c.lineWidth = 1; c.beginPath(); c.ellipse(88 + Math.sin(t * 2) * 3, 252, 20, 2.5, 0, 0, 6.2832); c.stroke();
    // palm (drawn a little larger than the scene so it fills the medal)
    c.save(); const sc = Math.min(1.42, 165 / (tall + 22)); c.translate(150, 236); c.scale(sc, sc); c.translate(-150, -236);
    const wind = RM ? 0 : Math.sin(t * .9) * 2.4 + Math.sin(t * 2.3) * .7, lean = wind + ART.kx * .09;
    c.fillStyle = "rgba(30,15,0,.3)"; c.beginPath(); c.ellipse(158, GY + 2, 40, 7, 0, 0, 6.2832); c.fill();
    const tx = (u) => 150 + lean * u * u * 4 + (ti ? -4 : 0) * u, ty = (u) => GY - tall * u, w = (u) => (9 - 4.2 * u) * (ti === 0 ? .6 : 1);
    const tg = c.createLinearGradient(130, 0, 172, 0); tg.addColorStop(0, "#43301a"); tg.addColorStop(.45, p.night ? "#8a8296" : "#9a7444"); tg.addColorStop(1, "#33220f");
    c.beginPath(); c.moveTo(tx(0) - w(0), ty(0)); for (let u = 0; u <= 1.001; u += .1) c.lineTo(tx(u) - w(u), ty(u)); for (let u = 1; u >= -.001; u -= .1) c.lineTo(tx(u) + w(u), ty(u)); c.closePath(); c.fillStyle = tg; c.fill();
    c.strokeStyle = "rgba(25,12,3,.45)"; c.lineWidth = 1; for (let u = .05; u < 1; u += .06) { c.beginPath(); c.moveTo(tx(u) - w(u), ty(u)); c.quadraticCurveTo(tx(u), ty(u) + 3, tx(u) + w(u), ty(u)); c.stroke(); }
    const cx0 = tx(1), cy0 = ty(1), nF = ti === 0 ? 6 : Math.min(12, 7 + ti), len = ti === 0 ? 40 : 52 + ti * 5, kick = ART.kx * .012;
    const fr = (i, back) => {
      const a = -Math.PI * (0.06 + 0.88 * (i / (nF - 1))) - Math.PI * 0 + (phash(i + 5) - .5) * .18, fl = RM ? 0 : Math.sin(t * 1.7 + i * 1.3) * .07 + Math.sin(t * 4.1 + i) * .02 * (1 + Math.abs(ART.kx) * .06) + kick * (i - nF / 2) * .2;
      const ang = -Math.PI + (i / (nF - 1)) * Math.PI + fl, L = len * (.85 + .3 * phash(i + 9)), up = Math.sin(i / (nF - 1) * Math.PI) * 10;
      const ex = cx0 + Math.cos(ang) * L, ey = cy0 + Math.sin(ang) * L * .45 + 24 - up * .6, mx = cx0 + Math.cos(ang) * L * .52, my = cy0 + Math.sin(ang) * L * .6 - 16 - up;
      if (back !== (Math.sin(i / (nF - 1) * Math.PI) > .75)) return;
      c.strokeStyle = p.f2; c.lineWidth = 2.4; c.lineCap = "round"; c.beginPath(); c.moveTo(cx0, cy0); c.quadraticCurveTo(mx, my, ex, ey); c.stroke();
      for (let k = 1; k <= 12; k++) { const u = k / 13, px = (1 - u) * (1 - u) * cx0 + 2 * u * (1 - u) * mx + u * u * ex, py = (1 - u) * (1 - u) * cy0 + 2 * u * (1 - u) * my + u * u * ey, ll = (13 - 8 * u) + phash(k + i * 3) * 2.5;
        c.strokeStyle = (k + i) % 2 ? p.f1 : p.f2; c.lineWidth = 1.5; c.beginPath(); c.moveTo(px, py); c.lineTo(px - 3.5, py + ll); c.moveTo(px, py); c.lineTo(px + 3.5, py + ll * .9); c.stroke(); }
    };
    for (let i = 0; i < nF; i++) fr(i, true);
    c.fillStyle = "#5a3a1a"; c.beginPath(); c.arc(cx0, cy0 + 2, 6, 0, 6.2832); c.fill();
    // ripe dates in bunches (a few are missing for a moment after a hit)
    if (ti > 0 || true) { const bunches = [[-11, 6], [11, 8], [0, 12]]; let idx = 0; for (const [bx, by] of bunches) { const sway = RM ? 0 : Math.sin(t * 1.5 + bx) * 1.2 + ART.kx * .03; c.strokeStyle = "#6a4a1c"; c.lineWidth = 1; for (let d = 0; d < 8; d++, idx++) { if (idx < ART.miss) continue; const px = cx0 + bx + sway + (d % 4 - 1.5) * 3.2, py = cy0 + by + 4 + Math.floor(d / 4) * 6 + (d % 2); c.beginPath(); c.moveTo(cx0 + bx + sway, cy0 + by); c.lineTo(px, py - 3); c.stroke(); dateAt(c, px, py, 2.5, p.dt, Math.sin(t * 2 + d) * .15, ti === 5 || ti === 6); } } }
    for (let i = 0; i < nF; i++) fr(i, false);
    // falling dates and sparks
    for (const d of ART.drops) { d.vy += 420 * 1 / 30; d.x += d.vx / 30; d.y += d.vy / 30; if (d.y > GY + 8) { d.y = GY + 8; d.vy *= -.35; d.vx *= .6; } d.life -= 1 / 30; c.globalAlpha = Math.max(0, Math.min(1, d.life * 1.6)); dateAt(c, d.x, d.y, 3.3, d.gold ? ["#d99a10", "#ffe26a"] : p.dt, d.rot + d.x * .05, d.gold); c.globalAlpha = 1; }
    ART.drops = ART.drops.filter((d) => d.life > 0);
    for (const s of ART.sparks) { s.x += s.vx / 30; s.y += s.vy / 30; s.vy += 3; s.life -= 1 / 30; c.fillStyle = "rgba(255,236,150," + Math.max(0, s.life) + ")"; c.beginPath(); c.arc(s.x, s.y, 1.6, 0, 6.2832); c.fill(); }
    ART.sparks = ART.sparks.filter((s) => s.life > 0);
    c.restore();
    if (ART.flash > 0.01) { const fg = c.createRadialGradient(150, 120, 10, 150, 120, 140); fg.addColorStop(0, ART.gold ? "rgba(255,214,90," + ART.flash * .6 + ")" : "rgba(255,255,255," + ART.flash * .3 + ")"); fg.addColorStop(1, "rgba(255,214,90,0)"); c.fillStyle = fg; c.fillRect(0, 0, 300, 300); }
    const vg = c.createRadialGradient(150, 150, 90, 150, 150, 150); vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(30,10,0,.35)"); c.fillStyle = vg; c.fillRect(0, 0, 300, 300);
    c.restore();
  }
  function artFrame() {
    const tr = $("pmTree"), cv = $("pmCv"); if (!tr || !cv || !tr.offsetParent || document.hidden) return;
    const now = performance.now(), dt = Math.min(.08, (now - (ART.last || now)) / 1000); ART.last = now; ART.t += dt;
    ART.kv += (-60 * ART.kx - 7 * ART.kv) * dt; ART.kx += ART.kv * dt; ART.flash = Math.max(0, ART.flash - dt * 1.8); ART.miss = Math.max(0, ART.miss - dt * .9);
    const c = cv.getContext("2d"); c.setTransform(cv.width / 300, 0, 0, cv.height / 300, 0, 0); c.clearRect(0, 0, 300, 300); paintPalm(c, ART.t);
  }
  setInterval(artFrame, 33);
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
      ART.ti = ty.i; tr.querySelector(".pm-e").textContent = ty.e;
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
