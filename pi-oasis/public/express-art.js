// Camel Express art: a smooth, shaded, animated 2.5D scene drawn with the canvas (no image files).
// The camel rides a small rail cart toward the horizon: rails in perspective, parallax dunes, a sun, palms, ponds and houses,
// a walking camel (legs, hump, neck and tail move), dust, sparkles and a screen shake on hits.
// Everything here only draws; the rules are in express-logic.js.
(function (root) {
  const CW = 360, CH = 640, HOR = 215, GY = 508, LS = 98, CX = 180;
  const K = 0.085;                                   // perspective strength
  const P = (z) => 1 / (1 + Math.max(-6, z) * K);    // scale at depth z (units ahead of the camel)
  const Y = (z) => HOR + (GY - HOR) * P(z);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const hash = (n) => { let h = Math.imul(n + 1, 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
  const hx = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, k) => { const p = hx(a), q = hx(b); return "rgb(" + p.map((v, i) => Math.round(v + (q[i] - v) * k)).join(",") + ")"; };
  const rgbMix = (a, b, k) => { const f = (s) => /^#/.test(s) ? hx(s) : s.match(/\d+/g).map(Number); const p = f(a), q = f(b); return "rgb(" + p.map((v, i) => Math.round(v + (q[i] - v) * k)).join(",") + ")"; };
  const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

  const ZONES = ["farm", "oasis", "town"];
  const PAL = {
    farm: { top: "#4d9fe0", bot: "#d4ecf8", far: "#d2ab6a", near: "#e6c27e", dune: "#cda468", dune2: "#bf9358", sun: "#fff6c8" },
    oasis: { top: "#2f93e6", bot: "#c4e8f6", far: "#dcc084", near: "#eed397", dune: "#d6b27a", dune2: "#c79f66", sun: "#fffbe0" },
    town: { top: "#33286a", bot: "#f6a45a", far: "#cf9054", near: "#e4a666", dune: "#a9683f", dune2: "#8f5636", sun: "#ffd89a" },
  };
  const SKIN = {
    "": { fur: "#bf8f5b", lt: "#dfb985", dk: "#7f5934", blanket: "#c0392b", trim: "#f2c94c" },
    gold: { fur: "#e2b53c", lt: "#f8e08c", dk: "#9b7512", blanket: "#7b2cbf", trim: "#ffe16b" },
    night: { fur: "#3d4390", lt: "#7a82dc", dk: "#1c1f50", blanket: "#12a4c9", trim: "#dff6ff" },
    ruby: { fur: "#ab2942", lt: "#e8697f", dk: "#5e1021", blanket: "#f4c542", trim: "#fff2c2" },
  };

  // ---------- effects ----------
  let parts = [], shake = 0, flash = 0, pops = [], clock = 0;
  function fx(kind, x, y) {
    if (kind === "crate") { for (let i = 0; i < 14; i++) parts.push({ x: x, y: y, vx: (Math.random() - .5) * 150, vy: -40 - Math.random() * 130, life: .7, max: .7, r: 2 + Math.random() * 3, c: i % 2 ? "#ffd34d" : "#fff3b0", g: 260 }); pops.push({ x, y: y - 30, life: .9, txt: "+10" }); }
    else if (kind === "hit") { shake = .45; flash = .55; for (let i = 0; i < 18; i++) parts.push({ x, y, vx: (Math.random() - .5) * 260, vy: -60 - Math.random() * 140, life: .55, max: .55, r: 2 + Math.random() * 3, c: i % 2 ? "#c9a36b" : "#8a6a42", g: 420 }); }
    else if (kind === "shield") { shake = .2; flash = .25; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; parts.push({ x: x + Math.cos(a) * 50, y: y - 60 + Math.sin(a) * 50, vx: Math.cos(a) * 140, vy: Math.sin(a) * 140, life: .5, max: .5, r: 3, c: "#8fe3ff", g: 0 }); } }
  }
  function update(dt) {
    clock += dt;
    shake = Math.max(0, shake - dt); flash = Math.max(0, flash - dt * 1.6);
    parts = parts.filter((p) => (p.life -= dt) > 0);
    for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; }
    pops = pops.filter((p) => (p.life -= dt) > 0);
    for (const p of pops) p.y -= 38 * dt;
  }
  function dust(x, speed) { // soft dust behind the wheels
    if (parts.length > 160) return;
    for (const s of [-40, 40]) parts.push({ x: x + s + (Math.random() - .5) * 8, y: GY + 4, vx: (Math.random() - .5) * 30, vy: 20 + Math.random() * 18 + speed, life: .5, max: .5, r: 3 + Math.random() * 4, c: "rgba(214,184,132,", g: 0, soft: true });
  }

  // ---------- drawing helpers ----------
  function ell(c, x, y, rx, ry, fill, rot) { c.beginPath(); c.ellipse(x, y, Math.max(.1, rx), Math.max(.1, ry), rot || 0, 0, 6.2832); c.fillStyle = fill; c.fill(); }
  function rrect(c, x, y, w, h, r, fill) { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); c.fillStyle = fill; c.fill(); }
  function lin(c, x0, y0, x1, y1, stops) { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; }
  function shadow(c, x, y, rx, ry, a) { ell(c, x, y, rx, ry, "rgba(40,20,0," + (a == null ? .28 : a) + ")"); }

  function palm(c, x, y, s, t, seed) {
    shadow(c, x, y + 1 * s, 26 * s, 6 * s, .22);
    const lean = (hash(seed) - .5) * 14 * s, h = (70 + hash(seed + 3) * 26) * s;
    c.strokeStyle = lin(c, x, y, x, y - h, ["#6b4a2b", "#a67c4e"]); c.lineWidth = 7 * s; c.lineCap = "round";
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + lean * .4, y - h * .5, x + lean, y - h); c.stroke();
    const tx = x + lean, ty = y - h, sway = Math.sin(t * 1.4 + seed) * 3 * s;
    for (let i = 0; i < 8; i++) {
      const a = -Math.PI + (i / 7) * Math.PI, len = (34 + hash(seed + i) * 10) * s, dx = Math.cos(a) * len, dy = Math.sin(a) * len * .55;
      c.strokeStyle = i % 2 ? "#2f8f3a" : "#3fae4b"; c.lineWidth = 4.2 * s;
      c.beginPath(); c.moveTo(tx, ty); c.quadraticCurveTo(tx + dx * .5 + sway, ty + dy - 12 * s, tx + dx + sway * 1.6, ty + dy + 16 * s); c.stroke();
    }
    ell(c, tx, ty + 1 * s, 4 * s, 4 * s, "#7a5a33");
  }
  function house(c, x, y, s, seed, night) {
    shadow(c, x, y + 1 * s, 48 * s, 8 * s, .25);
    const w = (62 + hash(seed) * 26) * s, h = (46 + hash(seed + 1) * 26) * s;
    rrect(c, x - w / 2, y - h, w, h, 3 * s, lin(c, x - w / 2, y, x + w / 2, y, ["#e9cf9f", "#f6e4bd", "#caa56e"]));
    c.fillStyle = "rgba(0,0,0,.12)"; c.fillRect(x + w * .18, y - h, w * .32, h);
    if (hash(seed + 2) < .6) { c.beginPath(); c.ellipse(x, y - h, w * .36, w * .3, 0, Math.PI, 0); c.fillStyle = lin(c, x - w / 2, y - h, x + w / 2, y - h, ["#c9ae79", "#f3dca8", "#b8975f"]); c.fill(); }
    else { c.fillStyle = "#c19a62"; c.fillRect(x - w / 2 - 2 * s, y - h - 4 * s, w + 4 * s, 5 * s); }
    c.beginPath(); c.moveTo(x - 7 * s, y); c.lineTo(x - 7 * s, y - 18 * s); c.arc(x, y - 18 * s, 7 * s, Math.PI, 0); c.lineTo(x + 7 * s, y); c.fillStyle = "#4b2e1a"; c.fill();
    const wc = night ? "#ffd27a" : "#5a3a22"; c.fillStyle = wc; c.fillRect(x + w * .22, y - h * .72, 7 * s, 9 * s); c.fillRect(x - w * .36, y - h * .72, 7 * s, 9 * s);
  }
  function pond(c, x, y, s, t, seed) {
    const w = (88 + hash(seed) * 34) * s, h = 22 * s;
    ell(c, x, y, w + 4 * s, h + 3 * s, "#bfa56b");
    ell(c, x, y, w, h, lin(c, x, y - h, x, y + h, ["#6ccaf5", "#1f86d4"]));
    c.strokeStyle = "rgba(255,255,255,.55)"; c.lineWidth = 1.4 * s;
    for (let i = 0; i < 3; i++) { c.beginPath(); c.ellipse(x + (i - 1) * w * .35, y + Math.sin(t * 2 + i) * 1.5 * s, w * .16, h * .22, 0, 0, 3.14); c.stroke(); }
  }
  function field(c, x, y, s, t, seed) {
    const w = (96 + hash(seed) * 26) * s, h = 26 * s;
    c.fillStyle = "#7a5530"; c.fillRect(x - w, y - h * .6, w * 2, h * 1.2);
    for (let i = 0; i < 6; i++) {
      const yy = y - h * .5 + i * h / 6;
      for (let j = 0; j < 9; j++) {
        const xx = x - w + 8 * s + j * (w * 2 - 16 * s) / 8, sw = Math.sin(t * 2 + j + i) * 1.6 * s;
        c.strokeStyle = (i + j) % 2 ? "#58b04a" : "#7bc65a"; c.lineWidth = 2.2 * s;
        c.beginPath(); c.moveTo(xx, yy + 5 * s); c.lineTo(xx + sw, yy - 6 * s); c.stroke();
      }
    }
  }
  function rock(c, x, y, s, seed) {
    shadow(c, x, y + 2 * s, 36 * s, 8 * s, .3);
    const w = 40 * s, h = 34 * s;
    c.beginPath(); c.moveTo(x - w, y); c.lineTo(x - w * .85, y - h * .55); c.lineTo(x - w * .3, y - h); c.lineTo(x + w * .35, y - h * .88); c.lineTo(x + w * .9, y - h * .35); c.lineTo(x + w, y); c.closePath();
    c.fillStyle = lin(c, x - w, y - h, x + w, y, ["#c9c9cf", "#8b8d96", "#585a64"]); c.fill();
    c.beginPath(); c.moveTo(x - w * .3, y - h); c.lineTo(x + w * .35, y - h * .88); c.lineTo(x + w * .1, y - h * .35); c.closePath(); c.fillStyle = "rgba(255,255,255,.28)"; c.fill();
    c.strokeStyle = "rgba(30,30,40,.35)"; c.lineWidth = 1.2 * s; c.stroke();
  }
  function cactus(c, x, y, s, t, seed) {
    shadow(c, x, y + 2 * s, 30 * s, 7 * s, .3);
    const g = lin(c, x - 14 * s, y, x + 14 * s, y, ["#2c7a37", "#4fc060", "#256a30"]);
    rrect(c, x - 11 * s, y - 70 * s, 22 * s, 70 * s, 11 * s, g);
    rrect(c, x - 34 * s, y - 52 * s, 14 * s, 36 * s, 7 * s, g); rrect(c, x - 34 * s, y - 28 * s, 30 * s, 12 * s, 6 * s, g);
    rrect(c, x + 20 * s, y - 62 * s, 14 * s, 34 * s, 7 * s, g); rrect(c, x + 4 * s, y - 38 * s, 30 * s, 12 * s, 6 * s, g);
    c.strokeStyle = "rgba(255,255,230,.7)"; c.lineWidth = 1.1 * s;
    for (let i = 0; i < 7; i++) { const yy = y - 12 * s - i * 9 * s; c.beginPath(); c.moveTo(x - 4 * s, yy); c.lineTo(x - 8 * s, yy - 3 * s); c.moveTo(x + 4 * s, yy); c.lineTo(x + 8 * s, yy - 3 * s); c.stroke(); }
    if (hash(seed) < .5) ell(c, x, y - 72 * s, 5 * s, 4 * s, "#ff6f91");
  }
  function crate(c, x, y, s, t, seed) {
    const bob = Math.sin(t * 4 + seed) * 4 * s, a = .5 + .3 * Math.sin(t * 5 + seed);
    shadow(c, x, y + 2 * s, 26 * s, 6 * s, .25);
    const gl = c.createRadialGradient(x, y - 24 * s + bob, 2, x, y - 24 * s + bob, 46 * s); gl.addColorStop(0, "rgba(255,226,120," + a + ")"); gl.addColorStop(1, "rgba(255,226,120,0)");
    c.fillStyle = gl; c.fillRect(x - 50 * s, y - 74 * s + bob, 100 * s, 100 * s);
    const w = 28 * s, h = 26 * s, yy = y - h * 1.5 + bob;
    rrect(c, x - w, yy, w * 2, h * 1.5, 4 * s, lin(c, x - w, yy, x + w, yy + h, ["#e0a455", "#b9722d", "#8a501c"]));
    c.strokeStyle = "#6a3c12"; c.lineWidth = 2.4 * s; c.strokeRect(x - w + 2 * s, yy + 2 * s, w * 2 - 4 * s, h * 1.5 - 4 * s);
    c.beginPath(); c.moveTo(x - w, yy + h * .75); c.lineTo(x + w, yy + h * .75); c.moveTo(x, yy); c.lineTo(x, yy + h * 1.5); c.stroke();
    for (let i = 0; i < 4; i++) ell(c, x - 12 * s + i * 8 * s, yy + 7 * s, 3.2 * s, 5 * s, "#5a2d12"); // dates
  }

  // ---------- the camel on its cart ----------
  function camel(c, S) {
    const x = S.x, sk = SKIN[S.skin] || SKIN[""], ph = S.d * 1.15 + S.t * 3, bob = Math.sin(ph * 2) * 2.2;
    c.save(); c.translate(x, GY); c.rotate(S.lean || 0); c.translate(-x, -GY);
    shadow(c, x, GY + 8, 70, 13, .32);
    // cart: platform, wheels, couplers
    for (const s of [-1, 1]) { rrect(c, x + s * 40 - 6, GY - 24, 12, 28, 3, lin(c, x, GY - 24, x, GY + 4, ["#8a8f9c", "#3b3f4a"])); }
    rrect(c, x - 54, GY - 30, 108, 14, 4, lin(c, x, GY - 30, x, GY - 16, ["#b07a44", "#7a4d24"]));
    c.fillStyle = "rgba(255,255,255,.25)"; c.fillRect(x - 52, GY - 30, 104, 2);
    // hind legs
    const lg = (dx, k) => { const lift = Math.max(0, Math.sin(ph * 2 + k)) * 7; rrect(c, x + dx - 7, GY - 62 - lift * .2, 14, 36 - lift * .3, 6, lin(c, x + dx - 7, 0, x + dx + 7, 0, [sk.dk, sk.fur, sk.dk])); ell(c, x + dx, GY - 28 - lift * .2, 9, 5, sk.dk); };
    lg(-17, 0); lg(17, Math.PI);
    // tail
    c.strokeStyle = sk.dk; c.lineWidth = 5; c.lineCap = "round"; c.beginPath(); c.moveTo(x, GY - 70); c.quadraticCurveTo(x + Math.sin(S.t * 5) * 14, GY - 50, x + Math.sin(S.t * 5 + 1) * 12, GY - 34); c.stroke();
    // body (rump), hump, neck, head
    ell(c, x, GY - 76 + bob, 41, 34, lin(c, x - 40, GY - 100, x + 40, GY - 50, [sk.lt, sk.fur, sk.dk]));
    ell(c, x, GY - 108 + bob * 1.2, 22, 25, lin(c, x - 20, GY - 130, x + 20, GY - 90, [sk.lt, sk.fur, sk.dk]));
    // blanket
    c.beginPath(); c.ellipse(x, GY - 90 + bob, 36, 22, 0, 0.1, Math.PI - 0.1); c.fillStyle = sk.blanket; c.fill();
    c.strokeStyle = sk.trim; c.lineWidth = 3; c.beginPath(); c.ellipse(x, GY - 90 + bob, 36, 22, 0, 0.14, Math.PI - 0.14); c.stroke();
    for (let i = -2; i <= 2; i++) ell(c, x + i * 12, GY - 76 + bob + Math.abs(i) * 1.5, 3, 3, sk.trim);
    // neck + head (turned slightly, looking ahead)
    const nx = x + 9 + Math.sin(ph) * 1.5, hy = GY - 158 + bob * 1.6;
    c.strokeStyle = lin(c, x, GY - 140, x + 20, GY - 110, [sk.lt, sk.fur]); c.lineWidth = 19; c.lineCap = "round";
    c.beginPath(); c.moveTo(x + 4, GY - 108 + bob); c.quadraticCurveTo(x + 8, GY - 135 + bob, nx, hy + 6); c.stroke();
    ell(c, nx + 3, hy, 15, 12, lin(c, nx - 14, hy - 10, nx + 14, hy + 12, [sk.lt, sk.fur, sk.dk]), -.25);
    ell(c, nx + 13, hy - 6, 9, 7, sk.lt, -.5);
    ell(c, nx + 16, hy - 9, 1.8, 1.4, "#2b1a0e");
    ell(c, nx + 2, hy - 4, 2.6, 2.6, "#1a0f08"); ell(c, nx + 1.3, hy - 4.8, .9, .9, "#fff");
    ell(c, nx - 8, hy - 11, 4, 7, sk.dk, -.5); ell(c, nx + 8, hy - 13, 4, 7, sk.dk, .4);
    c.restore();
  }

  function draw(c, S) {
    // S: { d, x (screen x of the camel), lane, skin, t, shield, magnet, grace, lean, speed, over }
    const d = S.d, t = S.t;
    c.save();
    if (shake > 0) c.translate((Math.random() - .5) * 12 * shake, (Math.random() - .5) * 12 * shake);
    // palette (blend into the next zone near the end of a zone)
    const L = root.ExpressLogic, zi = L.zoneNo(d) % 3, ph = d - L.zoneNo(d) * L.ZONE_LEN, kz = smooth((ph - (L.ZONE_LEN - 24)) / 24);
    const A = PAL[ZONES[zi]], B = PAL[ZONES[(zi + 1) % 3]], pal = {};
    for (const k in A) pal[k] = rgbMix(A[k], B[k], kz);
    // sky
    c.fillStyle = lin(c, 0, 0, 0, HOR, [pal.top, pal.bot]); c.fillRect(-10, -10, CW + 20, HOR + 12);
    const sx = 262 - (d % 400) * .02, sy = HOR - 78;
    const sg = c.createRadialGradient(sx, sy, 4, sx, sy, 110); sg.addColorStop(0, pal.sun); sg.addColorStop(.25, "rgba(255,240,190,.5)"); sg.addColorStop(1, "rgba(255,240,190,0)");
    c.fillStyle = sg; c.fillRect(0, 0, CW, HOR + 4); ell(c, sx, sy, 17, 17, pal.sun);
    // clouds (slow parallax)
    for (let i = 0; i < 4; i++) { const cxp = ((i * 133 + 40 - d * .25 - t * 4) % 520 + 520) % 520 - 80, cyp = 52 + (i * 37) % 70; ell(c, cxp, cyp, 44, 11, "rgba(255,255,255,.55)"); ell(c, cxp + 22, cyp - 7, 28, 9, "rgba(255,255,255,.5)"); }
    // far dunes (two parallax layers)
    for (const [amp, off, col, base, sc] of [[16, d * .10, pal.dune2, HOR - 6, 90], [24, d * .22, pal.dune, HOR + 2, 62]]) {
      c.beginPath(); c.moveTo(-10, HOR + 6);
      for (let x = -10; x <= CW + 10; x += 10) c.lineTo(x, base - amp * (.5 + .5 * Math.sin((x + off) / sc)) - amp * .35 * Math.sin((x + off) / (sc * .43) + 1));
      c.lineTo(CW + 10, HOR + 6); c.closePath(); c.fillStyle = col; c.fill();
    }
    // ground
    c.fillStyle = lin(c, 0, HOR, 0, CH, [pal.far, pal.near, pal.near]); c.fillRect(-10, HOR, CW + 20, CH - HOR + 10);
    const hz = c.createLinearGradient(0, HOR, 0, HOR + 26); hz.addColorStop(0, "rgba(255,244,214,.55)"); hz.addColorStop(1, "rgba(255,244,214,0)"); c.fillStyle = hz; c.fillRect(0, HOR, CW, 26);
    // side scenery, far to near
    const j0 = Math.floor((d - 8) / 7), J = 8;
    for (let j = j0 + 8; j >= j0; j--) {
      const wd = j * J * .875, z = wd - d; if (z < -7 || z > 46) continue;
      const p = P(z), y = Y(z), zn = ZONES[L.zoneNo(wd) % 3];
      for (const side of [-1, 1]) {
        const r = hash(j * 2 + (side > 0 ? 1 : 0)), ox = CX + side * (3.0 + r * 1.2) * LS * p;
        if (zn === "farm") { if (r < .4) palm(c, ox, y, p * 1.3, t, j * 3 + side); else field(c, CX + side * 3.4 * LS * p, y, p * 1.15, t, j * 3 + side); }
        else if (zn === "oasis") { if (r < .62) pond(c, CX + side * 3.2 * LS * p, y, p * 1.15, t, j * 3 + side); else palm(c, ox, y, p * 1.4, t, j * 5 + side); }
        else { if (r < .65) house(c, ox, y, p * 1.25, j * 7 + side, true); else palm(c, ox, y, p * 1.3, t, j * 5 + side); }
      }
    }
    // lanes: bed, rails, sleepers
    const zTop = 46, zBot = -6;
    for (let l = 0; l < 3; l++) {
      const xt = CX + (l - 1) * LS * P(zTop), xb = CX + (l - 1) * LS * P(zBot);
      const wt = 36 * P(zTop), wb = 36 * P(zBot);
      c.beginPath(); c.moveTo(xt - wt, Y(zTop)); c.lineTo(xt + wt, Y(zTop)); c.lineTo(xb + wb, Y(zBot)); c.lineTo(xb - wb, Y(zBot)); c.closePath();
      c.fillStyle = "rgba(120,84,44,.42)"; c.fill();
      for (const s of [-1, 1]) {
        c.beginPath(); c.moveTo(xt + s * wt * .62 - 1.2 * P(zTop), Y(zTop)); c.lineTo(xt + s * wt * .62 + 1.2 * P(zTop), Y(zTop)); c.lineTo(xb + s * wb * .62 + 3.4, Y(zBot)); c.lineTo(xb + s * wb * .62 - 3.4, Y(zBot)); c.closePath();
        c.fillStyle = "#9aa1ad"; c.fill();
      }
    }
    const k0 = Math.ceil((d - 6) / 2.2);
    for (let k = k0 + 24; k >= k0; k--) {
      const z = k * 2.2 - d; if (z < zBot || z > zTop) continue;
      const p = P(z), y = Y(z);
      for (let l = 0; l < 3; l++) { const xc = CX + (l - 1) * LS * p; c.fillStyle = "#5b3a1e"; c.fillRect(xc - 38 * p, y - 1.6 * p, 76 * p, 5 * p); c.fillStyle = "rgba(255,230,180,.25)"; c.fillRect(xc - 38 * p, y - 1.6 * p, 76 * p, 1.4 * p); }
    }
    // obstacles and crates, far to near
    if (S.run) {
      const first = Math.max(0, Math.floor(d / L.GAP) - 3);
      for (let i = first + 14; i >= first; i--) {
        const row = L.rowAt(S.run.seed, i), z = row.dist - d; if (z < -4 || z > 46) continue;
        const p = P(z), y = Y(z);
        for (const o of row.obs) { const xx = CX + (o.lane - 1) * LS * p; if (o.kind === "rock") rock(c, xx, y, p * 1.15, i); else cactus(c, xx, y, p * 1.05, t, i); }
        if (row.crate >= 0 && z >= -.6) crate(c, CX + (row.crate - 1) * LS * p, y, p * 1.1, t, i);
      }
    }
    // camel (blinks while protected after a hit)
    if (!S.run || S.grace <= 0 || Math.floor(S.grace * 12) % 2 === 0) camel(c, S);
    if (S.shield) {
      const sx2 = S.x, sy2 = GY - 82, r = 78 + Math.sin(t * 5) * 2.5, g = c.createRadialGradient(sx2, sy2, r * .5, sx2, sy2, r);
      g.addColorStop(0, "rgba(120,220,255,.04)"); g.addColorStop(1, "rgba(120,220,255,.4)"); ell(c, sx2, sy2, r * .92, r, g);
      c.strokeStyle = "rgba(190,240,255,.85)"; c.lineWidth = 2; c.beginPath(); c.ellipse(sx2, sy2, r * .92, r, 0, 0, 6.2832); c.stroke();
    }
    if (S.magnet) { c.strokeStyle = "rgba(120,190,255," + (.35 + .2 * Math.sin(t * 6)) + ")"; c.lineWidth = 2.5; c.setLineDash([6, 8]); c.beginPath(); c.ellipse(S.x, GY - 10, 92, 18, 0, 0, 6.2832); c.stroke(); c.setLineDash([]); }
    // dust, sparkles
    for (const p of parts) {
      const a = clamp(p.life / p.max, 0, 1);
      if (p.soft) { ell(c, p.x, p.y, p.r * (2 - a), p.r * (2 - a) * .7, p.c + (.35 * a) + ")"); }
      else { c.globalAlpha = a; ell(c, p.x, p.y, p.r, p.r, p.c); c.globalAlpha = 1; }
    }
    for (const p of pops) { c.globalAlpha = clamp(p.life / .9, 0, 1); c.font = "bold 22px system-ui, sans-serif"; c.textAlign = "center"; c.lineWidth = 4; c.strokeStyle = "rgba(60,30,0,.8)"; c.strokeText(p.txt, p.x, p.y); c.fillStyle = "#ffe066"; c.fillText(p.txt, p.x, p.y); c.globalAlpha = 1; }
    // speed streaks and vignette
    if (S.speed > 9) { c.strokeStyle = "rgba(255,255,255," + clamp((S.speed - 9) * .05, 0, .16) + ")"; c.lineWidth = 1.5; for (let i = 0; i < 8; i++) { const xx = (hash(i * 7) * CW + t * 0) % CW, yy = 300 + ((t * 420 + i * 97) % 330); c.beginPath(); c.moveTo(xx, yy); c.lineTo(xx + (xx - CX) * .06, yy + 22); c.stroke(); } }
    const vg = c.createRadialGradient(CX, CH * .55, CH * .3, CX, CH * .55, CH * .75); vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(30,10,0,.32)"); c.fillStyle = vg; c.fillRect(-10, -10, CW + 20, CH + 20);
    if (flash > 0) { c.fillStyle = "rgba(255,40,40," + flash * .45 + ")"; c.fillRect(-10, -10, CW + 20, CH + 20); }
    c.restore();
  }
  root.ExpressArt = { CW, CH, GY, LS, CX, draw, update, fx, dust, SKIN };
})(typeof globalThis !== "undefined" ? globalThis : window);
