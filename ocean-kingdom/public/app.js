import { T } from "./i18n.js";
import * as L from "./logic.js";
const $ = (id) => document.getElementById(id);
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const esc = (x) => String(x).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let lang = store.get("ok.lang") || (/^ar/.test(navigator.language) ? "ar" : /^fr/.test(navigator.language) ? "fr" : "en");
let token = store.get("ok.token"), user = null, st = null, demo = false, ds = null, off = 0, view = "play";
const t = (k, v = {}) => String((T[lang][k] ?? T.en[k] ?? k)).replace(/\{(\w+)\}/g, (_, n) => v[n] ?? "");
const fmt = (n, d = 0) => Number(n).toLocaleString(lang === "ar" ? "ar-EG" : lang, { maximumFractionDigits: d });
const pi4 = (n) => fmt(n, 4) + " π";
const nowS = () => Date.now() + off;

function toast(msg) { const el = $("toast"); el.textContent = msg; el.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => (el.hidden = true), 3200); }
const errText = (e) => { const c = e?.error || "server"; return (T[lang].err[c] || T.en.err[c] || c).replace(/\{(\w+)\}/g, (_, n) => e?.vars?.[n] ?? ""); };
async function api(path, body) {
  const r = await fetch(path, { method: body === undefined ? "GET" : "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const d = await r.json().catch(() => ({ error: "server" }));
  if (!r.ok) { if (d.error === "session" && !demo) { token = null; store.set("ok.token", ""); showGate(); } throw d; }
  return d;
}
const act = async (fn) => { try { return await fn(); } catch (e) { toast(errText(e)); } };

// ---------- text, theme, language ----------
function applyLang() {
  document.documentElement.lang = lang; document.documentElement.dir = T[lang].dir; $("langSel").value = lang;
  document.querySelectorAll("[data-t]").forEach((el) => (el.textContent = t(el.dataset.t)));
  $("appName").textContent = t("name"); document.title = t("name");
  const opts = $("themeSel").options; opts[0].text = t("auto"); opts[1].text = t("light"); opts[2].text = t("dark");
  renderAll();
}
function applyTheme(v) { if (v === "auto") document.documentElement.removeAttribute("data-theme"); else document.documentElement.dataset.theme = v; $("themeSel").value = v; store.set("ok.theme", v); }

// ---------- state ----------
const regenView = () => { if (!st) return; const mx = st.maxEnergy, add = Math.floor((nowS() - st.eAt) / L.BASE.REGEN_MS); if (st.energy < mx && add > 0) { st.energy = Math.min(mx, st.energy + add); st.eAt = st.energy >= mx ? nowS() : st.eAt + add * L.BASE.REGEN_MS; } if (st.energy >= mx) st.eAt = nowS(); };
function setState(s) { st = s; off = s.now - Date.now(); renderPlay(); }
function renderPlay() {
  if (!st) return; regenView();
  $("pts").textContent = fmt(Math.floor(st.pts)); $("cry").textContent = fmt(st.pearls);
  $("eBar").style.width = Math.min(100, (st.energy / st.maxEnergy) * 100) + "%"; $("eTxt").textContent = `${t("energy")} ${Math.floor(st.energy)} / ${st.maxEnergy}`;
  $("perTap").textContent = `+${fmt(st.perTap, 2)} ${t("perTap")} · ${t("golden", { n: st.golden })}`;
  $("bRefill").textContent = `⚡ ${t("refill")} (${t("refillsLeft", { n: st.refillsLeft })})`; $("bRefill").disabled = st.refillsLeft <= 0 || st.energy >= st.maxEnergy;
  $("bDaily").textContent = st.dailyReady ? `🎁 ${t("daily")}` : `${t("dailyDone")} · ${t("streak", { n: st.streak })}`; $("bDaily").disabled = !st.dailyReady;
  $("creTxt").textContent = t("perHour", { n: fmt(st.perHour) }); $("bCollect").textContent = t("collect", { n: fmt(st.pending) }); $("bCollect").disabled = st.pending <= 0;
  $("collTxt").textContent = t("coll", { n: st.coll }); $("bColl").textContent = st.collCost == null ? t("maxed") : t("upgrade", { c: fmt(st.collCost) }); $("bColl").disabled = st.collCost == null || st.pearls < st.collCost;
}
setInterval(() => { if (view === "play") renderPlay(); }, 1000);

// ---------- tapping: instant on screen, confirmed by the server in batches ----------
let queued = 0, flying = false;
function float(text, gold) { const f = document.createElement("span"); f.className = "fl"; f.textContent = text; f.style.setProperty("--dx", Math.round(Math.random() * 70 - 35) + "px"); f.style.insetInlineStart = 30 + Math.random() * 40 + "%"; $("floats").appendChild(f); setTimeout(() => f.remove(), 900); const g = $("gem"); if (gold) { g.classList.add("golden"); setTimeout(() => g.classList.remove("golden"), 350); } }
function onTap() {
  if (!st) return; regenView();
  if (st.energy < 1) { toast(t("energy") + " 0"); return; }
  if (demo) { const r = L.tap(ds, 1, Date.now()); if (r.taps) float("+" + fmt(r.gain, 2), r.golden); setState(L.view(ds, Date.now())); return; }
  st.taps++; const gold = st.taps % L.BASE.GOLDEN_EVERY === 0, g = st.perTap * (gold ? st.golden : 1);
  st.pts += g; st.pearls += L.BASE.TAP_PEARLS; st.energy -= 1; queued++; float("+" + fmt(g, 2), gold); renderPlay();
  if (!flying) setTimeout(flush, 450);
}
async function flush() {
  if (flying || !queued) return; flying = true; const n = queued; queued = 0;
  try { const r = await api("/api/tap", { n }); const extra = queued; setState(r.state); if (extra) { st.energy = Math.max(0, st.energy - extra); st.pts += extra * st.perTap; renderPlay(); } }
  catch (e) { const r = await api("/api/me").catch(() => null); if (r) setState(r.state); }
  flying = false; if (queued) setTimeout(flush, 200);
}
$("gem").addEventListener("pointerdown", (e) => { e.preventDefault(); $("gem").classList.add("hit"); setTimeout(() => $("gem").classList.remove("hit"), 70); onTap(); });
$("gem").addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onTap(); } });
const server = (path, body = {}) => act(async () => { if (demo) return demoAct(path); await flush(); const r = await api(path, body); setState(r.state); return r; });
function demoAct(path) { const n = Date.now(); const r = path.endsWith("collect") ? { ok: true, c: L.collect(ds, n) } : path.endsWith("daily") ? L.daily(ds, n) : path.endsWith("refill") ? L.refill(ds, n) : L.upgradeColl(ds); if (r.ok === false) throw { error: r.error }; setState(L.view(ds, n)); return r; }
$("bRefill").onclick = () => server("/api/refill");
$("bDaily").onclick = async () => { const r = await server("/api/daily"); if (r?.pearls) toast(`+${fmt(r.pearls)} ${t("pearls")}`); };
$("bCollect").onclick = () => server("/api/collect");
$("bColl").onclick = () => server("/api/coll");

