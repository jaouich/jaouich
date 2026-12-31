// Pi Oasis home scene: a lit desert oasis drawn on one canvas behind the header (visual only).
// Sky, sun/moon, stars and clouds follow the time-of-day class on #hero; dunes with haze, a pond with reflections,
// palms swaying in the wind, a camel caravan, blowing sand. Loaded late (after palm-art.js); the old SVG stays if this file never loads.
(function () {
  const hero = document.getElementById("hero"); if (!hero || window.OasisArt) return;
  const RM = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches, TAU = Math.PI * 2;
  const cv = document.createElement("canvas"); cv.className = "oa-cv"; cv.setAttribute("aria-hidden", "true");
  hero.insertBefore(cv, hero.firstChild); const c = cv.getContext("2d");
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  const toHex = (a) => "#" + a.map((v) => Math.max(0, Math.min(255, v | 0)).toString(16).padStart(2, "0")).join("");
  const rgb = (a, al) => `rgba(${a[0] | 0},${a[1] | 0},${a[2] | 0},${al == null ? 1 : al})`;
  const P = {
    day:   { top: "#2f9fe0", mid: "#7fcdf0", hor: "#ffeab8", sun: "#fff6d0", sx: .74, sy: 40, far: "#d9b073", mid2: "#e2bb7a", near: "#efce92", water: "#3fb7d8", wtop: "#8fe0f0", palm: "#11683f", palm2: "#2f9a5a", glow: .5, star: 0, shade: "#7a5a2e" },
    dusk:  { top: "#3d2a73", mid: "#c9506a", hor: "#ffb45e", sun: "#ffe0a0", sx: .72, sy: 92, far: "#9d5a50", mid2: "#bd6f55", near: "#d58a58", water: "#7a5a9a", wtop: "#ffb07a", palm: "#2a1238", palm2: "#4a2447", glow: .9, star: .15, shade: "#3a1f3a" },
    night: { top: "#060b27", mid: "#16215a", hor: "#33407a", sun: "#f0f3ff", sx: .26, sy: 34, far: "#262f62", mid2: "#2e3a72", near: "#3b4885", water: "#16285f", wtop: "#3d5aa8", palm: "#04081c", palm2: "#0c1636", glow: .35, star: 1, shade: "#0a1030" },
  };
  const cur = {}; let target = "day";
  const keys = ["top", "mid", "hor", "sun", "far", "mid2", "near", "water", "wtop", "palm", "palm2", "shade"];
  for (const k of keys) cur[k] = hex(P.day[k]); cur.sx = P.day.sx; cur.sy = P.day.sy; cur.glow = P.day.glow; cur.star = 0;
  let W = 400, H = 168, K = 1, t = 0, sandSeed = [];
  for (let i = 0; i < 26; i++) sandSeed.push({ x: Math.random(), y: .35 + Math.random() * .6, s: .5 + Math.random() * 1.2, v: .02 + Math.random() * .05 });
  const stars = []; for (let i = 0; i < 40; i++) stars.push({ x: Math.random(), y: Math.random() * .5, p: Math.random() * 6 });
  const clouds = [{ x: .15, y: 26, w: 60, v: .004 }, { x: .6, y: 44, w: 80, v: .0027 }, { x: .95, y: 18, w: 46, v: .0035 }];
  let camelX = -.1;
  function fit() {
    const r = hero.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    K = r.height / 168; W = r.width / K; H = 168;
    const pw = Math.round(r.width * dpr), ph = Math.round(r.height * dpr);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    c.setTransform(pw / W, 0, 0, ph / H, 0, 0);
  }
  const ridge = (x, base, a1, a2, ph) => base + Math.sin(x * .018 + ph) * a1 + Math.sin(x * .047 + ph * 2.3) * a2;
  function dune(col, base, a1, a2, ph, hazeCol, hazeA) {
    c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W + 8; x += 8) c.lineTo(x, ridge(x, base, a1, a2, ph)); c.lineTo(W, H); c.closePath();
    const g = c.createLinearGradient(0, base - a1 - a2, 0, H); g.addColorStop(0, rgb(mix(col, hazeCol, hazeA))); g.addColorStop(.35, rgb(col)); g.addColorStop(1, rgb(mix(col, [0, 0, 0], .18))); c.fillStyle = g; c.fill();
    // sunlit rim along the crest
    c.strokeStyle = rgb(mix(col, [255, 240, 200], .5), .55 * cur.glow); c.lineWidth = 1.1; c.beginPath(); for (let x = 0; x <= W + 8; x += 8) { const y = ridge(x, base, a1, a2, ph); x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
  }
  function frond(x, y, len, ang, bend, sway) {
    c.save(); c.translate(x, y); c.rotate(ang + sway);
    c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(len * .5, -bend, len, bend * .55);
    c.strokeStyle = rgb(cur.palm); c.lineWidth = 1.6; c.stroke();
    for (let i = 1; i < 9; i++) { const f = i / 9, px = len * f, py = -bend * 2 * f * (1 - f) * .9 + bend * .55 * f * f, ll = (1 - f * .7) * len * .3; c.strokeStyle = rgb(i % 2 ? cur.palm : cur.palm2); c.lineWidth = 1.2; c.beginPath(); c.moveTo(px, py); c.lineTo(px + ll * .35, py + ll); c.moveTo(px, py); c.lineTo(px + ll * .35, py - ll * .6); c.stroke(); }
    c.restore();
  }
  function palm(x, base, h, lean, seed) {
    const wind = RM ? 0 : Math.sin(t * 1.3 + seed) * .05 + Math.sin(t * .6 + seed * 2) * .03, topx = x + lean + wind * h * .8, topy = base - h;
    c.fillStyle = "rgba(0,0,0,.18)"; c.beginPath(); c.ellipse(x + 6, base + 1, h * .35, 2.2, 0, 0, TAU); c.fill();
    const g = c.createLinearGradient(x - 3, 0, x + 3, 0); g.addColorStop(0, rgb(cur.palm2)); g.addColorStop(.5, rgb(mix(cur.palm2, [200, 160, 100], .35))); g.addColorStop(1, rgb(cur.palm));
    c.strokeStyle = g; c.lineWidth = Math.max(2.2, h * .06); c.lineCap = "round"; c.beginPath(); c.moveTo(x, base); c.quadraticCurveTo(x + lean * .2, base - h * .55, topx, topy); c.stroke();
    c.strokeStyle = "rgba(0,0,0,.22)"; c.lineWidth = 1; for (let i = 1; i < 7; i++) { const f = i / 7, px = x + (topx - x) * f * f + lean * .2 * f * (1 - f) * 2, py = base - h * f; c.beginPath(); c.moveTo(px - 2.2, py); c.lineTo(px + 2.2, py + 1); c.stroke(); }
    const L = h * .5; for (let i = 0; i < 8; i++) { const a = -Math.PI + i * (Math.PI / 7) * 1.0 - .1; frond(topx, topy, L * (.8 + (i % 3) * .1), a, L * .32, wind * (i - 3.5) * .5 + (RM ? 0 : Math.sin(t * 2 + i + seed) * .03)); }
    c.fillStyle = rgb(cur.palm); c.beginPath(); c.arc(topx, topy, 2.4, 0, TAU); c.fill();
    if (cur.star < .5) { c.fillStyle = "#c9742b"; for (const o of [-2.5, 0, 2.5]) { c.beginPath(); c.arc(topx + o, topy + 4 + Math.abs(o) * .3, 1.5, 0, TAU); c.fill(); } }
  }
  function pond(cx, cy, rx, ry) {
    const g = c.createLinearGradient(0, cy - ry, 0, cy + ry); g.addColorStop(0, rgb(cur.wtop)); g.addColorStop(1, rgb(cur.water));
    c.fillStyle = g; c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, TAU); c.fill();
    c.save(); c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, TAU); c.clip();
    // sun / moon column glitter and ripples
    const gx = cur.sx * W; c.fillStyle = rgb([255, 245, 210], .6 * cur.glow);
    for (let i = 0; i < 9; i++) { const yy = cy - ry + (i + .5) * (ry * 2 / 9), ww = 7 + Math.sin(t * 3 + i * 1.7) * 3, xx = cx + (gx - cx) * .12 + Math.sin(t * 1.4 + i) * 4; c.fillRect(xx - ww / 2, yy, ww, 1); }
    c.strokeStyle = "rgba(255,255,255,.28)"; c.lineWidth = .8; for (let i = 0; i < 3; i++) { const ph = ((t * .25 + i / 3) % 1); c.beginPath(); c.ellipse(cx - rx * .3 + i * rx * .3, cy, rx * .18 * ph + 2, ry * .18 * ph + 1, 0, 0, TAU); c.globalAlpha = 1 - ph; c.stroke(); } c.globalAlpha = 1;
    // palm reflection
    c.globalAlpha = .35; c.fillStyle = rgb(cur.palm); c.fillRect(cx + rx * .42, cy - ry * .2, 2, ry * 1.2); c.beginPath(); c.ellipse(cx + rx * .43, cy + ry * .55, 11, 3, 0, 0, TAU); c.fill(); c.globalAlpha = 1;
    c.restore();
    c.strokeStyle = rgb(mix(cur.near, [60, 40, 20], .35), .8); c.lineWidth = 1.4; c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, TAU); c.stroke();
    // reeds
    c.strokeStyle = rgb(cur.palm2); c.lineWidth = 1; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, rx2 = cx + Math.cos(a) * rx * 1.01, ry2 = cy + Math.sin(a) * ry * 1.05; if (Math.sin(a) < -.2) continue; const sw = RM ? 0 : Math.sin(t * 2 + i) * 1.5; c.beginPath(); c.moveTo(rx2, ry2); c.lineTo(rx2 + sw, ry2 - 7 - (i % 3) * 2); c.stroke(); }
  }
  function camelSil(x, y, s, ph, col) {
    const st = RM ? 0 : Math.sin(ph * 5), st2 = RM ? 0 : Math.sin(ph * 5 + Math.PI);
    c.save(); c.translate(x, y); c.scale(s, s); c.fillStyle = col; c.strokeStyle = col; c.lineCap = "round";
    c.lineWidth = 2.2; for (const [lx, a] of [[-9, st], [-5, st2], [6, st2], [10, st]]) { c.beginPath(); c.moveTo(lx, -8); c.lineTo(lx + a * 2.5, 0); c.stroke(); }
    c.beginPath(); c.ellipse(0, -12, 13, 5.5, 0, 0, TAU); c.fill();
    c.beginPath(); c.arc(-3, -17, 3.6, 0, TAU); c.fill();
    c.lineWidth = 3; c.beginPath(); c.moveTo(10, -13); c.quadraticCurveTo(15, -20, 17, -26); c.stroke();
    c.beginPath(); c.ellipse(19, -27, 4.2, 2.4, -.3, 0, TAU); c.fill();
    c.restore();
  }
  function frame() {
    t += .033; const tg = P[target];
    for (const k of keys) cur[k] = mix(cur[k], hex(tg[k]), .04); cur.sx += (tg.sx - cur.sx) * .04; cur.sy += (tg.sy - cur.sy) * .04; cur.glow += (tg.glow - cur.glow) * .04; cur.star += (tg.star - cur.star) * .04;
    // sky
    const sg = c.createLinearGradient(0, 0, 0, H * .75); sg.addColorStop(0, rgb(cur.top)); sg.addColorStop(.55, rgb(cur.mid)); sg.addColorStop(1, rgb(cur.hor)); c.fillStyle = sg; c.fillRect(0, 0, W, H);
    for (const s of stars) { c.fillStyle = rgb([255, 255, 255], cur.star * (.35 + .65 * Math.abs(Math.sin(t * 1.5 + s.p)))); c.fillRect(s.x * W, s.y * H, 1.2, 1.2); }
    // sun / moon with glow and rays
    const sx = cur.sx * W, sy = cur.sy, rg = c.createRadialGradient(sx, sy, 2, sx, sy, 70); rg.addColorStop(0, rgb(cur.sun, .85 * cur.glow)); rg.addColorStop(1, rgb(cur.sun, 0)); c.fillStyle = rg; c.fillRect(sx - 80, sy - 80, 160, 160);
    if (cur.star < .5) { c.save(); c.translate(sx, sy); c.rotate(t * .03); for (let i = 0; i < 8; i++) { c.rotate(TAU / 8); const lg = c.createLinearGradient(0, 0, 0, -90); lg.addColorStop(0, rgb(cur.sun, .16 * cur.glow)); lg.addColorStop(1, rgb(cur.sun, 0)); c.fillStyle = lg; c.beginPath(); c.moveTo(-3, 0); c.lineTo(3, 0); c.lineTo(10, -90); c.lineTo(-10, -90); c.closePath(); c.fill(); } c.restore(); }
    c.fillStyle = rgb(cur.sun); c.beginPath(); c.arc(sx, sy, cur.star > .5 ? 10 : 12, 0, TAU); c.fill();
    if (cur.star > .5) { c.fillStyle = rgb(cur.top, .35); c.beginPath(); c.arc(sx + 3, sy - 2, 8, 0, TAU); c.fill(); }
    // clouds
    for (const cl of clouds) { if (!RM) cl.x = (cl.x + cl.v * .033 * 3) % 1.3; const x = (cl.x - .15) * W, a = (1 - cur.star * .75) * .75; c.fillStyle = rgb(mix([255, 255, 255], cur.hor, .35), a * .55); for (let i = 0; i < 5; i++) { c.beginPath(); c.ellipse(x + i * cl.w / 5, cl.y + Math.sin(i * 1.7) * 3, cl.w / 4.2, 6 + (i % 2) * 2, 0, 0, TAU); c.fill(); } }
    // dunes: far (hazy) -> mid -> near, with a camel caravan on the far ridge
    dune(cur.far, H * .56, 7, 3, 1, cur.hor, .55);
    if (!RM) camelX += .0007; if (camelX > 1.15) camelX = -.15;
    for (let i = 0; i < 3; i++) { const cx0 = camelX * W - i * 24; if (cx0 < -20 || cx0 > W + 20) continue; camelSil(cx0, ridge(cx0, H * .56, 7, 3, 1) + 3, .62, t * .6 + i * 1.3, toHex(mix(cur.near, [0, 0, 0], .5))); }
    dune(cur.mid2, H * .66, 6, 4, 3.4, cur.hor, .3);
    // heat haze band
    if (cur.star < .6) { c.fillStyle = rgb(cur.hor, .1); for (let i = 0; i < 4; i++) c.fillRect(Math.sin(t * 1.2 + i) * 3, H * .55 + i * 2.2, W, 1); }
    // oasis
    const px = W * .5, py = H * .79; pond(px, py, 40, 8);
    palm(px - 50, H * .84, 40, -6, 1.1); palm(px + 50, H * .86, 50, 8, 2.7); palm(px + 82, H * .82, 30, 5, 4.2); palm(px - 84, H * .82, 28, -4, 5.5);
    dune(cur.near, H * .9, 4, 3, 5.1, cur.hor, .1);
    // grass tufts
    c.strokeStyle = rgb(cur.palm2); c.lineWidth = 1; for (let i = 0; i < 12; i++) { const gx = (i * 53 % 100) / 100 * W, gy = ridge(gx, H * .9, 4, 3, 5.1) + 2, sw = RM ? 0 : Math.sin(t * 2.4 + i) * 1.4; for (const d of [-2, 0, 2]) { c.beginPath(); c.moveTo(gx + d, gy); c.lineTo(gx + d * 1.5 + sw, gy - 5); c.stroke(); } }
    // drifting sand
    c.fillStyle = rgb(cur.near, .55); for (const s of sandSeed) { if (!RM) { s.x += s.v * .033; if (s.x > 1.05) { s.x = -.05; s.y = .35 + Math.random() * .6; } } c.fillRect(s.x * W, s.y * H + Math.sin(t * 2 + s.x * 9) * 1.5, s.s, s.s * .7); }
    // soft vignette so the header text stays readable
    const vg = c.createLinearGradient(0, 0, 0, H); vg.addColorStop(0, "rgba(0,0,0,.22)"); vg.addColorStop(.45, "rgba(0,0,0,0)"); c.fillStyle = vg; c.fillRect(0, 0, W, H);
  }
  function tick() {
    if (document.hidden || !hero.offsetParent) return;
    const cl = hero.classList; target = cl.contains("night") ? "night" : cl.contains("dusk") ? "dusk" : "day";
    fit(); frame();
  }
  hero.setAttribute("data-art", "1"); tick();
  if (!RM) setInterval(tick, 33); else addEventListener("resize", tick);
  window.OasisArt = { frame: tick };
})();
