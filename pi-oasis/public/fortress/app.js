import { T } from "./i18n.js?v=08080eb5";
import * as L from "./logic.js?v=08080eb5";
import { B } from "./battle.js?v=08080eb5";
const $ = (id) => document.getElementById(id);
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const esc = (x) => String(x).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let lang = store.get("jf.lang") || (/^ar/.test(navigator.language) ? "ar" : /^fr/.test(navigator.language) ? "fr" : "en");
let token = store.get("jf.token"), user = null, st = null, demo = false, ds = null, off = 0, view = "castle";
const t = (k, v = {}) => String((T[lang][k] ?? T.en[k] ?? k)).replace(/\{(\w+)\}/g, (_, n) => v[n] ?? "");
const fmt = (n, d = 0) => Number(n).toLocaleString(lang === "ar" ? "ar-EG" : lang, { maximumFractionDigits: d });
const pi4 = (n) => fmt(n, 4) + " π";
const nowS = () => Date.now() + off;
const dur = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60); return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : m ? `${m}m ${s % 60}s` : `${s}s`; };

function toast(msg) { const el = $("toast"); el.textContent = msg; el.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => (el.hidden = true), 3200); }
const errText = (e) => { const c = e?.error || "server"; return (T[lang].err[c] || T.en.err[c] || c).replace(/\{(\w+)\}/g, (_, n) => e?.vars?.[n] ?? ""); };