// ---------- cards and payments ----------
const dateStr = (ms) => new Date(ms).toLocaleDateString(lang === "ar" ? "ar-EG" : lang, { day: "numeric", month: "short" });
const tierName = (k) => T[lang].tiers?.[k] || T.en.tiers[k] || k;
const creName = (k) => T[lang].cre?.[k] || T.en.cre[k] || k;
const CRE_ICON = { Clownfish: "🐠", Octopus: "🐙", "Sea Turtle": "🐢", Dolphin: "🐬", Shark: "🦈" };
const perkLines = (k) => { const x = L.TIERS[k]; return [t("pts", { n: Math.round((x.pts - 1) * 100) }), x.energy ? t("en2", { n: x.energy }) : "", x.golden > 3 ? t("gold2", { n: x.golden }) : "", x.creature > 1 ? t("creature2", { n: x.creature }) : "", t("daily2", { n: x.daily }), t("auto"), x.shield ? t("shield") : "", x.refills > 1 ? t("refills2", { n: x.refills }) : "", x.priority ? t("prio") : ""].filter(Boolean); };
function renderCards() {
  if (!st) return;
  const items = [];
  for (const k of L.TIER_ORDER) {
    const x = L.TIERS[k], on = st.tier === k, lower = st.tier && L.TIER_ORDER.indexOf(k) < L.TIER_ORDER.indexOf(st.tier);
    const lines = perkLines(k);
    items.push(`<div class="item ${on ? "on" : ""}"><h3>${esc(tierName(k))} ${on ? `<span class="tag">${esc(t("active", { d: dateStr(st.subUntil) }))}</span>` : ""}</h3><ul>${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul><button class="btn" data-buy="sub:${k}" ${lower ? "disabled" : ""}>${esc(t("buy", { p: x.price }))}</button></div>`);
  }
  $("subs").innerHTML = items.join("");
  $("cre").innerHTML = Object.entries(L.CREATURES).map(([k, x]) => { const n = st.creatures[k] | 0; return `<div class="item"><h3>${CRE_ICON[k] || "🐚"} ${esc(creName(k))} <span class="tag">${n} ${esc(t("owned"))}</span></h3><ul><li>${esc(t("perH", { n: fmt(x.rate) }))}</li></ul><button class="btn" data-buy="creature:${k}" ${n >= L.BASE.CREATURE_MAX ? "disabled" : ""}>${esc(t("buy", { p: x.price }))}</button></div>`; }).join("");
}
document.addEventListener("click", (e) => { const b = e.target.closest("[data-buy]"); if (b) pay(b.dataset.buy); });
let cfgOpen; fetch("/api/config").then((r) => r.json()).then((c) => { cfgOpen = c.payOpen; if (c.mainnetUrl && !document.getElementById("goMain")) { const a = document.createElement("a"); a.id = "goMain"; a.className = "btn"; a.href = c.mainnetUrl; a.textContent = t("goMain"); a.style.cssText = "display:block;text-align:center;margin:8px 0"; const v = document.getElementById("v-play"); if (v) v.prepend(a); } }).catch(() => {});
function pay(item) {
  if (demo || !window.Pi) { toast(t("demoNote")); return; }
  if (cfgOpen === false) { toast(errText({ error: "payClosed" })); return; }
  const price = L.priceOf(item);
  toast(t("paying"));
  window.Pi.createPayment({ amount: price, memo: `${t("name")} · ${item}`, metadata: { item } }, {
    onReadyForServerApproval: (id) => api("/api/payments/approve", { paymentId: id }).catch((e) => { toast(errText(e)); throw e; }),
    onReadyForServerCompletion: async (id, txid) => { try { const r = await api("/api/payments/complete", { paymentId: id, txid }); setState(r.state); renderCards(); toast(t("payOk")); } catch (e) { toast(errText(e)); } },
    onCancel: () => toast(t("payFail")), onError: () => toast(t("payFail")),
  });
}

