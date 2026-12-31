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
    "": { fur: "#a47443", lt: "#cfa46c", dk: "#5a3a1c", blanket: "#a52a22", trim: "#e6b93e" },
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

  // ---------- the camel on its cart (seen from behind, walking in place) ----------
  function fur(c, x, y, rx, ry, sk, n, seed) { // short hair strokes follow the body for a real coat texture
    c.save(); c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 6.2832); c.clip();
    c.lineWidth = 1; for (let i = 0; i < n; i++) { const px = x + (hash(seed + i) - .5) * rx * 2, py = y + (hash(seed + i * 3) - .5) * ry * 2; c.strokeStyle = i % 3 ? "rgba(255,235,200,.10)" : "rgba(60,30,10,.16)"; c.beginPath(); c.moveTo(px, py); c.lineTo(px + (px - x) * .06, py + 5); c.stroke(); }
    c.restore();
  }
  function camel(c, S) {
    const x = S.x, sk = SKIN[S.skin] || SKIN[""], t = S.t, ph = S.d * 0.55 + t * 2.2, st = Math.sin(ph * 6.2832);
    const bob = Math.abs(st) * 2.4, breathe = 1 + Math.sin(t * 2.2) * .012, blink = (t % 4.2) < .12;
    c.save(); c.translate(x, GY); c.rotate(S.lean || 0); c.translate(-x, -GY);
    shadow(c, x, S.noCart ? GY - 2 : GY + 8, 78, 13, .34);
    c.translate(0, -(S.jh || 0));
    if (S.noCart) c.translate(0, 28);
    // cart: sleepers, wheels with spokes, deck
    if (!S.noCart) for (const s of [-1, 1]) {
      const wx = x + s * 44; rrect(c, wx - 8, GY - 22, 16, 28, 4, lin(c, wx - 8, 0, wx + 8, 0, ["#2d3038", "#8b909c", "#2d3038"]));
      c.fillStyle = "rgba(255,255,255,.25)"; c.fillRect(wx - 6, GY - 20, 2, 22);
    }
    if (!S.noCart) {
      rrect(c, x - 58, GY - 32, 116, 16, 5, lin(c, x, GY - 32, x, GY - 14, ["#c08a52", "#8a5a2c", "#5e3a1a"]));
      c.fillStyle = "rgba(255,240,210,.3)"; c.fillRect(x - 56, GY - 32, 112, 2);
      c.strokeStyle = "rgba(40,20,5,.4)"; c.lineWidth = 1; for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(x + i * 22, GY - 31); c.lineTo(x + i * 22, GY - 17); c.stroke(); }
    }
    // hind legs with a hock joint, alternate lift
    const leg = (dx, k) => {
      const w = Math.sin(ph * 6.2832 + k), lift = Math.max(0, w) * 8, sw = w * 3;
      const top = GY - 78 + bob * .5, knee = GY - 52 - lift * .4;
      c.lineCap = "round"; c.lineJoin = "round";
      c.strokeStyle = lin(c, x + dx - 10, 0, x + dx + 10, 0, [sk.dk, sk.fur, sk.dk]); c.lineWidth = 17;
      c.beginPath(); c.moveTo(x + dx, top); c.lineTo(x + dx + sw * .6, knee); c.stroke();
      c.lineWidth = 11; c.beginPath(); c.moveTo(x + dx + sw * .6, knee); c.lineTo(x + dx + sw, GY - 33 - lift); c.stroke();
      ell(c, x + dx + sw, GY - 32 - lift, 10, 4.5, sk.dk); // padded foot
      ell(c, x + dx + sw * .6, knee, 7, 7, sk.fur);
    };
    leg(-19, 0); leg(19, Math.PI);
    // tail with a tuft
    const tw = Math.sin(t * 3.4) * 9;
    c.strokeStyle = sk.dk; c.lineWidth = 4.5; c.lineCap = "round"; c.beginPath(); c.moveTo(x, GY - 90 + bob); c.bezierCurveTo(x + tw * .3, GY - 76, x + tw * .8, GY - 62, x + tw, GY - 50); c.stroke();
    ell(c, x + tw, GY - 47, 4.5, 8, sk.dk, tw * .02);
    // rump, hump and rear flank
    c.save(); c.translate(x, GY - 100 + bob); c.scale(breathe, breathe); c.translate(-x, -(GY - 100 + bob));
    ell(c, x, GY - 100 + bob, 44, 36, lin(c, x - 44, GY - 134, x + 44, GY - 64, [sk.lt, sk.fur, sk.dk]));
    fur(c, x, GY - 100 + bob, 44, 36, sk, 90, 11);
    ell(c, x - 15, GY - 112 + bob, 15, 17, "rgba(255,245,225,.16)"); // rim light on the haunch
    ell(c, x, GY - 138 + bob, 25, 24, lin(c, x - 24, GY - 160, x + 24, GY - 116, [sk.lt, sk.fur, sk.dk]));
    fur(c, x, GY - 138 + bob, 25, 24, sk, 40, 41);
    // saddle blanket with trim and tassels
    c.beginPath(); c.ellipse(x, GY - 116 + bob, 37, 19, 0, 0.12, Math.PI - 0.12); c.fillStyle = lin(c, x - 37, 0, x + 37, 0, ["#6e1812", sk.blanket, "#6e1812"]); c.fill();
    c.strokeStyle = sk.trim; c.lineWidth = 2.4; c.beginPath(); c.ellipse(x, GY - 116 + bob, 37, 19, 0, 0.16, Math.PI - 0.16); c.stroke();
    c.strokeStyle = "rgba(255,255,255,.35)"; c.lineWidth = 1.4; for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(x + i * 11, GY - 118 + bob + 10); c.lineTo(x + i * 11, GY - 118 + bob + 20 - Math.abs(i)); c.stroke(); }
    for (let i = -3; i <= 3; i++) ell(c, x + i * 11, GY - 97 + bob + Math.abs(i) * 1.2 + Math.sin(t * 5 + i) * 1.2, 2.6, 4, sk.trim);
    c.restore();
    // neck rises from the shoulders and the head looks ahead (seen from behind)
    const hx = x + Math.sin(t * .9) * 3 + (S.lean || 0) * -30, hy = GY - 196 + bob * 1.6 + Math.sin(ph * 6.2832 * 2) * .8;
    c.lineCap = "round";
    c.strokeStyle = lin(c, x - 14, 0, x + 14, 0, [sk.dk, sk.fur, sk.lt]); c.lineWidth = 24;
    c.beginPath(); c.moveTo(x, GY - 150 + bob); c.bezierCurveTo(x + 2, GY - 170 + bob, hx - 4, GY - 178 + bob, hx, hy + 8); c.stroke();
    c.lineWidth = 18; c.strokeStyle = sk.fur; c.beginPath(); c.moveTo(x + 2, GY - 162 + bob); c.quadraticCurveTo(hx - 2, GY - 176 + bob, hx, hy + 10); c.stroke();
    // head from behind: skull, ears with a twitch, cheeks, a hint of the muzzle
    const ear = Math.sin(t * 1.7) > .94 ? 4 : 0;
    ell(c, hx - 11, hy - 6 - ear, 4, 9, sk.dk, -.35); ell(c, hx + 11, hy - 6, 4, 9, sk.dk, .35);
    ell(c, hx - 11, hy - 6 - ear, 1.8, 6, "#d9a4a0", -.35); ell(c, hx + 11, hy - 6, 1.8, 6, "#d9a4a0", .35);
    ell(c, hx, hy + 2, 15, 14, lin(c, hx - 15, hy - 12, hx + 15, hy + 14, [sk.lt, sk.fur, sk.dk]));
    ell(c, hx, hy - 4, 9, 6, "rgba(255,240,215,.18)");
    ell(c, hx - 13, hy + 3, 3.5, 5, blink ? sk.dk : "#1a0f08"); ell(c, hx + 13, hy + 3, 3.5, 5, blink ? sk.dk : "#1a0f08");
    if (!blink) { ell(c, hx - 13.8, hy + 1.8, 1, 1, "#fff"); ell(c, hx + 12.2, hy + 1.8, 1, 1, "#fff"); }
    ell(c, hx, hy + 12, 8, 4.5, sk.lt);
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
  root.ExpressArt = { CW, CH, GY, LS, CX, draw, update, fx, dust, SKIN, camel };
})(typeof globalThis !== "undefined" ? globalThis : window);