// ---------- the same calls offline for the demo (local copy of the rules, nothing is saved) ----------
function demoApi(path, body) {
  const n = Date.now(), ok = (r) => { if (r && r.ok === false) throw { error: r.error }; return r; };
  if (path === "/api/collect") { L.settle(ds, n); return { got: L.collect(ds, n), state: L.view(ds, n) }; }
  if (path === "/api/daily") return { ...ok(L.daily(ds, n)), state: L.view(ds, n) };
  if (path === "/api/build") { ok(L.upgrade(ds, String(body.b), n)); return { ok: true, state: L.view(ds, n) }; }
  if (path === "/api/battle/start") { const r = ok(L.startBattle(ds, body.ch | 0, body.endless === true, n)); return { ...r, state: L.view(ds, n) }; }
  if (path === "/api/battle/finish") { const bt = ds.bt; if (!bt) throw { error: "noBattle" }; const g = B.simulate(bt.ch, body.log, bt.endless, bt.mods); if (g.error) { ds.bt = null; throw { error: "badLog" }; } return { ...L.endBattle(ds, g, n), state: L.view(ds, n) }; }
  if (path === "/api/leaderboard") return { week: L.weekId(n), endsAt: L.weekEnd(L.weekId(n)), paidIn: 0, treasury: 0, top: [] };
  if (path === "/api/week/mine") return { score: 0, rank: null, waiting: 0, requested: 0, sent: 0, history: [] };
  if (path === "/api/transparency") return { paidIn: 0, won: 0, sent: 0, requested: 0, waiting: 0, recent: [] };
  throw { error: "server" };
}
// Inside Pi Oasis (the page is served at /fortress/): sign in through Pi Oasis, call the castle through Pi Oasis, pay with the Pi Oasis app.
const EMBED = location.pathname.startsWith("/fortress/");
const url = (path) => (EMBED && path !== "/api/auth" && path !== "/api/payments/incomplete" ? "/api/fortress" + path.slice(4) : path);
async function api(path, body) {
  if (demo) return demoApi(path, body || {});
  const r = await fetch(url(path), { method: body === undefined ? "GET" : "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const d = await r.json().catch(() => ({ error: "server" }));
  if (!r.ok) { if (d.error === "session") { token = null; store.set("jf.token", ""); showGate(); } throw d; }
  return d;
}
const act = async (fn) => { try { return await fn(); } catch (e) { toast(errText(e)); } };
const server = (path, body = {}) => act(async () => { const r = await api(path, body); if (r.state) setState(r.state); return r; });

// ---------- text, theme, language ----------
function applyLang() {
  document.documentElement.lang = lang; document.documentElement.dir = T[lang].dir; $("langSel").value = lang;
  document.querySelectorAll("[data-t]").forEach((el) => (el.textContent = t(el.dataset.t)));
  $("appName").textContent = t("name"); document.title = t("name");
  const o = $("themeSel").options; o[0].text = t("auto"); o[1].text = t("light"); o[2].text = t("dark");
  renderAll();
}
function applyTheme(v) { if (v === "auto") document.documentElement.removeAttribute("data-theme"); else document.documentElement.dataset.theme = v; $("themeSel").value = v; store.set("jf.theme", v); }

// ---------- castle ----------
const ICON = { keep: "🏰", mine: "⛏️", quarry: "🪨", forge: "🔨", barracks: "🪖", market: "🏪", wall: "🧱" };
function setState(s) { st = s; off = s.now - Date.now(); renderCastle(); if (view === "battle") renderBattleList(); }
function renderCastle() {
  if (!st) return; const now = nowS();
  // finished upgrades show up on their own (the server settles them the next time we ask)
  for (const q of st.q.filter((x) => x.at <= now)) { st.b[q.b]++; } st.q = st.q.filter((x) => x.at > now);
  $("gold").textContent = fmt(st.gold); $("stone").textContent = fmt(st.stone);
  $("pow").textContent = `${t("power", { n: fmt(st.power) })} · ${t("builders", { a: st.q.length, b: st.builders })}`;
  const ms = Math.min(Math.max(0, now - (st.collectAt ?? now)), 1);
  $("rate").textContent = t("perHour", { g: fmt(st.goldPerHour), s: fmt(st.stonePerHour) });
  $("bCollect").textContent = t("collect", { g: fmt(st.pending.gold), s: fmt(st.pending.stone) }); $("bCollect").disabled = st.pending.gold + st.pending.stone <= 0;
  $("capNote").textContent = t("capNote", { h: st.capH });
  $("bDaily").textContent = st.dailyReady ? `🎁 ${t("daily")}` : `${t("dailyDone")} · ${t("streak", { n: st.streak })}`; $("bDaily").disabled = !st.dailyReady;
  $("bld").innerHTML = L.BUILD_IDS.map((b) => {
    const lv = st.b[b], q = st.q.find((x) => x.b === b), c = st.costs[b];
    let tail;
    if (q) tail = `<div class="meter sm"><div style="width:${Math.min(100, 100 - ((q.at - now) / ((c ? c.secs : 60) * 1000)) * 100)}%"></div><span>${esc(t("ready", { t: dur(q.at - now) }))}</span></div>`;
    else if (!c) tail = `<p class="muted">${esc(t("maxed"))}</p>`;
    else {
      const needKeep = b !== "keep" && lv >= st.b.keep + 1, poor = st.gold < c.gold || st.stone < c.stone || st.q.length >= st.builders;
      tail = `<p class="muted">${esc(t("cost", { g: fmt(c.gold), s: fmt(c.stone), t: dur(c.secs * 1000) }))}</p><button class="btn small" data-b="${b}" ${needKeep || poor ? "disabled" : ""}>${esc(needKeep ? t("needKeep") : t("upTo", { n: lv + 1 }))}</button>`;
    }
    return `<div class="bcard"><div class="bic">${ICON[b]}</div><div class="bmid"><b>${esc(t("b." + b))} <span class="tag">${esc(t("level", { n: lv }))}</span></b><p class="muted">${esc(t("d." + b))}</p>${tail}</div></div>`;
  }).join("");
}
setInterval(() => { if (view === "castle" && st) renderCastle(); }, 1000);
$("bld").onclick = (e) => { const b = e.target.closest("[data-b]"); if (b) server("/api/build", { b: b.dataset.b }).then((r) => r && toast(t("built"))); };
$("bCollect").onclick = () => server("/api/collect");
$("bDaily").onclick = async () => { const r = await server("/api/daily"); if (r?.gold) toast(`+${fmt(r.gold)} ${t("gold")}`); };

// ---------- chapters ----------
const stars = (n) => "★".repeat(n) + "☆".repeat(3 - n);
function aidHtml(i, only) {
  return `<p class="muted"><b>${esc(t("aidTitle"))}</b> ${esc(t("aidNote"))}</p><div class="row"><button class="btn small" data-buy="aid:gold:${i}">${esc(t("aidGold", { n: L.AID.gold, p: L.SHOP.aidGold }))}</button><button class="btn small" data-buy="aid:hp:${i}">${esc(t("aidHp", { n: L.AID.hp, p: L.SHOP.aidHp }))}</button></div><button class="btn alt" data-buy="skip:${i}">${esc(t("skip", { p: L.SHOP.skip }))}</button>`;
}
function renderBattleList() {
  if (!st) return;
  const stuck = [...Array(L.CHAPTERS).keys()].find((i) => st.unlocked[i] && (st.fails[i] | 0) >= L.BASE.FAIL_FOR_AID && (st.ch[i] | 0) < 1);
  $("aidBox").hidden = stuck == null; if (stuck != null) $("aidBox").innerHTML = `<h3>${esc(t("chapter", { n: stuck + 1 }))}</h3>` + (st.aid && st.aid.ch === stuck ? `<p class="ok">${esc(t("aidReady", { n: stuck + 1 }))}</p>` : "") + aidHtml(stuck);
  const open = st.b.keep >= 3;
  $("siege").innerHTML = `<div class="between"><div><b>🌪️ ${esc(t("siege"))}</b><p class="muted">${esc(t("siegeNote"))}</p><p class="muted">${esc(t("best", { n: fmt(st.best) }))}</p></div><button class="btn small" data-play="e" ${open ? "" : "disabled"}>${esc(open ? t("play") : t("locked", { k: 3 }))}</button></div>`;
  $("chs").innerHTML = [...Array(L.CHAPTERS).keys()].map((i) => {
    const s = st.ch[i] | 0, un = st.unlocked[i], prevOk = i === 0 || (st.ch[i - 1] | 0) >= 1;
    const why = un ? "" : !prevOk ? t("lockedPrev", { n: i }) : t("locked", { k: i });
    return `<div class="chap ${un ? "" : "lock"}"><div><b>${esc(t("chapter", { n: i + 1 }))}</b> <span class="stars">${stars(s)}</span>${st.skipped[i] ? `<p class="muted">${esc(t("skipped"))}</p>` : ""}${why ? `<p class="muted">🔒 ${esc(why)}</p>` : ""}</div><button class="btn small" data-play="${i}" ${un ? "" : "disabled"}>${esc(s ? t("replay") : t("play"))}</button></div>`;
  }).join("");
}
$("v-battle").onclick = (e) => { const b = e.target.closest("[data-play]"); if (!b) return; startBattle(b.dataset.play === "e" ? 0 : Number(b.dataset.play), b.dataset.play === "e"); };

// ---------- the battle: the phone plays it, the server replays the action log and decides ----------
const KIND_ICON = { cannon: "💣", archer: "🏹", mortar: "🎯", tesla: "⚡", poison: "☠️", frost: "❄️" };
const COLOR = { cannon: "#8b5a2b", archer: "#3a9d5d", mortar: "#7d4cc9", tesla: "#e0b800", poison: "#7bbf2a", frost: "#4fb7ff" };
const ENEMY_COLOR = { soldier: "#c0392b", runner: "#e67e22", shield: "#34495e", rider: "#8e44ad", boss: "#111" };
const CELL = 40;
let bg = null, blog = [], pick = "archer", sel = null, speed = 1, timer = null, bmeta = null, busy = false;
async function startBattle(ch, endless) {
  const r = await server("/api/battle/start", { ch, endless }); if (!r) return;
  bmeta = { ch: r.ch, endless: r.endless, req: ch }; bg = B.newGame(r.ch, r.endless, r.mods); blog = []; sel = null; speed = 1; busy = false;
  $("bt").hidden = false; $("res").hidden = true; document.body.classList.add("inbt");
  $("pal").innerHTML = B.KINDS.map((k) => `<button data-k="${k}" class="${k === pick ? "on" : ""}"><i>${KIND_ICON[k]}</i><small>${esc(t("t." + k))}</small><b>${B.TOWER[k].cost}</b></button>`).join("");
  clearInterval(timer); timer = setInterval(tick, 100); draw(); hud();
}
const running = () => bg && !bg.over && (!bg.cleared || bg.queue.length || bg.enemies.length);
setInterval(() => { if (bg && !bg.over && !busy) draw(); }, 50);
function tick() { if (!bg) return; for (let i = 0; i < speed && running(); i++) B.step(bg); draw(); hud(); if (bg.over && !busy) finish(); }
function doAct(a) { const bad = B.act(bg, a); if (bad) { toast(errText({ error: bad === "gold" ? "needRes" : bad === "cell" ? "locked" : "badItem" })); return false; } blog.push([bg.tick, a]); return true; }
function hud() {
  const maxW = bg.endless ? B.ENDLESS_WAVES : B.WAVES;
  $("btHp").textContent = "❤️ " + t("hp", { n: bg.hp }); $("btGold").textContent = "🪙 " + t("goldN", { n: bg.gold }); $("btWave").textContent = `🌊 ${bg.wave}/${maxW}`;
  const can = !bg.over && bg.cleared && !bg.queue.length && !bg.enemies.length && bg.wave < maxW;
  $("bWave").textContent = can ? t("wave", { n: bg.wave + 1 }) : t("waveNow", { n: bg.wave }); $("bWave").disabled = !can;
  $("bSpeed").textContent = t("speed", { n: speed });
  $("btHint").textContent = t("pickTower"); $("bEnd").textContent = t("end");
  const tw = sel && bg.towers.find((x) => x.x === sel.x && x.y === sel.y);
  $("bUp").hidden = $("bSell").hidden = !tw;
  if (tw) { const c = tw.lvl >= 3 ? null : B.TOWER[tw.kind].up[tw.lvl - 1]; $("bUp").textContent = c == null ? t("maxed") : t("up", { c }); $("bUp").disabled = c == null || bg.gold < c; $("bSell").textContent = t("sell", { g: Math.floor(B.invested(tw) * B.SELL) }); }
}
function xy(e) { const M = B.MAPS[bg.map], i = Math.min(M.path.length - 1, Math.floor(e.pos / 100)), p = M.path[i], n = M.path[Math.min(M.path.length - 1, i + 1)], f = (e.pos % 100) / 100; return [(p[0] + (n[0] - p[0]) * f) * CELL + CELL / 2, (p[1] + (n[1] - p[1]) * f) * CELL + CELL / 2]; }

// ---- drawn castle, flag, towers and enemies (visual only; the battle rules are untouched) ----
function drawKeep(c, x, y, T) {
  c.save(); c.translate(x, y + 2); c.fillStyle = "rgba(0,0,0,.25)"; c.beginPath(); c.ellipse(0, 15, 17, 4, 0, 0, 7); c.fill();
  const g = c.createLinearGradient(0, -14, 0, 16); g.addColorStop(0, "#d9d2c3"); g.addColorStop(1, "#9a927f"); c.fillStyle = g;
  c.fillRect(-15, -4, 30, 19); c.fillRect(-17, -12, 8, 27); c.fillRect(9, -12, 8, 27);
  for (const bx of [-17, -13, 9, 13]) c.fillRect(bx, -16, 4, 5);
  c.fillStyle = "#b53a2a"; c.beginPath(); c.moveTo(-18, -12); c.lineTo(-13, -22); c.lineTo(-8, -12); c.fill(); c.beginPath(); c.moveTo(8, -12); c.lineTo(13, -22); c.lineTo(18, -12); c.fill();
  c.fillStyle = "#4a3322"; c.beginPath(); c.moveTo(-5, 15); c.lineTo(-5, 5); c.quadraticCurveTo(0, -2, 5, 5); c.lineTo(5, 15); c.fill();
  c.fillStyle = "#ffd34d"; c.beginPath(); c.arc(0, 8, 1.2, 0, 7); c.fill();
  c.restore(); drawFlag(c, x, y - 16, T, "#e0463a");
}
function drawFlag(c, x, y, T, col) {
  c.save(); c.translate(x, y); c.strokeStyle = "#5a4630"; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 8); c.lineTo(0, -12); c.stroke();
  c.fillStyle = col || "#e0463a"; c.beginPath(); c.moveTo(0, -12);
  for (let i = 1; i <= 6; i++) c.lineTo(i * 2.4, -12 + Math.sin(T * 6 + i * .8) * 1.8 + i * .1);
  for (let i = 6; i >= 1; i--) c.lineTo(i * 2.4, -5 + Math.sin(T * 6 + i * .8) * 1.8 + i * .1);
  c.lineTo(0, -5); c.closePath(); c.fill(); c.restore();
}
function drawTower(c, tw, T, selected) {
  const x = tw.x * CELL + 20, y = tw.y * CELL + 20, col = COLOR[tw.kind], fired = tw.shot === bg.tick, kick = fired ? 2 : 0, ang = tw.aim ? Math.atan2(tw.aim[1] / 100 * CELL - y, tw.aim[0] / 100 * CELL - x) : -Math.PI / 2;
  c.save(); c.translate(x, y); c.fillStyle = "rgba(0,0,0,.28)"; c.beginPath(); c.ellipse(0, 14, 15, 4, 0, 0, 7); c.fill();
  // stone base
  const g = c.createLinearGradient(0, -10, 0, 16); g.addColorStop(0, "#c9c3b4"); g.addColorStop(1, "#7f7868"); c.fillStyle = g; c.beginPath(); c.moveTo(-13, 14); c.lineTo(-10, -4); c.lineTo(10, -4); c.lineTo(13, 14); c.fill();
  c.lineWidth = selected ? 3 : 1.5; c.strokeStyle = selected ? "#fff" : "rgba(255,255,255,.55)"; c.stroke();
  c.fillStyle = col; c.fillRect(-11, -2, 22, 4);
  // turret that turns to its target
  c.save(); c.translate(0, -6); c.rotate(ang + (tw.kind === "tesla" || tw.kind === "frost" || tw.kind === "poison" ? 0 : 0));
  if (tw.kind === "archer") { c.strokeStyle = "#6b4423"; c.lineWidth = 2.4; c.beginPath(); c.arc(-kick, 0, 9, -1.1, 1.1); c.stroke(); c.strokeStyle = "#eee"; c.lineWidth = .8; c.beginPath(); c.moveTo(-kick + 4, -8); c.lineTo(-kick + 4, 8); c.stroke(); }
  else if (tw.kind === "cannon") { c.fillStyle = "#3a3a42"; c.fillRect(-kick, -3.5, 16, 7); c.fillStyle = "#222"; c.beginPath(); c.arc(0, 0, 6, 0, 7); c.fill(); }
  else if (tw.kind === "mortar") { c.fillStyle = "#4b3a66"; c.fillRect(-kick - 2, -5, 12, 10); c.fillStyle = "#222"; c.fillRect(8 - kick, -4, 3, 8); }
  else { c.rotate(-ang); const pulse = 1 + Math.sin(T * 5) * .12; c.fillStyle = col; c.beginPath(); c.arc(0, -2, 7 * pulse, 0, 7); c.fill(); c.fillStyle = "rgba(255,255,255,.55)"; c.beginPath(); c.arc(-2, -4, 2.4, 0, 7); c.fill(); if (tw.kind === "tesla") { c.strokeStyle = "#fff6a8"; c.lineWidth = 1.2; c.beginPath(); const a = T * 9; c.moveTo(0, -2); c.lineTo(Math.cos(a) * 11, -2 + Math.sin(a) * 11); c.stroke(); } }
  c.restore(); c.restore();
}
function drawEnemy(c, e, x, y, r, T) {
  const col = ENEMY_COLOR[e.type], step = Math.sin(T * 10 + e.pos * .05), bob = Math.abs(step) * -2;
  c.save(); c.translate(x, y + bob); c.fillStyle = "rgba(0,0,0,.25)"; c.beginPath(); c.ellipse(0, r + 2 - bob, r * .9, 2.4, 0, 0, 7); c.fill();
  c.fillStyle = "#2b2230"; c.fillRect(-r * .55 + step * 1.5, r * .4, r * .45, r * .6); c.fillRect(r * .1 - step * 1.5, r * .4, r * .45, r * .6);
  c.fillStyle = col; c.beginPath(); c.moveTo(-r * .8, r * .55); c.lineTo(-r * .55, -r * .35); c.lineTo(r * .55, -r * .35); c.lineTo(r * .8, r * .55); c.closePath(); c.fill();
  c.fillStyle = "#f1c9a0"; c.beginPath(); c.arc(0, -r * .7, r * .55, 0, 7); c.fill();
  c.fillStyle = e.type === "shield" ? "#9aa7b4" : e.type === "boss" ? "#c9a227" : col; c.beginPath(); c.arc(0, -r * .85, r * .58, Math.PI, 0); c.fill();
  c.fillStyle = "#111"; c.fillRect(-r * .25, -r * .72, 2, 2); c.fillRect(r * .1, -r * .72, 2, 2);
  if (e.type === "shield") { c.fillStyle = "#6c7a89"; c.strokeStyle = "#fff"; c.lineWidth = 1; c.beginPath(); c.arc(r * .9, 0, r * .55, 0, 7); c.fill(); c.stroke(); }
  if (e.type === "rider") { c.fillStyle = "#8b5a2b"; c.fillRect(-r * 1.1, r * .2, r * 2.2, r * .55); }
  if (e.slowUntil > bg.tick) { c.strokeStyle = "#7fd8ff"; c.lineWidth = 1.5; c.strokeRect(-r, -r * 1.3, r * 2, r * 2.4); }
  c.restore();
}
function draw() {
  const c = $("cv").getContext("2d"), M = B.MAPS[bg.map];
  c.fillStyle = "#4f7a3a"; c.fillRect(0, 0, 360, 520);
  c.fillStyle = "#5d8a45"; for (let x = 0; x < B.W; x++) for (let y = 0; y < B.H; y++) if ((x + y) % 2) c.fillRect(x * CELL, y * CELL, CELL, CELL);
  c.fillStyle = "#d8c28a"; for (const [x, y] of M.path) c.fillRect(x * CELL, y * CELL, CELL, CELL);
  const T = performance.now() / 1000, [cx, cy] = M.path[M.path.length - 1]; c.textAlign = "center"; c.textBaseline = "middle"; drawKeep(c, cx * CELL + 20, cy * CELL + 20, T);
  const [sx, sy] = M.path[0]; drawFlag(c, sx * CELL + 20, sy * CELL + 24, T);
  if (sel) { const tw = bg.towers.find((x) => x.x === sel.x && x.y === sel.y); if (tw) { c.beginPath(); c.arc(tw.x * CELL + 20, tw.y * CELL + 20, (B.TOWER[tw.kind].range[tw.lvl - 1] / 100) * CELL, 0, 7); c.fillStyle = "rgba(255,255,255,.18)"; c.fill(); } }
  for (const tw of bg.towers) {
    drawTower(c, tw, T, !!(sel && sel.x === tw.x && sel.y === tw.y));
    c.fillStyle = "#ffd54a"; for (let i = 0; i < tw.lvl; i++) c.fillRect(tw.x * CELL + 8 + i * 8, tw.y * CELL + 33, 6, 4);
    if (tw.shot === bg.tick && tw.aim) { c.strokeStyle = COLOR[tw.kind]; c.lineWidth = 2; c.beginPath(); c.moveTo(tw.x * CELL + 20, tw.y * CELL + 20); c.lineTo((tw.aim[0] / 100) * CELL, (tw.aim[1] / 100) * CELL); c.stroke(); }
  }
  for (const e of bg.enemies) {
    const [x, y] = xy(e), r = e.type === "boss" ? 13 : 8; drawEnemy(c, e, x, y, r, T);
    c.fillStyle = "#222"; c.fillRect(x - 10, y - r - 6, 20, 3); c.fillStyle = "#3ddc84"; c.fillRect(x - 10, y - r - 6, Math.max(0, (e.hp / e.max) * 20), 3);
  }
}
$("cv").addEventListener("pointerdown", (e) => {
  if (!bg || bg.over) return; const r = $("cv").getBoundingClientRect(), x = Math.floor(((e.clientX - r.left) / r.width) * B.W), y = Math.floor(((e.clientY - r.top) / r.height) * B.H);
  const tw = bg.towers.find((q) => q.x === x && q.y === y);
  if (tw) { sel = { x, y }; } else { sel = null; doAct({ a: "place", x, y, k: pick }); }
  hud(); draw();
});
$("pal").onclick = (e) => { const b = e.target.closest("[data-k]"); if (!b) return; pick = b.dataset.k; sel = null; $("pal").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); hud(); };
$("bWave").onclick = () => { doAct({ a: "wave" }); hud(); };
$("bSpeed").onclick = () => { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; hud(); };
$("bUp").onclick = () => { if (sel) doAct({ a: "up", x: sel.x, y: sel.y }); hud(); draw(); };
$("bSell").onclick = () => { if (sel) doAct({ a: "sell", x: sel.x, y: sel.y }); sel = null; hud(); draw(); };
$("bEnd").onclick = () => { if (bg && !bg.over) { while (!bg.over && bg.tick < 48000 && (bg.queue.length || bg.enemies.length)) B.step(bg); finish(); } };
async function finish() {
  if (busy) return; busy = true; clearInterval(timer);
  const r = await act(() => api("/api/battle/finish", { log: blog }));
  $("bt").hidden = true; document.body.classList.remove("inbt");
  if (!r) { bg = null; return; }
  setState(r.state);
  let h;
  if (bmeta.endless) h = `<h1>${esc(t("score", { n: fmt(r.score) }))}</h1><p>${esc(t("waves", { n: r.waves }))}</p><p class="muted">${r.reward.gold ? esc(t("reward", { g: fmt(r.reward.gold), s: 0 })) : esc(t("noReward"))}</p>`;
  else if (r.won) h = `<h1>🏆 ${esc(t("won"))}</h1><p class="stars big">${stars(r.stars)}</p><p>${r.reward.gold || r.reward.stone ? esc(t("reward", { g: fmt(r.reward.gold), s: fmt(r.reward.stone) })) : esc(t("noReward"))}</p>`;
  else { h = `<h1>💥 ${esc(t("lost"))}</h1>`; if ((r.fails | 0) >= L.BASE.FAIL_FOR_AID) h += `<div class="card">${aidHtml(bmeta.ch)}</div>`; }
  $("resBox").innerHTML = h + `<button class="btn" id="bAgain">${esc(t("retry"))}</button><button class="btn alt" id="bBack">${esc(t("back"))}</button>`;
  $("res").hidden = false; bg = null;
  $("bAgain").onclick = () => startBattle(bmeta.req, bmeta.endless);
  $("bBack").onclick = () => { $("res").hidden = true; show("battle"); };
}

