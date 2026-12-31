import { t, setLang, lang } from "./i18n.js";
import { signIn, startRun, endRun, net, setSkin } from "./net.js";
import { renderShop } from "./shop.js";
const $ = (id) => document.getElementById(id);
const c = $("c"), x = c.getContext("2d"); let W, H;
const rs = () => { W = c.width = innerWidth * devicePixelRatio; H = c.height = innerHeight * devicePixelRatio; };
addEventListener("resize", rs); rs();
let run = false, paused = false, muted = false, score = 0, level = 1, lives = 3, lane = 0, speed = 6, obs = [], coinsArr = [], frame = 0;
let gotCoins = 0, boostsUsed = 0, boostLeft = 0, raf = 0;
const beep = (f = 600) => { if (muted) return; try { const a = new (window.AudioContext || webkitAudioContext)(), o = a.createOscillator(), g = a.createGain(); o.frequency.value = f; g.gain.value = 0.06; o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + 0.12); a.close && setTimeout(() => a.close(), 300); } catch (e) {} };
const st = () => net.state() || { coins: 0, boosts: 0, skin: "default", skins: [], best: 0 };
function ui() {
  const L = t(), s = st();
  $("title").textContent = L.title; $("play").textContent = L.play; $("shopBtn").textContent = L.shop; $("shopTitle").textContent = L.shop; $("closeShop").textContent = L.close;
  $("pauseTitle").textContent = L.pause; $("resume").textContent = L.resume; $("restart").textContent = L.restart;
  $("again").textContent = L.again; $("overMenu").textContent = L.menu; $("overTitle").textContent = L.gameover;
  $("note").textContent = L.note;
  $("who").textContent = net.pi() ? `${L.hi} ${net.user().username}` : L.guest;
  $("boostBtn").textContent = "⚡" + (s.boosts || 0);
  $("boostBtn").disabled = !run || boostLeft > 0 || (s.boosts || 0) - boostsUsed <= 0;
  $("hud").textContent = `${L.score} ${score | 0}${boostLeft > 0 ? " x2" : ""} | ❤️ ${lives} | ${L.level} ${level} | 🪙 ${(s.coins || 0) + gotCoins}`;
}
$("lang").value = lang;
$("lang").onchange = (e) => { setLang(e.target.value); ui(); };
async function start() {
  $("menu").classList.add("hidden"); $("pause").classList.add("hidden"); $("over").classList.add("hidden");
  let r; try { r = await startRun(); } catch (e) { r = { lives: 3 }; }
  score = 0; level = 1; lives = r.lives; speed = 6; obs = []; coinsArr = []; gotCoins = 0; boostsUsed = 0; boostLeft = 0; lane = 0; run = true; paused = false;
  cancelAnimationFrame(raf); loop();
}
async function over() {
  run = false;
  const L = t(); let s = st();
  try { s = await endRun(score, gotCoins, boostsUsed); } catch (e) {}
  $("overText").textContent = `${L.score}: ${score | 0}\n${L.earned}: ${gotCoins}\n${L.best}: ${s.best || 0}`;
  $("overText").style.whiteSpace = "pre-line";
  $("over").classList.remove("hidden"); ui();
}
$("play").onclick = start; $("restart").onclick = start; $("again").onclick = start;
$("resume").onclick = () => { paused = false; $("pause").classList.add("hidden"); loop(); };
$("pauseBtn").onclick = () => { if (run && !paused) { paused = true; $("pause").classList.remove("hidden"); } };
$("overMenu").onclick = () => { $("over").classList.add("hidden"); $("menu").classList.remove("hidden"); };
const shopRefresh = () => { ui(); };
$("shopBtn").onclick = () => { renderShop($("items"), $("shopMsg"), shopRefresh); $("shop").classList.remove("hidden"); };
$("closeShop").onclick = () => { $("shop").classList.add("hidden"); ui(); };
$("mute").onclick = () => { muted = !muted; $("mute").textContent = muted ? "🔇" : "🔊"; };
$("boostBtn").onclick = () => { if (run && boostLeft <= 0 && (st().boosts || 0) - boostsUsed > 0) { boostsUsed++; boostLeft = 600; beep(1200); } };
const move = (d) => (lane = Math.max(-1, Math.min(1, lane + d)));
$("left").onpointerdown = () => move(-1); $("right").onpointerdown = () => move(1);
addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") move(-1); if (e.key === "ArrowRight") move(1); if (e.key === " ") $("pauseBtn").click(); if (e.key === "b") $("boostBtn").click(); });
let tx = 0; c.onpointerdown = (e) => (tx = e.clientX); c.onpointerup = (e) => { if (Math.abs(e.clientX - tx) > 10) move(e.clientX > tx ? 1 : -1); };
const dust = [];
function dune(col, base, amp, ph, k) { x.fillStyle = col; x.beginPath(); x.moveTo(0, H * 0.56); for (let px = 0; px <= W; px += W / 24) x.lineTo(px, H * base - Math.sin(px / W * k + ph) * H * amp); x.lineTo(W, H * 0.56); x.closePath(); x.fill(); }
function cactus(cx, cy, sz) { x.fillStyle = "#2f7d3a"; x.lineCap = "round"; const w = sz * .22; x.beginPath(); x.roundRect(cx - w / 2, cy - sz, w, sz, w / 2); x.fill(); x.lineWidth = w * .8; x.strokeStyle = "#2f7d3a"; x.beginPath(); x.moveTo(cx - w / 2, cy - sz * .45); x.lineTo(cx - sz * .3, cy - sz * .45); x.lineTo(cx - sz * .3, cy - sz * .75); x.moveTo(cx + w / 2, cy - sz * .6); x.lineTo(cx + sz * .3, cy - sz * .6); x.lineTo(cx + sz * .3, cy - sz * .9); x.stroke(); x.fillStyle = "rgba(255,255,255,.25)"; x.fillRect(cx - w * .25, cy - sz * .95, w * .18, sz * .9); }
function rock(cx, cy, sz) { const g = x.createLinearGradient(0, cy - sz, 0, cy); g.addColorStop(0, "#a89a8a"); g.addColorStop(1, "#5e5348"); x.fillStyle = g; x.beginPath(); x.moveTo(cx - sz * .6, cy); x.lineTo(cx - sz * .4, cy - sz * .6); x.lineTo(cx - sz * .05, cy - sz * .85); x.lineTo(cx + sz * .45, cy - sz * .5); x.lineTo(cx + sz * .65, cy); x.closePath(); x.fill(); x.fillStyle = "rgba(255,255,255,.18)"; x.beginPath(); x.moveTo(cx - sz * .4, cy - sz * .6); x.lineTo(cx - sz * .05, cy - sz * .85); x.lineTo(cx, cy - sz * .4); x.closePath(); x.fill(); }
function camelObs(cx, cy, sz, t) { x.fillStyle = "rgba(0,0,0,.25)"; x.beginPath(); x.ellipse(cx, cy, sz * .5, sz * .1, 0, 0, 7); x.fill(); x.fillStyle = "#c98a4b"; const sw = Math.sin(t * .2) * sz * .04; x.fillRect(cx - sz * .3 + sw, cy - sz * .45, sz * .12, sz * .45); x.fillRect(cx + sz * .18 - sw, cy - sz * .45, sz * .12, sz * .45); x.beginPath(); x.ellipse(cx, cy - sz * .6, sz * .42, sz * .3, 0, 0, 7); x.fill(); x.beginPath(); x.ellipse(cx, cy - sz * .95, sz * .2, sz * .24, 0, 0, 7); x.fill(); x.fillStyle = "#a96d33"; x.beginPath(); x.arc(cx, cy - sz * 1.2, sz * .14, 0, 7); x.fill(); }
function coin(cx, cy, r, t) { const sx = Math.abs(Math.cos(t * .08)); x.fillStyle = "rgba(255,215,0,.25)"; x.beginPath(); x.arc(cx, cy, r * 1.5, 0, 7); x.fill(); x.fillStyle = "#e0a800"; x.beginPath(); x.ellipse(cx, cy, Math.max(r * .12, r * sx), r, 0, 0, 7); x.fill(); x.fillStyle = "#ffd700"; x.beginPath(); x.ellipse(cx, cy, Math.max(r * .1, r * sx * .8), r * .8, 0, 0, 7); x.fill(); }
function draw() {
  const sky = x.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, "#2b1055"); sky.addColorStop(0.55, "#ff7e47"); sky.addColorStop(0.56, "#e8a856"); sky.addColorStop(1, "#c97b2d"); x.fillStyle = sky; x.fillRect(0, 0, W, H);
  x.fillStyle = "rgba(255,255,255,.8)"; for (let i = 0; i < 18; i++) { const sx = (i * 977 % 100) / 100 * W, sy = (i * 389 % 100) / 100 * H * 0.3, tw = .4 + .6 * Math.abs(Math.sin(frame * .03 + i)); x.globalAlpha = tw; x.fillRect(sx, sy, 2, 2); } x.globalAlpha = 1;
  const sg = x.createRadialGradient(W / 2, H * 0.42, W * .05, W / 2, H * 0.42, W * .32); sg.addColorStop(0, "rgba(255,226,154,.55)"); sg.addColorStop(1, "rgba(255,226,154,0)"); x.fillStyle = sg; x.fillRect(0, H * .1, W, H * .5);
  x.fillStyle = "#ffe29a"; x.beginPath(); x.arc(W / 2, H * 0.42, W * 0.11, 0, 7); x.fill();
  const drift = frame * 0.15; dune("#a5532f", 0.555, 0.03, drift * .01, 9); dune("#8c4426", 0.56, 0.02, drift * .02 + 2, 13);
  for (let i = 0; i < 24; i++) { const z = ((i / 24) + (frame * 0.008 * speed / 6)) % 1, y = H * 0.56 + z * z * H * 0.44, w = W * (0.08 + z * 0.75); x.fillStyle = i % 2 ? "#5d4037" : "#6d4c41"; x.fillRect(W / 2 - w / 2, y, w, Math.max(2, H * 0.012 * z + 1)); x.fillStyle = "#fff"; if (i % 2) x.fillRect(W / 2 - 3, y, 6, Math.max(3, H * 0.02 * z)); }
  // roadside posts rushing past
  for (let i = 0; i < 8; i++) { const z = ((i / 8) + (frame * 0.008 * speed / 6)) % 1, y = H * 0.56 + z * z * H * 0.44, rw = W * (0.08 + z * 0.75) / 2, ps = W * .04 * z + 2; for (const side of [-1, 1]) { x.fillStyle = "#3b2a1c"; x.fillRect(W / 2 + side * (rw + ps * 2) - ps * .2, y - ps * 2.2, ps * .4, ps * 2.2); x.fillStyle = i % 2 ? "#ffd34d" : "#fff"; x.fillRect(W / 2 + side * (rw + ps * 2) - ps * .5, y - ps * 2.4, ps, ps * .6); } }
  const s = st(), gold = s.skin === "skin_gold" || s.premium;
  const carX = W / 2 + lane * W * 0.24, carY = H * 0.82, sz = W * 0.16, spin = frame * .6;
  // obstacles and coins first (further away), then the car on top
  obs.forEach((o) => { const y = H * 0.56 + o.z * o.z * H * 0.36, ox = W / 2 + o.lane * W * 0.24 * o.z, os = W * 0.13 * o.z; if (o.e === "🌵") cactus(ox, y, os * 1.1); else if (o.e === "🪨") rock(ox, y, os); else camelObs(ox, y, os, frame); });
  coinsArr.forEach((o) => { const y = H * 0.56 + o.z * o.z * H * 0.36, ox = W / 2 + o.lane * W * 0.24 * o.z; coin(ox, y - W * .03 * o.z, W * 0.04 * o.z + 3, frame + o.lane * 5); });
  // dust behind the wheels
  if (run && !paused && frame % 2 === 0) for (const o of [-.42, .42]) dust.push({ x: carX + o * sz, y: carY + sz * .78, vx: (Math.random() - .5) * 2, vy: 1 + Math.random() * 2, l: 1 });
  for (let i = dust.length - 1; i >= 0; i--) { const d = dust[i]; d.x += d.vx; d.y += d.vy; d.l -= .04; if (d.l <= 0) { dust.splice(i, 1); continue; } x.fillStyle = `rgba(232,200,150,${d.l * .45})`; x.beginPath(); x.arc(d.x, d.y, sz * .08 * (2 - d.l), 0, 7); x.fill(); }
  x.fillStyle = "rgba(0,0,0,.3)"; x.beginPath(); x.ellipse(carX, carY + sz * .78, sz * .62, sz * .1, 0, 0, 7); x.fill();
  const body = x.createLinearGradient(0, carY, 0, carY + sz * .62); body.addColorStop(0, gold ? "#fff1a8" : "#ff6a5e"); body.addColorStop(1, gold ? "#d99a00" : "#b71c1c"); const bob = Math.sin(frame * .5) * 1.2;
  x.fillStyle = body; x.beginPath(); x.roundRect(carX - sz / 2, carY + bob, sz, sz * 0.62, 18); x.fill();
  x.fillStyle = "#1a1a22"; x.beginPath(); x.roundRect(carX - sz * 0.34, carY - sz * 0.22 + bob, sz * 0.68, sz * 0.32, 8); x.fill(); x.fillStyle = "rgba(140,200,255,.4)"; x.beginPath(); x.roundRect(carX - sz * 0.3, carY - sz * 0.18 + bob, sz * 0.6, sz * 0.12, 5); x.fill();
  x.fillStyle = "#ff2b2b"; x.shadowColor = "#ff2b2b"; x.shadowBlur = 10; x.fillRect(carX - sz * .45, carY + sz * .3 + bob, sz * .16, sz * .07); x.fillRect(carX + sz * .29, carY + sz * .3 + bob, sz * .16, sz * .07); x.shadowBlur = 0;
  [-0.42, 0.42].forEach((o) => { const wx = carX + o * sz, wy = carY + sz * 0.62, wr = sz * .16; x.fillStyle = "#111"; x.beginPath(); x.arc(wx, wy, wr, 0, 7); x.fill(); x.strokeStyle = "#777"; x.lineWidth = 2; x.beginPath(); x.moveTo(wx + Math.cos(spin) * wr * .7, wy + Math.sin(spin) * wr * .7); x.lineTo(wx - Math.cos(spin) * wr * .7, wy - Math.sin(spin) * wr * .7); x.stroke(); });
  if (boostLeft > 0) { const fl = sz * (.5 + Math.random() * .3); const fg = x.createLinearGradient(0, carY + sz * .55, 0, carY + sz * .55 + fl); fg.addColorStop(0, "#fff7a8"); fg.addColorStop(.5, "#ff9a2b"); fg.addColorStop(1, "rgba(255,60,0,0)"); x.fillStyle = fg; for (const o of [-.22, .22]) { x.beginPath(); x.moveTo(carX + o * sz - sz * .08, carY + sz * .55); x.lineTo(carX + o * sz + sz * .08, carY + sz * .55); x.lineTo(carX + o * sz, carY + sz * .55 + fl); x.fill(); } x.strokeStyle = "rgba(255,255,255,.7)"; x.lineWidth = 4; x.beginPath(); x.arc(carX, carY + sz * 0.3, sz * 0.8 + Math.sin(frame * .4) * 3, 0, 7); x.stroke(); }
}
function loop() {
  if (!run || paused) return;
  frame++; score += speed * 0.06 * (boostLeft > 0 ? 2 : 1); if (boostLeft > 0) boostLeft--;
  level = 1 + ((score / 500) | 0); speed = 6 + level * 0.7;
  if (frame % 55 === 0) obs.push({ lane: [-1, 0, 1][(Math.random() * 3) | 0], z: 0, e: ["🌵", "🪨", "🐪"][(Math.random() * 3) | 0] });
  if (frame % 80 === 0) coinsArr.push({ lane: [-1, 0, 1][(Math.random() * 3) | 0], z: 0 });
  [...obs, ...coinsArr].forEach((o) => (o.z += 0.008 * speed / 6));
  obs = obs.filter((o) => { if (o.z > 0.92 && o.lane === lane) { lives--; beep(160); if (lives <= 0) over(); return false; } return o.z < 1.05; });
  coinsArr = coinsArr.filter((o) => { if (o.z > 0.92 && o.lane === lane) { gotCoins += 10; beep(900); return false; } return o.z < 1.05; });
  draw(); ui(); if (run) raf = requestAnimationFrame(loop);
}
$("play").disabled = true; ui(); draw();
signIn().then(() => { $("play").disabled = false; ui(); draw(); });