// ---------- ranking, wallet, owner ----------
async function renderRank() {
  const lb = await api("/api/leaderboard").catch(() => null); if (!lb) return;
  $("trs").textContent = pi4(lb.treasury); $("paidIn").textContent = fmt(lb.paidIn, 4);
  const ms = lb.endsAt - nowS(), d = Math.floor(ms / 864e5), h = Math.floor((ms % 864e5) / 36e5); $("endsIn").textContent = t("endsIn", { t: `${d}d ${h}h` });
  const mine = !demo && token ? await api("/api/week/mine").catch(() => null) : null;
  $("youRank").textContent = mine?.rank ? t("you", { r: mine.rank, s: fmt(Math.floor(mine.score)) }) : t("noRank"); $("youRank").hidden = demo;
  $("lb").innerHTML = `<tr><th>${esc(t("rankCol"))}</th><th></th><th class="n">${esc(t("points").split(" ")[0])}</th><th class="n">π</th></tr>` + lb.top.map((r) => `<tr class="${r.username === user?.username ? "me" : ""}"><td>${r.rank}</td><td>${esc(r.username)}</td><td class="n">${fmt(r.score)}</td><td class="n">${r.prize ? fmt(r.prize, 4) : "–"}</td></tr>`).join("");
  const grp = [[1, 1], [2, 2], [3, 3], [4, 5], [6, 10], [11, 20], [21, 30]];
  $("shares").innerHTML = `<tr><th>${esc(t("rankCol"))}</th><th class="n">${esc(t("share"))}</th><th class="n">${esc(t("prize"))}</th></tr>` + grp.map(([a, b]) => `<tr><td>${a === b ? a : a + "–" + b}</td><td class="n">${L.SHARES[a - 1] * 100}%${a === b ? "" : " ×" + (b - a + 1)}</td><td class="n">${fmt(L.prizeFor(a, lb.treasury), 4)}</td></tr>`).join("") + `<tr><td>31+</td><td class="n">0%</td><td class="n">0</td></tr>`;
  const tr = await api("/api/transparency").catch(() => null);
  if (tr) $("proof").innerHTML = `<div class="pf"><div><small>${esc(t("won"))}</small><b>${fmt(tr.won, 4)}</b></div><div><small>${esc(t("sent"))}</small><b>${fmt(tr.sent, 4)}</b></div><div><small>${esc(t("requested"))}</small><b>${fmt(tr.requested, 4)}</b></div></div>` + (tr.recent.length ? `<table>${tr.recent.map((r) => `<tr><td>${esc(r.username)}</td><td class="n">${fmt(r.amount, 4)} π</td><td dir="ltr">${esc(r.to)}</td><td>${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">↗</a>` : ""}</td></tr>`).join("")}</table>` : `<p class="muted">${esc(t("nothing"))}</p>`);
}
async function renderCard() {
  const tier = st?.tier || null, m = !demo && token ? await api("/api/week/mine").catch(() => null) : null;
  const f = $("flip"); f.dataset.tier = tier || "FREE";
  $("cTier").textContent = tier ? tierName(tier) : t("free"); $("cName").textContent = t("name");
  const bal = (m?.waiting || 0) + (m?.requested || 0);
  $("cBal").textContent = fmt(bal, 4); $("cNo").textContent = m?.card ? "ID " + m.card.no : "ID •••• ••••";
  $("cHolder").textContent = user?.username ? "@" + user.username : "Demo"; $("cThru").textContent = m?.card?.validThru || "––/––";
  $("cPerks").innerHTML = (tier ? perkLines(tier) : [t("freePerk")]).map((l) => `<li>${esc(l)}</li>`).join("");
  $("bal").innerHTML = `<div><small>${esc(t("waiting"))}</small><b>${fmt(m?.waiting || 0, 4)}</b></div><div><small>${esc(t("requested"))}</small><b>${fmt(m?.requested || 0, 4)}</b></div><div><small>${esc(t("sent"))}</small><b>${fmt(m?.sent || 0, 4)}</b></div>`;
  $("cEst").textContent = m?.rank ? t("est", { r: m.rank, e: pi4(m.estimate), tr: pi4(m.treasury) }) : t("noRank");
  $("walletIn").value = user?.wallet || m?.wallet || ""; $("walletNote").hidden = !(user?.walletFrom === "oasis" && user?.wallet === $("walletIn").value);
  $("bWithdraw").textContent = t("withdraw"); $("bWithdraw").disabled = demo || !m || m.waiting < L.MIN_WITHDRAW; $("minW").textContent = t("minW", { n: L.MIN_WITHDRAW });
  $("hist").innerHTML = (m?.history || []).map((r) => `<tr><td>#${r.rank}</td><td class="n">${fmt(r.amount, 4)} π</td><td>${esc(t("st_" + r.status))}</td></tr>`).join("") || `<tr><td>${esc(t("nothing"))}</td></tr>`;
}
$("flip").onclick = () => $("flip").classList.toggle("flipped");
$("flip").onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("flip").classList.toggle("flipped"); } };
$("bWallet").onclick = () => act(async () => { const r = await api("/api/wallet", { wallet: $("walletIn").value.trim() }); user.wallet = r.wallet; user.walletFrom = null; $("walletNote").hidden = true; toast(t("saved")); });
$("bWithdraw").onclick = () => act(async () => { await api("/api/payout/request", {}); toast(t("reqDone")); renderCard(); });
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
function show(v) { view = v; document.querySelectorAll(".view").forEach((s) => (s.hidden = s.id !== "v-" + v)); document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.v === v)); ({ cards: renderCards, rank: renderRank, card: renderCard, owner: renderOwner, play: renderPlay })[v]?.(); }
$("tabs").onclick = (e) => { const b = e.target.closest("button[data-v]"); if (b) show(b.dataset.v); };
const renderAll = () => { renderPlay(); show(view); $("who").textContent = demo ? "Demo" : user ? "@" + user.username : ""; };
$("langSel").onchange = (e) => { lang = e.target.value; store.set("ok.lang", lang); applyLang(); };
$("themeSel").onchange = (e) => applyTheme(e.target.value);