// ---------- shop and payments ----------
const dateStr = (ms) => new Date(ms).toLocaleDateString(lang === "ar" ? "ar-EG" : lang, { day: "numeric", month: "short" });
function renderShop() {
  if (!st) return;
  $("subs").innerHTML = L.TIER_ORDER.map((k) => {
    const x = L.TIERS[k], on = st.tier === k, lower = st.tier && L.TIER_ORDER.indexOf(k) < L.TIER_ORDER.indexOf(st.tier);
    const lines = [t("inc", { n: Math.round((x.inc - 1) * 100) }), t("cap", { n: x.capH }), x.builder ? t("bld2") : "", t("gold2", { n: x.gold }), t("daily2", { n: x.daily }), x.priority ? t("prio") : ""].filter(Boolean);
    return `<div class="item ${on ? "on" : ""}"><h3>${esc(t("tier." + k))} ${on ? `<span class="tag">${esc(t("active", { d: dateStr(st.subUntil) }))}</span>` : ""}</h3><ul>${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul><button class="btn" data-buy="sub:${k}" ${lower ? "disabled" : ""}>${esc(t("buy", { p: x.price }))}</button></div>`;
  }).join("");
  const hb = (item, label, off) => `<div class="item"><button class="btn" data-buy="${item}" ${off ? "disabled" : ""}>${esc(label)}</button></div>`;
  $("help").innerHTML = hb("builder:2", t("builder2", { p: L.SHOP.builder2 }), st.builders >= 2) + hb("builder:3", t("builder3", { p: L.SHOP.builder3 }), st.builders >= 3 || st.builders < 2) + hb("finish", t("finish", { p: L.SHOP.finish }), !st.q.length) + hb("pack:starter", t("starter", { p: L.SHOP.starter }), st.starter);
}
document.addEventListener("click", (e) => { const b = e.target.closest("[data-buy]"); if (b) pay(b.dataset.buy); });
let cfgOpen;
async function pay(item) {
  if (demo || !window.Pi) { toast(t("demoNote")); return; }
  if (cfgOpen === undefined) { try { cfgOpen = (await api("/api/config")).payOpen; } catch {} }
  if (cfgOpen === false) { toast(errText({ error: "payClosed" })); return; }
  const price = L.priceOf(item); toast(t("paying"));
  window.Pi.createPayment({ amount: price, memo: `${t("name")} · ${item}`, metadata: { type: "fortress", item } }, {
    onReadyForServerApproval: (id) => api("/api/payments/approve", { paymentId: id }).catch((e) => { toast(errText(e)); throw e; }),
    onReadyForServerCompletion: async (id, txid) => { try { const r = await api("/api/payments/complete", { paymentId: id, txid }); setState(r.state); show(view); toast(t("payOk")); } catch (e) { toast(errText(e)); } },
    onCancel: () => toast(t("payFail")), onError: () => toast(t("payFail")),
  });
}

