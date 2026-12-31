// Date Palm animated canvas scene (loaded after start, see palm.js)
(function () {
  const $ = (id) => document.getElementById(id);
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
    ART.ti = +tr.dataset.pt || 0; tr.classList.add("art"); const now = performance.now(), dt = Math.min(.08, (now - (ART.last || now)) / 1000); ART.last = now; ART.t += dt;
    ART.kv += (-60 * ART.kx - 7 * ART.kv) * dt; ART.kx += ART.kv * dt; ART.flash = Math.max(0, ART.flash - dt * 1.8); ART.miss = Math.max(0, ART.miss - dt * .9);
    const c = cv.getContext("2d"); c.setTransform(cv.width / 300, 0, 0, cv.height / 300, 0, 0); c.clearRect(0, 0, 300, 300); paintPalm(c, ART.t);
  }
  setInterval(artFrame, 33);
  // the Oasis home scene (oasis-art.js) follows once the camel kit is there; both are lazy, so first-load size is unchanged
  (function () { const v = window.__V ? "?v=" + window.__V : "", add = (f, cb) => { const sc = document.createElement("script"); sc.src = f + v; if (cb) sc.onload = cb; document.head.appendChild(sc); }; add("oasis-art.js"); })();
  window.PalmArt = { kick: artKick, set ti(v) { ART.ti = v; }, get ti() { return ART.ti; } };
})();
