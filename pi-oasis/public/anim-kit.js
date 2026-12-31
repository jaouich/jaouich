// Animated sprites drawn in canvas (no images, no emoji): horses/camels/zebra/deer for Horse Merge, vehicles for the Desert Race.
// Any element written as <i data-sp="horse:3">🐴</i> (kind:arg) is turned into a small living canvas; the emoji stays if this file never loads.
(function () {
  const RM = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const S = 96, DPR = 2, TAU = Math.PI * 2;
  const hex = (h) => { h = h.replace("#", ""); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
  const shade = (h, f) => "#" + hex(h).map((c) => Math.max(0, Math.min(255, Math.round(f >= 0 ? c + (255 - c) * f : c * (1 + f)))).toString(16).padStart(2, "0")).join("");
  const hash = (n) => { let h = Math.imul(n + 1, 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
  const ell = (c, x, y, rx, ry, fill, rot) => { c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, TAU); c.fillStyle = fill; c.fill(); };
  const rr = (c, x, y, w, h, r, fill) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); c.fillStyle = fill; c.fill(); };
  const vg = (c, y0, y1, a, b) => { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
  const ground = (c, w) => ell(c, 48, 86, w, 4.5, "rgba(20,10,0,.28)");

  // ---------- animals: level 1..12 then rainbow ----------
  const COAT = ["#8a5a33", "#b5733a", "#4a3328", "#f1efe8", "#a9a69c", "#d9a94e", "#7a5a46", "#1c1a1e", "#e6d6ac", "#b3342e", "#f2c230", "#6a4fd8"];
  function animal(c, t, lv, seed, opt) {
    opt = opt || {}; const L = Math.max(1, lv | 0), i = (L - 1) % 12, camel = L === 5 || L === 6 || !!opt.camel, zebra = L === 7, deer = L === 8, dragon = L === 9, fire = L === 10, star = L === 11, galaxy = L === 12;
    let coat = opt.coat || COAT[i]; if (L > 12) { const h = (t * 60 + L * 30) % 360; coat = `hsl(${h},70%,55%)`; }
    const dark = L > 12 ? `hsl(${(t * 60 + L * 30) % 360},70%,32%)` : shade(coat, -.42), lite = L > 12 ? `hsl(${(t * 60 + L * 30) % 360},80%,72%)` : shade(coat, .3);
    const maneC = fire ? "#ff7a18" : star ? "#fff1a8" : galaxy ? "#c9b8ff" : L === 4 ? "#ff7ac8" : shade(coat, -.55);
    const sp = RM ? 0 : 1, p = t * 4.6 * (opt.speed || 1) * sp + seed, bob = Math.sin(p * 2) * 1.1 * sp, breathe = 1 + Math.sin(t * 2 + seed) * .015 * sp;
    c.lineCap = "round"; c.lineJoin = "round";
    if (star || galaxy || L > 12) { const g = c.createRadialGradient(48, 48, 6, 48, 48, 46); g.addColorStop(0, galaxy ? "rgba(140,110,255,.45)" : "rgba(255,230,120,.45)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(0, 0, S, S); }
    ground(c, 30);
    const legH = camel ? 15 : 13, hipY = (camel ? 54 : 56) + bob * .3;
    const leg = (x, ph, far) => {
      const a = .46 * Math.sin(ph) * sp, knee = [x + Math.sin(a) * legH, hipY + Math.cos(a) * legH], b = a * .4 - .3 * Math.max(0, Math.cos(ph)) * sp;
      const lift = Math.max(0, Math.cos(ph)) * 4 * sp, foot = [knee[0] + Math.sin(b) * legH, Math.min(84, knee[1] + Math.cos(b) * legH) - lift];
      c.strokeStyle = far ? shade(coat, -.5) : dark; c.lineWidth = far ? 5 : 5.6; c.beginPath(); c.moveTo(x, hipY); c.lineTo(knee[0], knee[1]); c.lineTo(foot[0], foot[1]); c.stroke();
      c.strokeStyle = far ? shade(coat, -.3) : coat; c.lineWidth = far ? 3.8 : 4.2; c.beginPath(); c.moveTo(x, hipY); c.lineTo(knee[0], knee[1]); c.lineTo(foot[0], foot[1]); c.stroke();
      ell(c, foot[0] + 1, foot[1] + 1, 3.4, 2.1, "#1d1410");
    };
    leg(34, p + Math.PI, true); leg(60, p, true);
    // tail
    const tw = Math.sin(p * 1.2 + 1) * 5 * sp;
    c.strokeStyle = fire ? "#ff7a18" : maneC; c.lineWidth = 5; c.beginPath(); c.moveTo(25, 47 + bob); c.bezierCurveTo(16, 50, 12 + tw * .5, 60, 11 + tw, 69); c.stroke();
    c.lineWidth = 2.2; c.strokeStyle = shade(maneC, .25); c.beginPath(); c.moveTo(24, 48 + bob); c.bezierCurveTo(16, 52, 13 + tw * .5, 60, 12 + tw, 68); c.stroke();
    if (dragon) { // wings
      const f = Math.sin(t * 6) * .35 * sp;
      c.fillStyle = "rgba(190,40,40,.92)"; c.strokeStyle = "#5a0f0f"; c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(44, 42 + bob); c.quadraticCurveTo(30, 6 - f * 24, 8, 14 - f * 16); c.quadraticCurveTo(20, 24, 16, 30 - f * 6); c.quadraticCurveTo(28, 32, 26, 38); c.quadraticCurveTo(36, 36, 44, 46 + bob); c.closePath(); c.fill(); c.stroke();
    }
    // body
    c.save(); c.translate(46, 50 + bob); c.scale(breathe, breathe); c.translate(-46, -(50 + bob));
    if (camel) { // hump(s)
      const hs = (opt.humps || (L === 6 ? 2 : 1)) === 2 ? [38, 54] : [46];
      for (const hx of hs) { ell(c, hx, 34 + bob, 9.5, 14, vg(c, 20, 48, shade(coat, .18), shade(coat, -.12))); ell(c, hx - 2, 28 + bob, 3.6, 5, "rgba(255,235,200,.28)"); c.strokeStyle = shade(coat, -.35); c.lineWidth = 1; for (let k = -2; k <= 2; k++) { c.beginPath(); c.moveTo(hx + k * 2.6, 21 + bob + Math.abs(k)); c.lineTo(hx + k * 3.2, 17.5 + bob + Math.abs(k) * 1.2 + Math.sin(t * 3 + k + seed) * .5 * sp); c.stroke(); } }
    }
    ell(c, 44, 50 + bob, 23, 11.5, vg(c, 38, 62, lite, dark));
    c.save(); c.beginPath(); c.ellipse(44, 50 + bob, 23, 11.5, 0, 0, TAU); c.clip();
    if (zebra) { c.strokeStyle = "#181418"; c.lineWidth = 2.6; for (let k = 0; k < 9; k++) { c.beginPath(); c.moveTo(24 + k * 5.4, 36 + bob); c.lineTo(20 + k * 5.4, 64 + bob); c.stroke(); } }
    if (deer) { c.fillStyle = "rgba(255,245,225,.8)"; for (let k = 0; k < 9; k++) { c.beginPath(); c.arc(28 + hash(k + 3) * 34, 42 + hash(k + 9) * 16 + bob, 1.5, 0, TAU); c.fill(); } }
    if (galaxy) { for (let k = 0; k < 9; k++) { c.fillStyle = `rgba(255,255,255,${.4 + .6 * Math.abs(Math.sin(t * 2 + k))})`; c.beginPath(); c.arc(26 + hash(k) * 38, 40 + hash(k + 5) * 20 + bob, 1.1, 0, TAU); c.fill(); } }
    c.restore();
    ell(c, 44, 44 + bob, 14, 3.6, "rgba(255,255,255,.2)"); // back light
    c.restore();
    // neck
    const nx = camel ? 3 : 0, hy0 = camel ? -7 : 0, hk = Math.sin(p * 2 + .6) * 1.1 * sp + hy0;
    c.beginPath(); c.moveTo(56, 42 + bob); c.quadraticCurveTo((camel ? 58 : 66) + nx, (camel ? 30 : 40) + bob, 76 + nx, 22 + bob + hk); c.lineTo(86 + nx, 27 + bob + hk); c.quadraticCurveTo(camel ? 74 : 76, camel ? 40 + bob : 48 + bob, camel ? 68 : 64, 60 + bob); c.closePath();
    c.fillStyle = vg(c, 20, 60, lite, coat); c.fill();
    if (camel) { c.fillStyle = shade(coat, -.3); for (let k = 0; k < 6; k++) { const u = .2 + k * .13; c.beginPath(); c.arc(60 + 14 * u + 4 * u, 52 + bob - 30 * u + hk * u * .8, 1.7, 0, TAU); c.fill(); } }
    // mane / flames / hair
    c.strokeStyle = maneC; c.lineWidth = fire ? 4 : 3; for (let k = 0; k < 8; k++) { const u = k / 7, bx = 56 + 20 * u + nx * u, by = 42 + bob - 20 * u + hk * u, w = Math.sin(p * 2 + k) * 2 * sp, fl = fire ? 4 + Math.abs(Math.sin(t * 9 + k * 2)) * 6 : 0; c.beginPath(); c.moveTo(bx, by); c.lineTo(bx - 5 + w, by + 4 - fl * .7); c.stroke(); }
    if (fire) { c.fillStyle = "rgba(255,214,90,.8)"; for (let k = 0; k < 4; k++) { const fx = 60 + k * 5, fy = 34 - k * 4 + bob - Math.abs(Math.sin(t * 8 + k)) * 6; c.beginPath(); c.arc(fx, fy, 1.8, 0, TAU); c.fill(); } }
    // head
    const hx = 82 + nx + hk * .3, hy = 28 + bob + hk;
    c.save(); c.translate(hx, hy); c.rotate(camel ? .35 : .62);
    ell(c, 2, 0, camel ? 9 : 12, camel ? 5 : 6.2, vg(c, -6, 6, lite, coat));
    ell(c, camel ? 9 : 12, 1.4, 5.2, 4.8, shade(coat, -.2));
    c.restore();
    ell(c, hx + 3.5, hy - 1.5, 1.5, 1.7, "#120a06"); ell(c, hx + 3.1, hy - 2, .5, .5, "#fff");
    const ear = Math.sin(t * 1.3 + seed) > .93 ? -2 : 0;
    c.fillStyle = dark; c.beginPath(); c.moveTo(hx - 4, hy - 4); c.lineTo(hx - 6, hy - 12 + ear); c.lineTo(hx - 0.5, hy - 6); c.closePath(); c.fill();
    if (L === 4) { c.fillStyle = "#ffe08a"; c.strokeStyle = "#c08a10"; c.lineWidth = .8; c.beginPath(); c.moveTo(hx - 1, hy - 5); c.lineTo(hx + 5, hy - 19); c.lineTo(hx + 4, hy - 4); c.closePath(); c.fill(); c.stroke(); }
    if (deer) { c.strokeStyle = "#6a4a2a"; c.lineWidth = 1.6; for (const dx of [-2, 3]) { c.beginPath(); c.moveTo(hx + dx, hy - 5); c.lineTo(hx + dx - 2, hy - 14); c.moveTo(hx + dx - 1, hy - 10); c.lineTo(hx + dx + 3, hy - 14); c.stroke(); } }
    if (star) { c.save(); c.translate(hx - 1, hy - 14); c.rotate(t); c.fillStyle = "#fff1a8"; for (let k = 0; k < 5; k++) { c.rotate(TAU / 5); c.fillRect(-.8, -5, 1.6, 5); } c.restore(); }
    leg(32, p, false); leg(62, p + Math.PI, false);
  }

  // ---------- vehicles ----------
  const VC = { jeep: "#c98a4b", buggy: "#e0b062", quad: "#8e5cff", truck: "#ffc21a" };
  function wheel(c, x, y, r, rot) {
    ell(c, x, y, r, r, "#1c1c22"); ell(c, x, y, r * .62, r * .62, "#9aa0ac"); ell(c, x, y, r * .22, r * .22, "#3a3d46");
    c.strokeStyle = "#555a66"; c.lineWidth = 1.2; for (let k = 0; k < 4; k++) { const a = rot + k * TAU / 4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * r * .6, y + Math.sin(a) * r * .6); c.stroke(); }
  }
  function dust(c, t, x0) { for (let k = 0; k < 4; k++) { const a = (t * 2.4 + k * .25) % 1; ell(c, x0 - a * 20, 80 - a * 10, 2 + a * 6, 2 + a * 5, `rgba(214,176,118,${(1 - a) * .45})`); } }
  function vehicle(c, t, kind, seed, col) {
    const color = col || VC[kind] || "#c98a4b", sp = RM ? 0 : 1, rot = t * 12 * sp, bob = Math.abs(Math.sin(t * 9 + seed)) * 1.4 * sp;
    ground(c, 34); dust(c, t, 16);
    c.save(); c.translate(0, -bob);
    if (kind === "truck") {
      rr(c, 7, 30, 46, 30, 3, vg(c, 30, 60, shade(color, .2), shade(color, -.25))); c.strokeStyle = shade(color, -.45); c.lineWidth = 1; for (let k = 1; k < 4; k++) { c.beginPath(); c.moveTo(7 + k * 11.5, 31); c.lineTo(7 + k * 11.5, 59); c.stroke(); }
      rr(c, 53, 38, 28, 22, 5, vg(c, 38, 60, shade("#c93a2e", .25), shade("#c93a2e", -.3))); c.fillStyle = "#cfe8f5"; c.beginPath(); c.moveTo(60, 42); c.lineTo(72, 42); c.lineTo(77, 52); c.lineTo(60, 52); c.closePath(); c.fill();
      rr(c, 78, 52, 6, 6, 2, "#ffe9a8"); wheel(c, 22, 68, 9.5, rot); wheel(c, 40, 68, 9.5, rot); wheel(c, 70, 68, 9.5, rot);
    } else if (kind === "buggy") {
      rr(c, 12, 52, 68, 9, 4, vg(c, 52, 61, shade(color, .25), shade(color, -.3)));
      c.strokeStyle = "#2a2d34"; c.lineWidth = 2.4; c.beginPath(); c.moveTo(30, 52); c.lineTo(34, 34); c.lineTo(60, 34); c.lineTo(66, 52); c.moveTo(47, 34); c.lineTo(47, 52); c.stroke();
      ell(c, 42, 43, 4, 4.6, "#f2c9a0"); rr(c, 36, 44, 12, 8, 3, "#3a2f2a"); ell(c, 42, 39, 5, 3.4, "#e8e8ee");
      rr(c, 72, 46, 9, 5, 2, shade(color, .1)); wheel(c, 27, 68, 13.5, rot); wheel(c, 68, 70, 10, rot);
    } else if (kind === "quad") {
      rr(c, 22, 48, 50, 9, 4, vg(c, 48, 57, shade(color, .3), shade(color, -.3))); rr(c, 28, 42, 22, 7, 3, "#2f2a33");
      ell(c, 38, 32, 5, 5.5, "#f2c9a0"); ell(c, 38, 29, 6, 4.6, "#e8e8ee"); rr(c, 32, 33, 11, 13, 4, "#2a67d6");
      c.strokeStyle = "#2a2d34"; c.lineWidth = 2.2; c.beginPath(); c.moveTo(62, 48); c.lineTo(60, 38); c.lineTo(48, 36); c.stroke();
      rr(c, 66, 46, 8, 4, 2, "#ffe9a8"); wheel(c, 28, 68, 11, rot); wheel(c, 66, 68, 11, rot);
    } else { // jeep
      rr(c, 10, 42, 72, 20, 5, vg(c, 42, 62, shade(color, .25), shade(color, -.3)));
      c.beginPath(); c.moveTo(28, 42); c.lineTo(34, 28); c.lineTo(62, 28); c.lineTo(70, 42); c.closePath(); c.fillStyle = shade(color, -.1); c.fill();
      c.beginPath(); c.moveTo(34, 41); c.lineTo(38, 31); c.lineTo(48, 31); c.lineTo(48, 41); c.closePath(); c.fillStyle = "#cfe8f5"; c.fill();
      c.beginPath(); c.moveTo(51, 41); c.lineTo(51, 31); c.lineTo(60, 31); c.lineTo(66, 41); c.closePath(); c.fill();
      rr(c, 78, 46, 6, 6, 2, "#ffe9a8"); ell(c, 7, 54, 6, 6, "#25252b"); wheel(c, 26, 66, 11, rot); wheel(c, 66, 66, 11, rot);
    }
    c.restore();
  }


  // ---------- arena fighter: a little knight with idle breathing, cape and sword sway ----------
  function knight(c, t, team, seed) {
    const sp = RM ? 0 : 1, br = Math.sin(t * 2.2 + seed) * 1.0 * sp, sw = Math.sin(t * 1.6 + seed) * .12 * sp;
    const col = Number(team) === 1 ? "#d94141" : "#3a78e8", dk = shade(col, -.4), lt = shade(col, .35);
    ground(c, 24);
    // cape
    const cw = Math.sin(t * 2.6 + seed) * 3 * sp;
    c.fillStyle = dk; c.beginPath(); c.moveTo(38, 38 + br); c.quadraticCurveTo(26 + cw, 62, 30 + cw * 1.4, 80); c.lineTo(66 + cw, 80); c.quadraticCurveTo(70 + cw, 60, 58, 38 + br); c.closePath(); c.fill();
    // legs and boots
    for (const lx of [40, 53]) { rr(c, lx, 62, 8, 18, 3, "#5a5f6e"); rr(c, lx - 1, 77, 11, 6, 3, "#2a2430"); }
    // torso armour with tabard
    rr(c, 33, 36 + br, 30, 28, 6, vg(c, 36, 64, "#c8cdd8", "#7a8091")); rr(c, 40, 38 + br, 16, 26, 3, vg(c, 38, 64, lt, col));
    c.fillStyle = "#ffd34d"; c.fillRect(46, 44 + br, 4, 10); c.fillRect(42, 48 + br, 12, 3);
    rr(c, 33, 58 + br, 30, 5, 2, "#4a3322");
    // shield arm (left)
    c.fillStyle = "#c8cdd8"; ell(c, 30, 46 + br, 6, 8, "#aeb4c2");
    c.beginPath(); c.moveTo(14, 36 + br); c.lineTo(34, 36 + br); c.lineTo(34, 52 + br); c.quadraticCurveTo(24, 66 + br, 14, 52 + br); c.closePath(); c.fillStyle = vg(c, 36, 62, lt, dk); c.fill(); c.strokeStyle = "#e8d28a"; c.lineWidth = 1.6; c.stroke();
    c.fillStyle = "#ffd34d"; c.beginPath(); c.arc(24, 46 + br, 3.2, 0, TAU); c.fill();
    // sword arm (right) with idle sway
    c.save(); c.translate(64, 46 + br); c.rotate(-.25 + sw);
    rr(c, -3, -6, 7, 16, 3, "#aeb4c2"); c.fillStyle = "#e8d28a"; c.fillRect(-6, -16, 13, 3);
    c.beginPath(); c.moveTo(-2, -16); c.lineTo(0.5, -42); c.lineTo(3, -16); c.closePath(); c.fillStyle = vg(c, -42, -16, "#ffffff", "#b9c2d4"); c.fill();
    c.restore();
    // head with helmet, visor, plume
    ell(c, 48, 31 + br, 10, 10.5, vg(c, 20, 42, "#e6e9f0", "#8e95a6"));
    rr(c, 41, 29 + br, 14, 4, 2, "#1c1a22"); c.fillStyle = "rgba(255,255,255,.4)"; c.fillRect(43, 30 + br, 4, 1.2);
    const pw = Math.sin(t * 3 + seed) * 3 * sp;
    c.strokeStyle = col; c.lineWidth = 4; c.lineCap = "round"; c.beginPath(); c.moveTo(48, 21 + br); c.quadraticCurveTo(52 + pw, 10, 58 + pw * 1.6, 16); c.stroke();
    c.strokeStyle = lt; c.lineWidth = 1.4; c.beginPath(); c.moveTo(48, 21 + br); c.quadraticCurveTo(52 + pw, 12, 56 + pw * 1.6, 16); c.stroke();
  }

  // a proper dromedary / bactrian, side view facing right: pacing gait, knee joints, S-curved neck, droopy lip, tufted tail
  function camelDraw(c, t, id, seed, col) {
    const sp = RM ? 0 : 1, two = /royal|legend/.test(id), fast = /swift|legend/.test(id), coat = col || "#c98a4b";
    const lite = shade(coat, .28), dark = shade(coat, -.35), deep = shade(coat, -.55);
    const p = t * (fast ? 7.2 : 5.6) * sp + seed, bob = Math.sin(p * 2) * 1.3 * sp, sway = Math.sin(p) * 1.2 * sp;
    c.save(); c.translate(48, 48); c.scale(.92, .92); c.translate(-54, -48); c.lineCap = "round"; c.lineJoin = "round";
    ground(c, 34);
    const hip = 52 + bob * .4;
    const leg = (x, ph, far) => {
      const a = .5 * Math.sin(ph) * sp, up = Math.max(0, Math.cos(ph)) * 5 * sp, H1 = 17, H2 = 16;
      const kx = x + Math.sin(a) * H1, ky = hip + Math.cos(a) * H1 * .9, b = a * .3 - .45 * Math.max(0, Math.cos(ph)) * sp, fx = kx + Math.sin(b) * H2, fy = Math.min(85, ky + Math.cos(b) * H2) - up;
      c.strokeStyle = far ? deep : dark; c.lineWidth = far ? 5.4 : 6.2; c.beginPath(); c.moveTo(x, hip); c.lineTo(kx, ky); c.lineTo(fx, fy); c.stroke();
      c.strokeStyle = far ? shade(coat, -.3) : coat; c.lineWidth = far ? 3.6 : 4.3; c.beginPath(); c.moveTo(x, hip); c.lineTo(kx, ky); c.lineTo(fx, fy); c.stroke();
      ell(c, kx, ky, 2.6, 2.6, far ? deep : dark); ell(c, fx + 1.5, fy + 1, 4.2, 2.3, "#2a1d14");
    };
    // camels pace: both legs of one side move together
    leg(31, p + Math.PI, true); leg(60, p + Math.PI, true);
    // tail with a tuft
    const tw = Math.sin(p * 1.3 + 1) * 4 * sp;
    c.strokeStyle = dark; c.lineWidth = 3; c.beginPath(); c.moveTo(25, 48 + bob); c.quadraticCurveTo(19, 56, 18 + tw * .4, 66); c.stroke();
    ell(c, 18 + tw * .5, 68, 2.6, 5, deep, tw * .05);
    // body + humps
    c.save(); c.translate(0, bob);
    const body = vg(c, 36, 64, lite, dark);
    for (const hx of two ? [36, 53] : [44]) { c.beginPath(); c.moveTo(hx - 11, 46); c.quadraticCurveTo(hx - 8, 22, hx, 21); c.quadraticCurveTo(hx + 8, 22 + (two ? 2 : 0), hx + 11, 46); c.closePath(); c.fillStyle = vg(c, 20, 46, shade(coat, .12), shade(coat, -.12)); c.fill(); ell(c, hx - 2, 29, 3, 5.5, "rgba(255,238,205,.3)", -.2); c.strokeStyle = deep; c.lineWidth = 1; for (let k = -2; k <= 2; k++) { c.beginPath(); c.moveTo(hx + k * 2.2, 21.5 + Math.abs(k) * .7); c.lineTo(hx + k * 2.7, 18 + Math.abs(k) + Math.sin(t * 3 + k + seed) * .5 * sp); c.stroke(); } }
    ell(c, 43, 50, 24, 11.5, body);
    ell(c, 43, 44, 15, 3.2, "rgba(255,240,215,.22)");
    // saddle blanket in the breed colour
    c.fillStyle = two ? "#7a2bd6" : fast ? "#d93a2a" : "#2a8a5a"; c.beginPath(); c.moveTo(two ? 30 : 36, 41); c.lineTo(two ? 60 : 52, 41); c.lineTo(two ? 58 : 50, 56); c.lineTo(two ? 32 : 38, 56); c.closePath(); c.globalAlpha = .88; c.fill(); c.globalAlpha = 1; c.strokeStyle = "#ffd34d"; c.lineWidth = 1.2; c.beginPath(); c.moveTo(two ? 32 : 38, 55); c.lineTo(two ? 58 : 50, 55); c.stroke();
    c.restore();
    // long S-curved neck, drawn thick with a lighter front edge
    const hy = 21 + bob + sway * .5, hx = 78 + sway * .3;
    c.beginPath(); c.moveTo(56, 42 + bob); c.bezierCurveTo(66, 38 + bob, 62, 24 + bob, 70 + sway * .3, hy + 2); c.lineTo(76 + sway * .3, hy + 8); c.bezierCurveTo(70, 34 + bob, 74, 46 + bob, 64, 58 + bob); c.closePath(); c.fillStyle = vg(c, 18, 58, lite, coat); c.fill();
    c.strokeStyle = deep; c.lineWidth = 1.1; for (let k = 0; k < 5; k++) { const u = k / 4; c.beginPath(); c.moveTo(60 + u * 11, 42 + bob - u * 14 - (1 - u) * 2); c.lineTo(57 + u * 10, 46 + bob - u * 14); c.stroke(); }
    // head: long skull, lower lip droops, eye with lid, ears
    c.save(); c.translate(hx, hy); c.rotate(.28);
    ell(c, 2, 0, 9.5, 4.6, vg(c, -5, 5, lite, coat)); ell(c, 9.5, 1.5, 5.4, 4, shade(coat, -.12)); ell(c, 11, 4.6, 4, 1.8, dark);
    ell(c, 14, 0.4, .9, .9, "#1a0f08"); c.restore();
    ell(c, hx + 1, hy - 1.4, 1.6, 1.6, "#130a05"); ell(c, hx + .6, hy - 1.9, .5, .5, "#fff");
    const ear = Math.sin(t * 1.3 + seed) > .92 ? -2 : 0; c.fillStyle = dark; c.beginPath(); c.moveTo(hx - 3, hy - 3); c.lineTo(hx - 5, hy - 9 + ear); c.lineTo(hx - 0.5, hy - 5); c.closePath(); c.fill();
    leg(36, p, false); leg(65, p, false);
    c.restore();
  }
    const DRAW = { camel: (c, t, a, seed, col) => camelDraw(c, t, a, seed, col), fighter: (c, t, a, seed) => knight(c, t, a, seed), horse: (c, t, a, seed) => { c.save(); c.translate(48, 48); c.scale(.92, .92); c.translate(-54, -48); animal(c, t, Number(a) || 1, seed); c.restore(); }, veh: (c, t, a, seed, col) => vehicle(c, t, a, seed, col) };

  // ---------- hydration ----------
  const reg = new Set(); let timer = 0, t0 = performance.now();
  function setup(el) {
    const [kind, arg] = String(el.dataset.sp).split(":"); if (!DRAW[kind]) return;
    const cv = document.createElement("canvas"); cv.width = S * DPR; cv.height = S * DPR; cv.className = "sp-cv"; cv.setAttribute("aria-hidden", "true");
    el.textContent = ""; el.appendChild(cv); el.dataset.hy = "1";
    const o = { el, cv, kind, arg, seed: hash(reg.size + (Number(arg) || 0)) * 6, col: el.dataset.spc || "" }; reg.add(o); paint(o, (performance.now() - t0) / 1000);
    if (!timer) timer = setInterval(frame, 33);
  }
  function paint(o, t) { const c = o.cv.getContext("2d"); c.setTransform(DPR, 0, 0, DPR, 0, 0); c.clearRect(0, 0, S, S); DRAW[o.kind](c, t, o.arg, o.seed, o.col); }
  function frame() {
    if (document.hidden) return; const t = (performance.now() - t0) / 1000;
    for (const o of reg) { if (!o.el.isConnected) { reg.delete(o); continue; } if (!o.cv.offsetParent) continue; paint(o, t); }
    if (!reg.size) { clearInterval(timer); timer = 0; }
  }
  function hydrate(root) { (root || document).querySelectorAll("[data-sp]:not([data-hy])").forEach(setup); }
  let pend = false;
  new MutationObserver(() => { if (pend) return; pend = true; Promise.resolve().then(() => { pend = false; hydrate(); }); }).observe(document.body, { childList: true, subtree: true });
  hydrate();
  // soft sun light over a scene: warm glow, slow light shafts, heat shimmer lines, vignette (visual only)
  function light(c, W, H, t) {
    c.save(); c.globalCompositeOperation = "screen"; const sg = c.createRadialGradient(W * .85, -H * .05, 4, W * .85, -H * .05, W * .9); sg.addColorStop(0, "rgba(255,226,150,.35)"); sg.addColorStop(1, "rgba(255,200,120,0)"); c.fillStyle = sg; c.fillRect(0, 0, W, H);
    if (!RM) for (let i = 0; i < 4; i++) { const a0 = 2.0 + i * .22 + Math.sin(t * .2 + i) * .03, lg = c.createLinearGradient(W * .85, 0, W * .85 + Math.cos(a0) * W, Math.sin(a0) * W); lg.addColorStop(0, "rgba(255,236,180,.1)"); lg.addColorStop(1, "rgba(255,236,180,0)"); c.fillStyle = lg; c.beginPath(); c.moveTo(W * .85, 0); c.lineTo(W * .85 + Math.cos(a0 - .06) * W * 1.2, Math.sin(a0 - .06) * W * 1.2); c.lineTo(W * .85 + Math.cos(a0 + .06) * W * 1.2, Math.sin(a0 + .06) * W * 1.2); c.closePath(); c.fill(); }
    c.globalCompositeOperation = "source-over"; const vg = c.createRadialGradient(W / 2, H / 2, H * .3, W / 2, H / 2, H * .8); vg.addColorStop(0, "rgba(40,20,0,0)"); vg.addColorStop(1, "rgba(40,20,0,.25)"); c.fillStyle = vg; c.fillRect(0, 0, W, H); c.restore();
  }
  window.Sprites = { hydrate, draw: DRAW, light };
})();
