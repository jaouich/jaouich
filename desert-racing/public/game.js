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
function draw() {
  const sky = x.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, "#2b1055"); sky.addColorStop(0.55, "#ff7e47"); sky.addColorStop(0.56, "#e8a856"); sky.addColorStop(1, "#c97b2d"); x.fillStyle = sky; x.fillRect(0, 0, W, H);
  x.fillStyle = "#ffe29a"; x.beginPath(); x.arc(W / 2, H * 0.42, W * 0.11, 0, 7); x.fill();
  for (let i = 0; i < 24; i++) { const z = ((i / 24) + (frame * 0.008 * speed / 6)) % 1, y = H * 0.56 + z * z * H * 0.44, w = W * (0.08 + z * 0.75); x.fillStyle = i % 2 ? "#5d4037" : "#6d4c41"; x.fillRect(W / 2 - w / 2, y, w, Math.max(2, H * 0.012 * z + 1)); x.fillStyle = "#fff"; if (i % 2) x.fillRect(W / 2 - 3, y, 6, Math.max(3, H * 0.02 * z)); }
  const s = st(), gold = s.skin === "skin_gold" || s.premium;
  const carX = W / 2 + lane * W * 0.24, carY = H * 0.82, sz = W * 0.16;
  x.fillStyle = gold ? "#ffd700" : "#e53935"; x.beginPath(); x.roundRect(carX - sz / 2, carY, sz, sz * 0.62, 18); x.fill();
  x.fillStyle = "#222"; x.fillRect(carX - sz * 0.32, carY - sz * 0.22, sz * 0.64, sz * 0.3);
  x.fillStyle = "#111"; [-0.42, 0.42].forEach((o) => { x.beginPath(); x.arc(carX + o * sz, carY + sz * 0.62, sz * 0.16, 0, 7); x.fill(); });
  if (boostLeft > 0) { x.strokeStyle = "#fff"; x.lineWidth = 4; x.beginPath(); x.arc(carX, carY + sz * 0.3, sz * 0.8, 0, 7); x.stroke(); }
  obs.forEach((o) => { const y = H * 0.56 + o.z * o.z * H * 0.36, ox = W / 2 + o.lane * W * 0.24 * o.z, os = W * 0.13 * o.z; x.font = os + "px serif"; x.textAlign = "center"; x.fillText(o.e, ox, y); });
  coinsArr.forEach((o) => { const y = H * 0.56 + o.z * o.z * H * 0.36, ox = W / 2 + o.lane * W * 0.24 * o.z; x.font = W * 0.09 * o.z + 8 + "px serif"; x.textAlign = "center"; x.fillText("🪙", ox, y); });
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