// ---------- ranking, wallet and card, owner ----------
async function renderRank() {
  const lb = await api("/api/leaderboard").catch(() => null); if (!lb) return;
  $("trs").textContent = pi4(lb.treasury); $("paidIn").textContent = fmt(lb.paidIn, 4);
  const ms = lb.endsAt - nowS(); $("endsIn").textContent = t("endsIn", { t: dur(ms) });
  const mine = !demo && token ? await api("/api/week/mine").catch(() => null) : null;
  $("youRank").textContent = mine?.rank ? t("you", { r: mine.rank, s: fmt(Math.floor(mine.score)) }) : t("noRank"); $("youRank").hidden = demo;
  $("lb").innerHTML = `<tr><th>${esc(t("rankCol"))}</th><th></th><th class="n">${esc(t("siege"))}</th><th class="n">π</th></tr>` + lb.top.map((r) => `<tr class="${r.username === user?.username ? "me" : ""}"><td>${r.rank}</td><td>${esc(r.username)}</td><td class="n">${fmt(r.score)}</td><td class="n">${r.prize ? fmt(r.prize, 4) : "–"}</td></tr>`).join("");
  const grp = [[1, 1], [2, 2], [3, 3], [4, 5], [6, 10], [11, 20], [21, 30]];
  $("shares").innerHTML = `<tr><th>${esc(t("rankCol"))}</th><th class="n">${esc(t("share"))}</th><th class="n">${esc(t("prize"))}</th></tr>` + grp.map(([a, b]) => `<tr><td>${a === b ? a : a + "–" + b}</td><td class="n">${L.SHARES[a - 1] * 100}%${a === b ? "" : " ×" + (b - a + 1)}</td><td class="n">${fmt(L.prizeFor(a, lb.treasury), 4)}</td></tr>`).join("") + `<tr><td>31+</td><td class="n">0%</td><td class="n">0</td></tr>`;
  const tr = await api("/api/transparency").catch(() => null);
  if (tr) $("proof").innerHTML = `<div class="pf"><div><small>${esc(t("wonPi"))}</small><b>${fmt(tr.won, 4)}</b></div><div><small>${esc(t("sent"))}</small><b>${fmt(tr.sent, 4)}</b></div><div><small>${esc(t("requested"))}</small><b>${fmt(tr.requested, 4)}</b></div></div>` + (tr.recent.length ? `<table>${tr.recent.map((r) => `<tr><td>${esc(r.username)}</td><td class="n">${fmt(r.amount, 4)} π</td><td dir="ltr">${esc(r.to)}</td><td>${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">↗</a>` : ""}</td></tr>`).join("")}</table>` : `<p class="muted">${esc(t("nothing"))}</p>`);
}
// a number made from the username: looks like a card, is NOT a real card number
const cardNo = (name) => { let h = 2166136261; const out = []; for (let i = 0; i < 16; i++) { for (const ch of name + i) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); out.push(Math.abs(h) % 10); } return out.join("").replace(/(\d{4})(?=\d)/g, "$1 "); };
async function renderWallet() {
  const tier = st?.tier || "none", name = user?.username || "demo";
  const m = !demo && token ? await api("/api/week/mine").catch(() => null) : null;
  const tot = m ? m.waiting + m.requested + m.sent : 0;
  $("pcard").className = "pcard t-" + tier;
  $("pcard").innerHTML = `<div class="pc-top"><b>${esc(t("name"))}</b><span>${esc(t("tier." + tier))}</span></div><div class="chip-art"></div><div class="pc-no" dir="ltr">${esc(cardNo(name))}</div><div class="pc-row"><div><small>${esc(t("holder"))}</small><b>${esc(name)}</b></div><div><small>${esc(t("validThru"))}</small><b>${st?.tier ? esc(dateStr(st.subUntil)) : "—"}</b></div><div><small>${esc(t("prizeBal"))}</small><b>${fmt(tot, 4)} π</b></div></div>`;
  $("bWithdraw").textContent = t("withdraw"); $("minW").textContent = t("minW", { n: L.MIN_WITHDRAW }); $("bWithdraw").disabled = true;
  if (demo || !token) return;
  $("walletIn").value = user?.wallet || ""; $("walletNote").hidden = EMBED || !(user?.walletFrom === "oasis" && user?.wallet === $("walletIn").value); $("walletIn").readOnly = EMBED; $("bWallet").hidden = EMBED; $("walletSame").hidden = !EMBED; if (!m) return;
  $("bal").innerHTML = `<div><small>${esc(t("waiting"))}</small><b>${fmt(m.waiting, 4)}</b></div><div><small>${esc(t("requested"))}</small><b>${fmt(m.requested, 4)}</b></div><div><small>${esc(t("sent"))}</small><b>${fmt(m.sent, 4)}</b></div>`;
  $("bWithdraw").textContent = t("withdraw"); $("bWithdraw").disabled = m.waiting < L.MIN_WITHDRAW; $("minW").textContent = t("minW", { n: L.MIN_WITHDRAW });
  $("hist").innerHTML = m.history.map((r) => `<tr><td>#${r.rank}</td><td class="n">${fmt(r.amount, 4)} π</td><td>${esc(r.status)}</td></tr>`).join("") || `<tr><td>${esc(t("nothing"))}</td></tr>`;
}
$("bWallet").onclick = () => act(async () => { const r = await api("/api/wallet", { wallet: $("walletIn").value.trim() }); user.wallet = r.wallet; user.walletFrom = null; $("walletNote").hidden = true; toast(t("saved")); });
$("bWithdraw").onclick = () => act(async () => { await api("/api/payout/request", {}); toast(t("reqDone")); renderWallet(); });
async function renderOwner() {
  const r = await api("/api/owner/payouts").catch(() => null); if (!r) return;
  $("ownTot").textContent = `${pi4(r.toSend)} · ${t("waiting")} ${pi4(r.waiting)}`;
  $("ownList").innerHTML = r.players.map((p, i) => `<div class="own" data-i="${i}"><b>${esc(p.username)}${p.priority ? " ⭐" : ""}</b> · ${pi4(p.total)}<code>${esc(p.wallet)}</code><div class="row"><button class="btn alt small" data-o="addr">${esc(t("copyAddr"))}</button><button class="btn alt small" data-o="amt">${esc(t("copyAmt"))}</button></div><div class="row"><button class="btn small" data-o="sent">${esc(t("sentBtn"))}</button><button class="btn alt small" data-o="back">${esc(t("giveBack"))}</button></div></div>`).join("") || `<p class="muted">${esc(t("nothing"))}</p>`;
  $("ownList").onclick = (e) => { const b = e.target.closest("[data-o]"); if (!b) return; const p = r.players[b.closest(".own").dataset.i];
    if (b.dataset.o === "addr") navigator.clipboard?.writeText(p.wallet).then(() => toast(t("copied")));
    else if (b.dataset.o === "amt") navigator.clipboard?.writeText(String(p.total)).then(() => toast(t("copied")));
    else if (b.dataset.o === "sent") { const tx = prompt(`${t("txPrompt")}\n${p.username} · ${p.total} π`); if (tx) act(async () => { await api("/api/owner/sent", { username: p.username, txid: tx.trim() }); renderOwner(); }); }
    else act(async () => { await api("/api/owner/unrequest", { username: p.username }); renderOwner(); }); };
}
function show(v) { view = v; document.querySelectorAll(".view").forEach((s) => (s.hidden = s.id !== "v-" + v)); document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.v === v)); ({ castle: renderCastle, battle: renderBattleList, shop: renderShop, rank: renderRank, wallet: renderWallet, owner: renderOwner })[v]?.(); }
$("tabs").onclick = (e) => { const b = e.target.closest("button[data-v]"); if (b) show(b.dataset.v); };
const renderAll = () => { if (st) { renderCastle(); show(view); } $("who").textContent = demo ? "Demo" : user ? "@" + user.username : ""; };
$("langSel").onchange = (e) => { lang = e.target.value; store.set("jf.lang", lang); applyLang(); };
$("themeSel").onchange = (e) => applyTheme(e.target.value);