// ---------- sign in ----------
function showGate(note) { $("gate").hidden = false; $("gateNote").textContent = note || (window.Pi ? "" : t("openPi")); $("bLogin").hidden = !window.Pi; }
function enter(u, s) { user = u; $("gate").hidden = true; $("tabs").querySelector('[data-v="owner"]').hidden = !u?.admin; setState(s); renderAll(); }
async function login() {
  $("gateNote").textContent = t("signing");
  try {
    window.Pi.init({ version: "2.0" });
    const a = await window.Pi.authenticate(["username", "payments"], (p) => api("/api/payments/incomplete", { payment: p }).catch(() => {}));
    const r = await api("/api/auth", { accessToken: a.accessToken }); token = r.token; store.set("ok.token", token); enter(r.user, r.state);
  } catch (e) { showGate(e?.error ? errText(e) : t("err").server); }
}
$("bLogin").onclick = login;
$("bDemo").onclick = () => { demo = true; ds = L.newState(Date.now()); enter(null, L.view(ds, Date.now())); $("who").textContent = "Demo"; toast(t("demoNote")); };
async function boot() {
  applyTheme(store.get("ok.theme") || "auto"); applyLang();
  for (let i = 0; i < 20 && !window.Pi; i++) await new Promise((r) => setTimeout(r, 150));
  if (token) { try { const r = await api("/api/me"); return enter(r.user, r.state); } catch {} }
  showGate(); if (window.Pi) login();
}
boot();

