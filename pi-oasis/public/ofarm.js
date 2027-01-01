// Pi Oasis - Farm. Build. Play.: plant and harvest on 12 plots, a camel carries the crates to the fountain, levels 1-10, quests,
// a real day and night cycle and a Pi shop. Texts inside the game are English only. Rules and prices live in ofarm-logic.js.
// Coins, XP, level and plots are kept in this browser and, for a signed-in player, on the account (the server keeps the purchases).
(function () {
  const $ = (id) => document.getElementById(id);
  const L = window.OFarmLogic, ART = window.ExpressArt, Pi = window.PiBridge, G = window.OasisGame;
  if (!L || !ART || !$("ofarm")) return;
  const W = 360, H = 640, KEY = "po_ofarm_v1", DKEY = "po_ofarm_demo", AUTO_MS = 45000;
  const hash = (n) => { let h = Math.imul(n + 1, 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const lerp = (a, b, k) => a + (b - a) * k;

  let st = L.fresh(), buys = L.freeBuys(), cv, ctx, bg, raf = 0, last = 0, tClock = 0, dpr = 1, modal = "", msgT = 0, saveT = 0, autoT = 0;
  let nightTarget = 0, nightK = 0, parts = [], floats = [], banner = 0, bannerTxt = ["", ""], builtOnce = false, lastFilter = "";
  const camel = { ph: "wait", u: 0, t: 0, n: 0, alpha: 1, walk: 0 };
  try { const raw = localStorage.getItem(KEY); if (raw) st = L.norm(JSON.parse(raw)); } catch (e) {}
  const loadDemo = () => { try { return L.normBuys(JSON.parse(localStorage.getItem(DKEY) || "{}")); } catch (e) { return L.freeBuys(); } };
  const loggedIn = () => !!(G && G.account);
  buys = loadDemo();

  // ---------- layout of the scene (all in 360 x 640 picture units) ----------
  const PLOT_W = 38, PLOT_H = 25;
  const PLOTS = [];
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) PLOTS.push([26 + c * 41, 432 + r * 33]);   // left field 0-5
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) PLOTS.push([256 + c * 41, 458 + r * 34]); // right field 6-11
  for (let c = 0; c < 3; c++) PLOTS.push([26 + c * 41, 498]);                                      // extra field 12-14
  const LAMPS = [[68, 560], [289, 598], [243, 545], [142, 448]];
  const WINDOWS = [[228, 188], [240, 192], [252, 186], [264, 192], [276, 187], [214, 196]];
  const PALMS = [[38, 372, 1], [338, 392, 1.05], [312, 352, .9]];
  const ROAD = [[190, 604], [172, 545], [184, 478], [176, 412], [182, 356], [182, 334]];
  const FOUNT = { x: 181, top: 258, base: 318 };
  const STARS = Array.from({ length: 70 }, (_, i) => ({ x: hash(i * 5) * W, y: hash(i * 7 + 1) * 150, r: .5 + hash(i * 11) * 1.1, p: hash(i * 13) * 6.28 }));
  const SPARK = Array.from({ length: 30 }, (_, i) => { const a = hash(i * 3) * 6.28, d = Math.sqrt(hash(i * 5 + 2)); return { x: 168 + Math.cos(a) * d * 128, y: 304 + Math.sin(a) * d * 46, p: hash(i * 9) * 6.28, s: 1.5 + hash(i * 7) * 2.5 }; });
  const FLIES = Array.from({ length: 16 }, (_, i) => ({ x: hash(i * 3) * W, y: 330 + hash(i * 5) * 250, p: hash(i * 7) * 6.28, sp: .3 + hash(i * 11) * .6 }));

  const now = () => Date.now();
  const MOTES = Array.from({ length: 22 }, (_, i) => ({ x: (i * 97) % 360, y: 120 + (i * 53) % 420, r: .8 + (i % 3) * .5, v: .3 + (i % 4) * .15, p: i * 1.7 }));
  // living scene: birds glide across the sky, butterflies drift near the plots, leaves fall from the palms (skipped when the phone asks for less motion)
  const RM = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const BIRDS = Array.from({ length: 4 }, (_, i) => ({ y: 70 + i * 34 + hash(i * 13) * 20, v: 14 + i * 5, p: i * 2.3, x0: hash(i * 17) * W, s: .8 + hash(i * 19) * .5 }));
  const BFLY = Array.from({ length: 5 }, (_, i) => ({ x: 40 + hash(i * 23) * 280, y: 400 + hash(i * 29) * 190, p: i * 1.9, c: ["#ffd34d", "#ff8fb1", "#8fd3ff", "#ffffff", "#ffb347"][i] }));
  const LEAVES = Array.from({ length: 7 }, (_, i) => ({ x: hash(i * 31) * W, y0: hash(i * 37) * 300, v: 9 + hash(i * 41) * 9, p: i * 1.3 }));
  function drawLife(c, t, nk) {
    if (RM) return;
    const day = 1 - nk;
    if (day > .05) for (const b of BIRDS) { // a small bird: two wing strokes that flap
      const x = ((b.x0 + t * b.v) % (W + 60)) - 30, y = b.y + Math.sin(t * .7 + b.p) * 6, f = Math.sin(t * 7 + b.p) * 3.2 * b.s;
      c.save(); c.globalAlpha = .75 * day; c.strokeStyle = "#2b1d12"; c.lineWidth = 1.4; c.lineCap = "round"; c.beginPath(); c.moveTo(x - 5 * b.s, y - f); c.quadraticCurveTo(x - 2 * b.s, y - 2.5 * b.s, x, y); c.quadraticCurveTo(x + 2 * b.s, y - 2.5 * b.s, x + 5 * b.s, y - f); c.stroke(); c.restore();
    }
    if (day > .3) for (const f of BFLY) { // butterflies wander in slow loops
      const x = f.x + Math.sin(t * .5 + f.p) * 34 + Math.sin(t * 1.3 + f.p) * 8, y = f.y + Math.cos(t * .7 + f.p) * 22, w = Math.abs(Math.sin(t * 9 + f.p)) * 3 + .6;
      c.save(); c.globalAlpha = .9 * day; c.fillStyle = f.c; c.beginPath(); c.ellipse(x - 1.6, y, w, 2.4, -.4, 0, 6.2832); c.ellipse(x + 1.6, y, w, 2.4, .4, 0, 6.2832); c.fill(); c.fillStyle = "#3a2410"; c.fillRect(x - .4, y - 2, .8, 4); c.restore();
    }
    for (const l of LEAVES) { // leaves falling and turning
      const y = (l.y0 + t * l.v) % (H * .8), x = (l.x + Math.sin(t * .8 + l.p) * 20) % W;
      c.save(); c.translate(x, y); c.rotate(Math.sin(t * 1.5 + l.p) * 1.2); c.globalAlpha = .55 * (1 - y / (H * .8)) + .1; c.fillStyle = "#4f9b3a"; c.beginPath(); c.ellipse(0, 0, 3.2, 1.3, 0, 0, 6.2832); c.fill(); c.restore();
    }
  }
  const isNight = () => nightK > .5;
  function save(immediate) {
    st.at = now();
    try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {}
    if (!loggedIn() || !Pi || !Pi.ofarmSave) return;
    clearTimeout(saveT);
    const go = () => { Pi.ofarmSave(st).catch(() => {}); };
    if (immediate) go(); else saveT = setTimeout(go, 3000);
  }
  const say = (txt) => { const el = $("ofMsg"); if (el) { el.textContent = txt; el.classList.add("on"); } msgT = 3.2; };
  const fl = (x, y, txt, color) => floats.push({ x, y, txt, color: color || "#ffe066", life: 1.3 });
  const plotCount = () => L.plotCount(buys);

  // ---------- rules in action ----------
  function addXp(base, x, y) {
    const gain = L.xpGain(base, buys, isNight()), before = L.levelOf(st.xp);
    st.xp = Math.min(L.XP_MAX, st.xp + gain);
    const after = L.levelOf(st.xp);
    if (x !== undefined) fl(x, y - 14, "+" + gain + " XP", "#9fe8ff");
    for (let l = before + 1; l <= after; l++) { const bonus = L.levelReward(l); st.coins = Math.min(L.COINS_MAX, st.coins + bonus); celebrate(l, bonus); }
  }
  function celebrate(level, bonus) {
    banner = 3; bannerTxt = ["GROWN!", "LEVEL " + level + " · +" + bonus + " COINS"];
    for (let i = 0; i < 70; i++) { const a = Math.random() * 6.283, v = 60 + Math.random() * 160; parts.push({ x: W / 2, y: 250, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, g: 220, life: 1.4, max: 1.4, r: 1.5 + Math.random() * 2.5, c: i % 3 ? "#ffd34d" : "#fff6c2" }); }
  }
  function plant(i) {
    if (st.coins < L.PLANT_COST) return say("NEED " + L.PLANT_COST + " COINS TO PLANT");
    st.coins -= L.PLANT_COST; st.plots[i] = now(); st.mp.pl++;
    const [x, y] = PLOTS[i]; fl(x, y - 10, "-" + L.PLANT_COST, "#ffb0a0"); addXp(L.XP_PLANT, x, y);
    for (let k = 0; k < 8; k++) parts.push({ x, y: y + 4, vx: (Math.random() - .5) * 50, vy: -20 - Math.random() * 30, g: 160, life: .5, max: .5, r: 1.4, c: "#8a5a2c" });
    say("PLANTED"); save(); refresh();
  }
  function harvest(i) {
    const gain = L.harvestCoins(buys);
    st.plots[i] = 0; st.coins = Math.min(L.COINS_MAX, st.coins + gain); st.mp.ha++; st.cq = Math.min(50, st.cq + 1);
    const [x, y] = PLOTS[i]; fl(x, y - 8, "+" + gain, "#ffe066"); addXp(L.XP_HARVEST, x, y);
    for (let k = 0; k < 16; k++) parts.push({ x, y: y - 6, vx: (Math.random() - .5) * 90, vy: -50 - Math.random() * 70, g: 260, life: .7, max: .7, r: 1.6 + Math.random() * 1.6, c: k % 2 ? "#ffd34d" : "#fff1a8" });
    say("HARVESTED +" + gain + " COINS"); save(); refresh();
  }
  // every ripe plot at once
  function ripeList() { const out = [], pc = plotCount(); for (let i = 0; i < pc; i++) { const t0 = st.plots[i]; if (t0 && (now() - t0) / L.GROW_MS >= 1) out.push(i); } return out; }
  function collectAll() { for (const i of ripeList()) harvest(i); }
  // players board: this week's top 3 and my place, from the same data as the Ranking tab (refreshed every minute while the farm is open)
  let rankD = null, rankAt = 0;
  async function loadRank() {
    if (!Pi || !Pi.leaderboard || Date.now() - rankAt < 55000) return; rankAt = Date.now();
    try { rankD = await Pi.leaderboard(); } catch (e) { rankAt = 0; } drawRank();
  }
  function drawRank() {
    const el = $("ofRank"); if (!el) return;
    const top = (rankD && rankD.top) || []; if (!top.length) { el.classList.add("hidden"); return; }
    const me = G && G.account ? top.findIndex((x) => x.username === G.account.username) : -1, esc = (x) => String(x).replace(/[&<>"]/g, "");
    el.innerHTML = "<span>🏆</span>" + top.slice(0, 3).map((x, i) => `<b>${["🥇", "🥈", "🥉"][i]} ${esc(x.username)} <i>${x.score}</i></b>`).join("") + (me >= 3 ? `<em>YOU #${me + 1}</em>` : me < 0 && G && G.account ? `<em>TOP 100?</em>` : "");
    el.classList.remove("hidden");
  }
  function deliver(n) {
    const gain = L.deliverCoins(buys) * n;
    st.coins = Math.min(L.COINS_MAX, st.coins + gain); st.mp.de += n;
    fl(FOUNT.x, FOUNT.base - 20, "+" + gain, buys.fountain ? "#ffd34d" : "#bfeaff");
    for (let k = 0; k < 26; k++) { const a = -Math.PI * Math.random(); parts.push({ x: FOUNT.x, y: FOUNT.base, vx: Math.cos(a) * (30 + Math.random() * 60), vy: Math.sin(a) * (50 + Math.random() * 70), g: 240, life: .8, max: .8, r: 1.4 + Math.random() * 1.6, c: buys.fountain ? "#ffd34d" : "#e6f8ff" }); }
    addXp(L.XP_DELIVER * n, FOUNT.x, FOUNT.base - 24);
    say("DELIVERED " + n + (n > 1 ? " CRATES" : " CRATE")); save(); refresh();
  }
  function tapPlot(i) {
    const t0 = st.plots[i];
    if (!t0) return plant(i);
    const p = (now() - t0) / L.GROW_MS;
    if (p >= 1) return harvest(i);
    say("GROWING " + Math.floor(p * 100) + "%");
  }

  // ---------- camel trips ----------
  function roadAt(u) {
    const n = ROAD.length - 1, f = clamp(u, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), k = f - i;
    const a = ROAD[i], b = ROAD[i + 1], x = lerp(a[0], b[0], k), y = lerp(a[1], b[1], k);
    return { x, y, s: lerp(.13, .4, clamp((y - 334) / (604 - 334), 0, 1)) };
  }
  function camelStep(dt) {
    const c = camel;
    if (c.ph === "wait") {
      c.alpha = Math.min(1, c.alpha + dt * 2.5);
      if (st.cq > 0) { c.n = Math.min(st.cq, L.camelCarry(buys)); st.cq -= c.n; c.ph = "go"; c.u = 0; c.t = 0; save(); refresh(); }
    } else if (c.ph === "go") {
      c.t += dt * 1000; c.u = clamp(c.t / L.tripMs(buys), 0, 1); c.walk += dt * (buys.camel ? 1.5 : 1);
      if (c.u >= 1) { c.ph = "drop"; c.t = 0; deliver(c.n); }
    } else if (c.ph === "drop") {
      c.t += dt * 1000; c.n = 0;
      if (c.t > 700) { c.ph = "away"; c.t = 0; }
    } else if (c.ph === "away") { // fades out at the fountain, comes back at the start of the road
      c.t += dt * 1000; c.alpha = clamp(1 - c.t / 450, 0, 1);
      if (c.t > 450 + L.tripMs(buys) * .35) { c.ph = "wait"; c.u = 0; c.alpha = 0; }
    }
  }

  // ---------- drawing ----------
  function drawCrate(c, x, y, s) {
    const w = 11 * s, h = 9 * s; c.fillStyle = "#b8742f"; c.fillRect(x - w, y - h, w * 2, h * 2);
    c.strokeStyle = "#6a3c12"; c.lineWidth = Math.max(.6, 1.2 * s); c.strokeRect(x - w, y - h, w * 2, h * 2); c.beginPath(); c.moveTo(x - w, y); c.lineTo(x + w, y); c.stroke();
    c.fillStyle = "#e2a550"; c.fillRect(x - w + 1, y - h + 1, w * 2 - 2, 2 * s);
  }
  function drawPlot(c, i, t) {
    const [cx, cy] = PLOTS[i], t0 = st.plots[i], p = t0 ? clamp((now() - t0) / L.GROW_MS, 0, 1) : -1, w = PLOT_W, h = PLOT_H;
    // raised bed
    c.beginPath(); c.roundRect ? c.roundRect(cx - w / 2 - 2, cy - h / 2 - 2, w + 4, h + 4, 7) : c.rect(cx - w / 2 - 2, cy - h / 2 - 2, w + 4, h + 4); c.fillStyle = "rgba(25,12,3,.55)"; c.fill();
    const g = c.createLinearGradient(0, cy - h / 2, 0, cy + h / 2); g.addColorStop(0, "#7d5030"); g.addColorStop(1, "#4a2a12");
    c.beginPath(); c.roundRect ? c.roundRect(cx - w / 2, cy - h / 2, w, h, 6) : c.rect(cx - w / 2, cy - h / 2, w, h); c.fillStyle = g; c.fill();
    c.strokeStyle = "rgba(255,225,170,.35)"; c.lineWidth = 1; c.stroke();
    c.strokeStyle = "rgba(30,14,4,.5)"; for (let k = 0; k < 3; k++) { const yy = cy - h / 2 + 5 + k * 7; c.beginPath(); c.moveTo(cx - w / 2 + 4, yy); c.lineTo(cx + w / 2 - 4, yy); c.stroke(); }
    if (p < 0) { // empty: a faint plus invites a tap
      c.strokeStyle = "rgba(255,240,200," + (.28 + .12 * Math.sin(t * 2 + i)) + ")"; c.lineWidth = 1.6; c.beginPath(); c.moveTo(cx - 4, cy); c.lineTo(cx + 4, cy); c.moveTo(cx, cy - 4); c.lineTo(cx, cy + 4); c.stroke(); return;
    }
    const e = smooth(p), hgt = lerp(3, 21, e), ripe = smooth((p - .8) / .2), col = p < .8 ? "#5fbf4a" : mixCol("#5fbf4a", "#dcb83a", ripe);
    if (p >= 1) { const a = .25 + .15 * Math.sin(t * 4 + i), gl = c.createRadialGradient(cx, cy - 6, 2, cx, cy - 6, 24); gl.addColorStop(0, "rgba(255,226,120," + a * 2 + ")"); gl.addColorStop(1, "rgba(255,226,120,0)"); c.fillStyle = gl; c.fillRect(cx - 26, cy - 32, 52, 52); }
    for (let k = 0; k < 6; k++) {
      const bx = cx - 14 + k * 5.6, sway = Math.sin(t * 1.7 + k * 1.3 + i) * (.6 + 1.6 * e), by = cy + 5 - (k % 2) * 2, tipx = bx + sway, tipy = by - hgt * (.82 + .18 * hash(k + i * 7));
      c.strokeStyle = col; c.lineWidth = 1.5; c.lineCap = "round"; c.beginPath(); c.moveTo(bx, by); c.quadraticCurveTo(bx + sway * .3, (by + tipy) / 2, tipx, tipy); c.stroke();
      if (p > .12) { c.lineWidth = 1; c.beginPath(); c.moveTo(bx, by - hgt * .35); c.lineTo(bx - 3 - 2 * e, by - hgt * .6); c.moveTo(bx, by - hgt * .25); c.lineTo(bx + 3 + 2 * e, by - hgt * .5); c.stroke(); }
      if (p > .55) { const q = smooth((p - .55) / .45); c.save(); c.translate(tipx, tipy); c.rotate(sway * .08); c.beginPath(); c.ellipse(0, -2.5 * q, 1.5 + 1.1 * q, 3 + 4 * q, 0, 0, 6.2832); c.fillStyle = mixCol("#8bc34a", "#e6c24a", ripe); c.fill(); c.restore(); }
    }
    if (p >= 1) { // sparkle on a ripe plot
      const a = Math.max(0, Math.sin(t * 5 + i * 2)); c.strokeStyle = "rgba(255,248,200," + a + ")"; c.lineWidth = 1.2;
      const sx = cx + Math.sin(i * 3) * 8, sy = cy - 14; c.beginPath(); c.moveTo(sx - 3, sy); c.lineTo(sx + 3, sy); c.moveTo(sx, sy - 3); c.lineTo(sx, sy + 3); c.stroke();
    }
  }
  function mixCol(a, b, k) { const f = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)), p = f(a), q = f(b); return "rgb(" + p.map((v, i) => Math.round(v + (q[i] - v) * k)).join(",") + ")"; }
  function drawPalm(c, x, y, s, t, seed) {
    c.fillStyle = "rgba(20,10,0,.28)"; c.beginPath(); c.ellipse(x + 5 * s, y + 2, 24 * s, 6 * s, 0, 0, 6.2832); c.fill();
    const lean = (hash(seed) - .5) * 14 * s, h = 92 * s, sx = (u) => x + lean * u * u, sy = (u) => y - h * u;
    // tapered trunk with growth rings and side light
    const tg = c.createLinearGradient(x - 6 * s, 0, x + 8 * s, 0); tg.addColorStop(0, "#4a3219"); tg.addColorStop(.45, "#8d6a3e"); tg.addColorStop(1, "#3b2712");
    c.beginPath(); c.moveTo(sx(0) - 7 * s, sy(0));
    for (let u = 0; u <= 1.001; u += .1) c.lineTo(sx(u) - (7 - 3.2 * u) * s, sy(u));
    for (let u = 1; u >= -.001; u -= .1) c.lineTo(sx(u) + (7 - 3.2 * u) * s, sy(u));
    c.closePath(); c.fillStyle = tg; c.fill();
    c.strokeStyle = "rgba(25,12,3,.45)"; c.lineWidth = 1; for (let u = .05; u < 1; u += .07) { const w = (7 - 3.2 * u) * s; c.beginPath(); c.moveTo(sx(u) - w, sy(u)); c.quadraticCurveTo(sx(u), sy(u) + 2.5 * s, sx(u) + w, sy(u)); c.stroke(); }
    const tx = sx(1), ty = sy(1), sw = Math.sin(t * 1.3 + seed) * 3 * s;
    // crown: each frond is a curved rib with many leaflets
    for (let i = 0; i < 11; i++) {
      const a = -Math.PI + (i / 10) * Math.PI * 1.0 + (hash(seed + i) - .5) * .25, len = (40 + hash(seed + i * 3) * 14) * s;
      const ex = tx + Math.cos(a) * len + sw * 1.4, ey = ty + Math.sin(a) * len * .5 + 20 * s, cx2 = tx + Math.cos(a) * len * .55 + sw, cy2 = ty + Math.sin(a) * len * .55 - 14 * s;
      c.strokeStyle = i % 2 ? "#2c7d34" : "#3c9b45"; c.lineWidth = 2 * s; c.beginPath(); c.moveTo(tx, ty); c.quadraticCurveTo(cx2, cy2, ex, ey); c.stroke();
      c.lineWidth = 1.1 * s;
      for (let k = 1; k <= 9; k++) { const u = k / 10, px = (1 - u) * (1 - u) * tx + 2 * u * (1 - u) * cx2 + u * u * ex, py = (1 - u) * (1 - u) * ty + 2 * u * (1 - u) * cy2 + u * u * ey, ll = (11 - 7 * u) * s;
        c.strokeStyle = (k + i) % 2 ? "#2f8a38" : "#47ad50"; c.beginPath(); c.moveTo(px, py); c.lineTo(px - 2 * s, py + ll); c.moveTo(px, py); c.lineTo(px + 2 * s, py - ll * .5 + ll * .7); c.stroke(); }
    }
    for (let i = 0; i < 5; i++) { c.fillStyle = i % 2 ? "#b9651a" : "#d98a2a"; c.beginPath(); c.ellipse(tx - 6 * s + i * 3.2 * s, ty + 5 * s + (i % 2) * 2 * s, 2.1 * s, 3 * s, 0, 0, 6.2832); c.fill(); }
  }
  function glow(c, x, y, r, rgb, a) { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, "rgba(" + rgb + "," + a + ")"); g.addColorStop(1, "rgba(" + rgb + ",0)"); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
  function star4(c, x, y, r, a, rgb) { c.strokeStyle = "rgba(" + rgb + "," + a + ")"; c.lineWidth = 1; c.beginPath(); c.moveTo(x - r, y); c.lineTo(x + r, y); c.moveTo(x, y - r); c.lineTo(x, y + r); c.stroke(); glow(c, x, y, r * 1.8, rgb, a * .5); }

  function draw(dt) {
    const c = ctx, t = tClock, nk = nightK;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    // night: the picture is darkened and tinted blue by the page (CSS filter), a blue multiply layer deepens it
    if (nk > .01) { c.globalCompositeOperation = "multiply"; const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "rgba(40,55,120," + .55 * nk + ")"); g.addColorStop(1, "rgba(60,70,120," + .35 * nk + ")"); c.fillStyle = g; c.fillRect(0, 0, W, H); c.globalCompositeOperation = "source-over"; }
    // stars and moon
    if (nk > .02) {
      for (const s of STARS) { const a = nk * (.35 + .65 * Math.abs(Math.sin(t * 1.2 + s.p))); c.fillStyle = "rgba(255,255,245," + a + ")"; c.beginPath(); c.arc(s.x, s.y, s.r, 0, 6.2832); c.fill(); }
      const mx = 208, my = 112 - (1 - nk) * 40; glow(c, mx, my, 54, "190,210,255", .35 * nk);
      c.globalAlpha = nk; c.fillStyle = "#f4f1e2"; c.beginPath(); c.arc(mx, my, 15, 0, 6.2832); c.fill();
      c.fillStyle = "rgba(170,170,160,.45)"; for (const [dx, dy, r] of [[-5, -3, 3.4], [4, 4, 2.6], [3, -6, 1.8]]) { c.beginPath(); c.arc(mx + dx, my + dy, r, 0, 6.2832); c.fill(); }
      c.globalAlpha = 1;
    }
    // palace windows glow at night
    if (nk > .05) for (const [x, y] of WINDOWS) glow(c, x, y, 9, "255,205,110", .8 * nk * (.8 + .2 * Math.sin(t * 3 + x)));
    // water: moving glints, and the moon on the lake at night
    c.save();
    for (const s of SPARK) { const a = Math.pow(Math.max(0, Math.sin(t * 1.6 + s.p)), 3); if (a > .02) star4(c, s.x + Math.sin(t * .6 + s.p) * 3, s.y, s.s, a * (1 - .35 * nk), nk > .5 ? "190,215,255" : "255,255,240"); }
    if (nk > .05) { c.globalAlpha = .28 * nk; for (let k = 0; k < 5; k++) { c.fillStyle = "#dfe8ff"; c.fillRect(290 - 130 + Math.sin(t * 1.4 + k) * 4 - k * 2, 292 + k * 9, 60 - k * 5, 1.6); } c.globalAlpha = 1; }
    c.restore();
    // fountain light
    if (buys.fountain) glow(c, FOUNT.x, FOUNT.top + 40, 70, "255,205,80", .32 + .08 * Math.sin(t * 2));
    else if (nk > .05) glow(c, FOUNT.x, FOUNT.top + 50, 60, "150,200,255", .22 * nk);
    // spray
    const gold = !!buys.fountain, rate = 100 * dt;
    for (let k = 0; k < rate + (Math.random() < rate % 1 ? 1 : 0); k++) parts.push({ spray: 1, x: FOUNT.x + (Math.random() - .5) * 4, y: FOUNT.top + 6, vx: (Math.random() - .5) * 20, vy: -(62 + Math.random() * 26), g: 190, life: 1.5, max: 1.5, r: .8 + Math.random() * 1.3, c: gold ? "255,214,90" : "225,246,255" });
    // extra palms the player bought
    for (let k = 0; k < buys.palm; k++) { const p = PALMS[k]; drawPalm(c, p[0], p[1], p[2], t, 3 + k * 5); }
    // lanterns: lit road posts (owned) glow at night
    if (buys.lantern) for (let k = 0; k < LAMPS.length; k++) { const [x, y] = LAMPS[k], fl2 = .85 + .15 * Math.sin(t * 7 + k * 2); glow(c, x, y - 22, 5 + 15 * nk, "255,190,90", (.3 + .5 * nk) * fl2); c.fillStyle = "rgba(255,230,160," + (.55 + .45 * nk) + ")"; c.beginPath(); c.arc(x, y - 22, 2.2, 0, 6.2832); c.fill(); }
    // plots
    const pc = plotCount(); for (let i = 0; i < pc; i++) drawPlot(c, i, t);
    // camel and its crates
    if (camel.alpha > .02) {
      const u = camel.ph === "go" ? camel.u : camel.ph === "wait" || camel.ph === "away" && camel.t > 450 ? 0 : camel.ph === "drop" || camel.ph === "away" ? 1 : 0, pt = roadAt(u), moving = camel.ph === "go";
      c.save(); c.globalAlpha = camel.alpha * .3; c.fillStyle = "#2a1a08"; c.beginPath(); c.ellipse(pt.x + 4 * pt.s, pt.y + 2 * pt.s, 30 * pt.s, 6 * pt.s, 0, 0, 6.2832); c.fill(); c.restore();
      c.save(); c.globalAlpha = camel.alpha; c.translate(pt.x, pt.y); c.scale(pt.s, pt.s); c.translate(0, -ART.GY);
      ART.camel(c, { x: 0, noCart: true, skin: "", d: moving ? camel.walk * 5 : 0, t: moving ? tClock : 0, lean: 0, grace: 0 });
      for (let k = 0; k < camel.n; k++) drawCrate(c, (k ? 14 : -10) , ART.GY - 118 - k * 3, 1.35);
      c.restore();
    }
    // fireflies
    if (nk > .05) for (const f of FLIES) { const x = f.x + Math.sin(t * f.sp + f.p) * 18, y = f.y + Math.cos(t * f.sp * 1.3 + f.p) * 12, a = nk * (.3 + .7 * Math.max(0, Math.sin(t * 2.4 + f.p))); glow(c, x, y, 7, "230,255,140", a * .8); }
    // realism pass: warm sun glow and slow light shafts by day, haze over the palace, floating dust motes, soft vignette
    if (nk < .98) {
      const dk = 1 - nk; c.save();
      const sg = c.createRadialGradient(262, 58, 4, 262, 58, 190); sg.addColorStop(0, "rgba(255,226,150," + .42 * dk + ")"); sg.addColorStop(1, "rgba(255,200,120,0)"); c.globalCompositeOperation = "screen"; c.fillStyle = sg; c.fillRect(0, 0, W, 330);
      for (let i = 0; i < 6; i++) { const a0 = 1.7 + i * .19 + Math.sin(t * .15 + i) * .03, w = .05 + .02 * Math.sin(t * .3 + i * 2), lg = c.createLinearGradient(262, 58, 262 + Math.cos(a0) * 420, 58 + Math.sin(a0) * 420); lg.addColorStop(0, "rgba(255,236,180," + (.12 * dk) + ")"); lg.addColorStop(1, "rgba(255,236,180,0)"); c.fillStyle = lg; c.beginPath(); c.moveTo(262, 58); c.lineTo(262 + Math.cos(a0 - w) * 460, 58 + Math.sin(a0 - w) * 460); c.lineTo(262 + Math.cos(a0 + w) * 460, 58 + Math.sin(a0 + w) * 460); c.closePath(); c.fill(); }
      c.globalCompositeOperation = "source-over";
      c.fillStyle = "rgba(255,240,205," + .05 * dk + ")"; for (let i = 0; i < 5; i++) c.fillRect(Math.sin(t * 1.3 + i) * 2.5, 168 + i * 3.2, W, 1.4);
      c.restore();
    }
    for (const m of MOTES) { const x = (m.x + t * m.v * 6) % (W + 20) - 10, y = m.y + Math.sin(t * .9 + m.p) * 8; c.fillStyle = "rgba(255,244,210," + (.18 + .22 * Math.abs(Math.sin(t * 1.4 + m.p))) * (1 - .6 * nk) + ")"; c.beginPath(); c.arc(x, y, m.r, 0, 6.2832); c.fill(); }
    drawLife(c, t, nk);
    { const vg = c.createRadialGradient(W / 2, H * .5, H * .3, W / 2, H * .5, H * .75); vg.addColorStop(0, "rgba(40,20,0,0)"); vg.addColorStop(1, "rgba(40,20,0,.28)"); c.fillStyle = vg; c.fillRect(0, 0, W, H); }
    // particles
    parts = parts.filter((p) => (p.life -= dt) > 0 && !(p.spray && p.y > FOUNT.base));
    for (const p of parts) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt;
      const a = clamp(p.life / p.max, 0, 1);
      if (p.spray) { c.fillStyle = "rgba(" + p.c + "," + (.55 * a + .15) + ")"; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.2832); c.fill(); }
      else { c.globalAlpha = a; c.fillStyle = p.c; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.2832); c.fill(); c.globalAlpha = 1; }
    }
    // floating numbers
    floats = floats.filter((f) => (f.life -= dt) > 0);
    c.textAlign = "center"; c.font = "800 13px system-ui, sans-serif"; c.lineWidth = 3;
    for (const f of floats) { f.y -= 26 * dt; c.globalAlpha = clamp(f.life / .6, 0, 1); c.strokeStyle = "rgba(40,20,0,.85)"; c.strokeText(f.txt, f.x, f.y); c.fillStyle = f.color; c.fillText(f.txt, f.x, f.y); c.globalAlpha = 1; }
  }

  // ---------- screens ----------
  function refresh() {
    const lb = L.levelBar(st.xp);
    const set = (id, v) => { const el = $(id); if (el && el.textContent !== String(v)) el.textContent = v; };
    set("ofCoins", st.coins); set("ofLv", lb.level);
    const bar = $("ofXp"); if (bar) bar.style.width = lb.pct + "%";
    set("ofXpT", lb.level >= L.MAX_LEVEL ? "MAX LEVEL" : lb.cur + " / " + lb.need + " XP");
    const dn = $("ofDn"); if (dn) dn.textContent = nightTarget ? "DAY" : "NIGHT";
    if (modal) renderModal();
  }
  function shopHtml() {
    const rows = L.PACKS.map((pk) => {
      const n = buys[pk.id], full = n >= pk.max;
      const own = pk.max > 1 ? ` · OWNED ${n}/${pk.max}` : full ? " · OWNED" : "";
      return `<div class="of-row"><div><b>${pk.name}</b><small>${pk.desc}${own}</small></div>${full ? `<i class="of-own">OWNED</i>` : `<button class="of-buy" data-of="buy" data-pack="${pk.id}">${pk.price} π</button>`}</div>`;
    }).join("");
    const note = loggedIn() ? "Paid with Pi. Digital items for this game only; they are saved to your account." : "DEMO MODE · open Pi Oasis in Pi Browser to pay with Pi. Nothing is charged here.";
    return `<h3>PI SHOP</h3><div class="of-list">${rows}</div><small class="of-note">${note}</small><button class="of-x" data-of="close">CLOSE</button>`;
  }
  function questHtml() {
    const rows = L.MISSIONS.map((m) => {
      const v = L.missionProg(m, st), done = v >= m.n, got = st.mc.includes(m.id);
      return `<div class="of-row"><div><b>${m.txt}</b><div class="of-bar sm"><i style="width:${Math.floor((v / m.n) * 100)}%"></i></div><small>${v} / ${m.n} · REWARD ${m.coins} COINS</small></div>${got ? `<i class="of-own">DONE</i>` : `<button class="of-buy" data-of="claim" data-m="${m.id}"${done ? "" : " disabled"}>CLAIM</button>`}</div>`;
    }).join("");
    return `<h3>QUESTS</h3><div class="of-list">${rows}</div><button class="of-x" data-of="close">CLOSE</button>`;
  }
  function renderModal() { const el = $("ofModal"); if (!el) return; if (!modal) { el.classList.add("hidden"); return; } el.classList.remove("hidden"); el.innerHTML = `<div class="of-panel">${modal === "shop" ? shopHtml() : questHtml()}</div>`; }
  function build() {
    const root = $("ofarm");
    root.innerHTML = `<header class="jm-head"><button class="jm-back" data-of="exit">‹ Oasis</button><b>PI <span>OASIS</span> · FARM</b><span class="jm-back" style="visibility:hidden">‹</span></header>
      <div class="of-stage"><div class="of-box" id="ofBox"><img class="of-bg" id="ofBg" src="ofarm-oasis.webp" alt="" draggable="false"><canvas id="ofCv"></canvas>
        <div class="of-hud"><div class="of-pill"><i class="of-coin"></i><b id="ofCoins">0</b></div><div class="of-lv"><span>LEVEL <b id="ofLv">1</b></span><div class="of-bar"><i id="ofXp"></i></div><small id="ofXpT"></small></div><button class="of-btn" id="ofDn" data-of="dn">NIGHT</button></div>
        <button class="of-rank hidden" id="ofRank" data-of="rank" type="button"></button>
        <div class="of-title">PI OASIS<small>FARM. BUILD. PLAY.</small></div>
        <div class="of-side"><button class="of-btn gold hidden" id="ofAll" data-of="all">COLLECT ALL</button><button class="of-btn" data-of="quests">QUESTS</button><button class="of-btn gold" data-of="shop">PI SHOP</button></div>
        <div class="of-msg" id="ofMsg">GROW YOUR OASIS</div>
        <div class="of-grown" id="ofGrown"><b>GROWN!</b><span id="ofGrownT"></span></div>
        <div class="of-modal hidden" id="ofModal"></div></div></div>`;
    drawRank();
    cv = $("ofCv"); ctx = cv.getContext("2d"); bg = $("ofBg"); fit(); lastFilter = ""; refresh();
  }
  function fit() {
    const box = $("ofBox"); if (!box) return;
    const availH = window.innerHeight - 64, availW = window.innerWidth, sc = Math.min(availW / W, availH / H);
    box.style.width = Math.floor(W * sc) + "px"; box.style.height = Math.floor(H * sc) + "px"; box.style.fontSize = (sc * 14).toFixed(2) + "px";
    dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.round(W * sc * dpr); cv.height = Math.round(H * sc * dpr);
    dpr = (W * sc * dpr) / W; // canvas pixels per picture unit
  }
  function applyFilter() {
    const k = nightK, f = k < .005 ? "none" : `brightness(${(1 - .58 * k).toFixed(3)}) saturate(${(1 - .28 * k).toFixed(3)}) contrast(${(1 + .08 * k).toFixed(3)}) hue-rotate(${Math.round(-12 * k)}deg)`;
    if (f !== lastFilter && bg) { bg.style.filter = f; lastFilter = f; }
  }

  // ---------- loop ----------
  let chk = 0;
  function loop(ts) {
    if ($("ofarm").classList.contains("hidden")) { raf = 0; return; }
    const dt = Math.min(.1, (ts - last) / 1000 || 0); last = ts; tClock += dt;
    nightK = lerp(nightK, nightTarget, 1 - Math.exp(-dt * 1.3)); if (Math.abs(nightK - nightTarget) < .003) nightK = nightTarget;
    applyFilter(); camelStep(dt);
    if (tClock - chk > .6) { chk = tClock; const ab = $("ofAll"); if (ab) { const n = ripeList().length; ab.classList.toggle("hidden", n < 2); if (n >= 2) ab.textContent = "COLLECT ALL (" + n + ")"; } loadRank(); }
    if (banner > 0) { banner -= dt; const el = $("ofGrown"); if (el) { el.style.opacity = String(clamp(Math.min(banner, 3 - banner) * 3, 0, 1)); el.style.transform = `translate(-50%,-50%) scale(${(1 + .08 * Math.sin(tClock * 6)).toFixed(3)})`; if (!el.dataset.on) { el.dataset.on = 1; $("ofGrownT").textContent = bannerTxt[1]; el.firstChild.textContent = bannerTxt[0]; } if (banner <= 0) { el.style.opacity = "0"; delete el.dataset.on; } } }
    if (msgT > 0) { msgT -= dt; if (msgT <= 0) { const m = $("ofMsg"); if (m) m.classList.remove("on"); } }
    draw(dt);
    raf = requestAnimationFrame(loop);
  }
  function toggleNight() { nightTarget = nightTarget ? 0 : 1; restartAuto(); refresh(); say(nightTarget ? "NIGHT FALLS" : "A NEW DAY"); }
  function restartAuto() { clearInterval(autoT); autoT = setInterval(() => { nightTarget = nightTarget ? 0 : 1; refresh(); }, AUTO_MS); }

  // ---------- shop and account ----------
  async function buy(id) {
    const pk = L.packById(id); if (!pk) return;
    if (L.packCheck(buys, pk)) return say("YOU ALREADY OWN THE MAX");
    if (loggedIn() && Pi && Pi.buyOfarm) {
      try {
        await Pi.buyOfarm(id);
        const r = await Pi.ofarm(); buys = L.normBuys(r.buys);
        say("PURCHASED " + pk.name.toUpperCase());
        if (window.OasisGame && window.OasisGame.burst) window.OasisGame.burst();
      } catch (e) { if (e && e.message) G.toast(e.message); }
    } else {
      buys = L.packApply(buys, pk); try { localStorage.setItem(DKEY, JSON.stringify(buys)); } catch (e) {}
      say("DEMO: " + pk.name.toUpperCase() + " (NOT CHARGED)");
    }
    refresh();
  }
  async function sync() {
    if (!loggedIn() || !Pi || !Pi.ofarm) return;
    try {
      const r = await Pi.ofarm(); buys = L.normBuys(r.buys);
      if (r.st && r.st.at > st.at) { st = L.norm(r.st); try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }
      else if (st.at) save(true);
    } catch (e) {}
    refresh();
  }
  function claim(id) {
    const m = L.MISSIONS.find((x) => x.id === id); if (!m || st.mc.includes(id) || L.missionProg(m, st) < m.n) return;
    st.mc.push(id); st.coins = Math.min(L.COINS_MAX, st.coins + m.coins); say("QUEST DONE +" + m.coins + " COINS"); save(); refresh();
  }

  // ---------- events ----------
  $("ofarm").addEventListener("click", (e) => {
    const b = e.target.closest("[data-of]"); if (!b) return;
    const a = b.dataset.of;
    if (a === "exit") close();
    else if (a === "dn") toggleNight();
    else if (a === "shop" || a === "quests") { modal = a === "shop" ? "shop" : "quests"; renderModal(); }
    else if (a === "close") { modal = ""; renderModal(); }
    else if (a === "buy") buy(b.dataset.pack);
    else if (a === "claim") claim(b.dataset.m);
    else if (a === "all") collectAll();
    else if (a === "rank") { close(); const tb = document.querySelector('[data-tab="rank"]'); if (tb) tb.click(); }
  });
  $("ofarm").addEventListener("pointerdown", (e) => {
    if (e.target.id !== "ofCv" || modal) return;
    const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H;
    let best = -1, bd = 1e9; const pc = plotCount();
    for (let i = 0; i < pc; i++) { const [cx, cy] = PLOTS[i], dx = Math.abs(x - cx), dy = Math.abs(y - cy); if (dx <= PLOT_W / 2 + 4 && dy <= PLOT_H / 2 + 5 && dx + dy < bd) { bd = dx + dy; best = i; } }
    if (best >= 0) tapPlot(best);
  });
  function close() { save(true); cancelAnimationFrame(raf); raf = 0; clearInterval(autoT); modal = ""; $("ofarm").classList.add("hidden"); }
  document.addEventListener("visibilitychange", () => { if (document.hidden && !$("ofarm").classList.contains("hidden")) save(true); });
  $("ofarmOpen").addEventListener("click", () => {
    try { localStorage.setItem("oasis_seen_ofarm", "1"); } catch (e) {}
    $("ofarm").classList.remove("hidden"); modal = ""; if (!builtOnce) { builtOnce = true; } build(); sync();
    restartAuto(); last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
  });
  window.addEventListener("resize", () => { if (!$("ofarm").classList.contains("hidden")) fit(); });
})();