// ---------- sign in ----------
if (EMBED) $("backOasis").hidden = false;
function showGate(note) { $("gate").hidden = false; $("gateNote").textContent = note || (window.Pi ? "" : t("openPi")); $("bLogin").hidden = !window.Pi; }
function enter(u, s) { user = u; $("gate").hidden = true; $("tabs").querySelector('[data-v="owner"]').hidden = !u?.admin; setState(s); renderAll(); }
async function login() {
  $("gateNote").textContent = t("signing");
  try {
    window.Pi.init({ version: "2.0" });
    const a = await window.Pi.authenticate(["username", "payments"], (p) => api("/api/payments/incomplete", { payment: p }).catch(() => {}));
    if (EMBED) { const o = await api("/api/auth", { accessToken: a.accessToken }); token = o.session; store.set("jf.token", token); const r = await api("/api/me"); return enter(r.user, r.state); }
    const r = await api("/api/auth", { accessToken: a.accessToken }); token = r.token; store.set("jf.token", token); enter(r.user, r.state);
  } catch (e) { showGate(errText(e?.error ? e : { error: "server" })); }
}
$("bLogin").onclick = login;
$("bDemo").onclick = () => { demo = true; ds = L.newState(Date.now()); enter(null, L.view(ds, Date.now())); $("who").textContent = "Demo"; toast(t("demoNote")); };
async function boot() {
  applyTheme(store.get("jf.theme") || "auto"); applyLang();
  for (let i = 0; i < 20 && !window.Pi; i++) await new Promise((r) => setTimeout(r, 150));
  if (token) { try { const r = await api("/api/me"); return enter(r.user, r.state); } catch {} }
  showGate(); if (window.Pi) login();
}
boot();