// Underwater decoration: bubbles and swimming fish (purely visual)
document.addEventListener("DOMContentLoaded", function () {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = document.body;
  for (let i = 0; i < 9; i++) { const b = document.createElement("i"); b.className = "bub"; const z = 6 + Math.random() * 14;
    b.style.cssText = `left:${Math.random() * 100}%;width:${z}px;height:${z}px;animation-duration:${9 + Math.random() * 9}s;animation-delay:${-Math.random() * 14}s;--bx:${Math.round(Math.random() * 50 - 25)}px`; box.appendChild(b); }
  const FISH = ["#ff9a3c", "#5ec8ff", "#ffd34d"]; FISH.forEach((col, i) => { const f = document.createElement("i"); f.className = "fish"; f.innerHTML = `<svg viewBox="0 0 40 24" width="34" height="20" aria-hidden="true"><g class="fs-tail"><path d="M8 12L0 4v16z" fill="${col}"/></g><ellipse cx="22" cy="12" rx="14" ry="8" fill="${col}"/><path d="M18 5c4 2 8 2 12 0" stroke="#fff" stroke-opacity=".5" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="30" cy="10" r="2.2" fill="#fff"/><circle cx="30.6" cy="10.2" r="1.1" fill="#12304f"/></svg>`;
    f.style.cssText = `--fy:${22 + i * 24}%;animation-duration:${26 + i * 9}s;animation-delay:${-i * 11}s`; box.appendChild(f); });
});
