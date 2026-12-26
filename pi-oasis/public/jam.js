// 🏜️ Desert Jam – free the jeeps, quads and trucks. The server replays every finished stage with the same rules (jam-logic.js);
// this page shows the field, plays the animations and sends the list of moves.
(function () {
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => window.I18N.t(k, v);
  const JL = window.JamLogic, G = window.OasisGame, Pi = window.PiBridge;
  if (!JL || !G) return;
  const fmtN = (n) => Number(n).toLocaleString("en-US");
  const ANG = { r: 0, d: 90, l: 180, u: 270 };
  let data = null, view = "home", busy = false, lock = false;
  let stage = null, st = null, moves = [], blastMode = false, hintId = null, result = null, tick = null, fin = false;

  // ---------- art ----------
  const hx = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const shade = (h, f) => "#" + hx(h).map((c) => Math.max(0, Math.min(255, Math.round(f >= 0 ? c + (255 - c) * f : c * (1 + f)))).toString(16).padStart(2, "0")).join("");
  function art(kind, len, color) {
    const L = len * 100, c = color, lt = shade(c, 0.35), dk = shade(c, -0.28);
    const wheel = (x, y, w = 34, h = 16) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="#1b1b1b"/>`;
    const lights = (x) => `<rect x="${x - 6}" y="24" width="6" height="14" rx="3" fill="#fff3a0"/><rect x="${x - 6}" y="62" width="6" height="14" rx="3" fill="#fff3a0"/>`;
    const chev = `<path d="M${L - 64} 38 L${L - 36} 50 L${L - 64} 62 Z" fill="rgba(255,255,255,.9)"/>`;
    let body = "";
    if (kind === "quad") body = `${wheel(10, 6, 28, 14)}${wheel(10, 80, 28, 14)}${wheel(58, 6, 28, 14)}${wheel(58, 80, 28, 14)}<rect x="16" y="26" width="68" height="48" rx="14" fill="${c}"/><rect x="28" y="36" width="24" height="28" rx="7" fill="${dk}"/><rect x="66" y="22" width="7" height="56" rx="3" fill="#2a2a2a"/>${lights(96)}`;
    else if (kind === "buggy") body = `${wheel(10, 2, 42, 20)}${wheel(10, 78, 42, 20)}${wheel(120, 2, 42, 20)}${wheel(120, 78, 42, 20)}<rect x="14" y="26" width="170" height="48" rx="16" fill="${c}"/><rect x="118" y="30" width="62" height="40" rx="12" fill="${lt}"/><rect x="48" y="16" width="62" height="68" rx="12" fill="none" stroke="#222" stroke-width="7"/><rect x="58" y="30" width="16" height="16" rx="5" fill="${dk}"/><rect x="58" y="54" width="16" height="16" rx="5" fill="${dk}"/>${lights(196)}`;
    else if (kind === "truck") body = `${wheel(22, 4, 36, 18)}${wheel(22, 78, 36, 18)}${wheel(104, 4, 36, 18)}${wheel(104, 78, 36, 18)}${wheel(214, 4, 36, 18)}${wheel(214, 78, 36, 18)}<rect x="8" y="16" width="200" height="68" rx="10" fill="${lt}" stroke="${dk}" stroke-width="3"/><path d="M40 16v68M76 16v68M112 16v68M148 16v68M184 16v68" stroke="${dk}" stroke-opacity=".35" stroke-width="3"/><rect x="210" y="12" width="84" height="76" rx="16" fill="${c}"/><rect x="262" y="24" width="18" height="52" rx="5" fill="#bfe8ff"/>${lights(298)}`;
    else body = `${wheel(26, 4, 36, 18)}${wheel(26, 78, 36, 18)}${wheel(130, 4, 36, 18)}${wheel(130, 78, 36, 18)}<rect x="8" y="14" width="184" height="72" rx="18" fill="${c}"/><rect x="122" y="20" width="64" height="60" rx="12" fill="${lt}"/><rect x="40" y="22" width="68" height="56" rx="10" fill="${dk}"/><rect x="104" y="28" width="14" height="44" rx="4" fill="#bfe8ff"/>${lights(196)}`;
    return `<svg viewBox="0 0 ${L} 100" preserveAspectRatio="none">${body}${chev}</svg>`;
  }
  const miniArt = (v) => `<div class="jx-mini" style="--l:${v.len}">${art(v.kind, v.len, JL.COLORS[v.color])}</div>`;

  // ---------- data ----------
  async function load() {
    if (!G.account) return render();
    try { data = await Pi.jam(); } catch (e) { G.toast(e.message); }
    render();
  }
  function apply(r) {
    if (!r) return;
    data = Object.assign(data || {}, r);
    if (r.state) { G.S = r.state; G.render(); }
  }
  const inv = (k) => (data && data.jam ? data.jam.inv[k] : 0);
  const have = (k) => Math.max(0, inv(k) - (st ? st.meta.used[k] : 0));
  const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };

  // ---------- home ----------
  const stars = (n) => "★".repeat(n) + "☆".repeat(3 - n);
  const HAVE = { tools: ["undo", "hint"], slots: ["slot"], magic: ["shuf", "blast"], lives: [], skip: ["skip"] };
  function packCard(p) {
    const own = HAVE[p.id].map((k) => ({ undo: "↩", hint: "💡", slot: "➕", shuf: "🔀", blast: "💥", skip: "⏭" }[k] + " " + inv(k))).concat(p.life ? ["❤ " + data.jam.bank] : []).join("  ");
    const sub = p.skip ? `<small>${t("jam.skipLeft", { n: data.skipLeft })}</small>` : "";
    const label = p.skip && inv("skip") > 0 ? `⏭ ${inv("skip")}` : "＋";
    return `<div class="jx-pack"><span class="jx-pi">${p.price}π</span><div><b>${t("jam.p." + p.id)}</b><small>${t("jam.p." + p.id + "D")}</small>${sub}<small class="jx-own">${t("jam.have")}: ${own}</small></div>
      <button data-jx="${p.skip ? "skip" : "buy"}" data-x="${p.id}">${label}</button></div>`;
  }
  function home() {
    if (!G.account) return `<p class="jm-note">${t("t.loginFirst")}</p>`;
    if (!data || !data.jam) return `<p class="jm-note">…</p>`;
    const j = data.jam, n = j.cl + 1;
    const lifeTxt = j.lives >= JL.LIVES_MAX ? t("jam.full") : t("jam.next", { t: `<b id="jxClock">${clock(j.next - Date.now())}</b>` });
    const hearts = Array.from({ length: JL.LIVES_MAX }, (_, i) => `<i class="${i < j.lives ? "on" : ""}">❤</i>`).join("");
    const recent = [];
    for (let i = j.cl; i >= Math.max(1, j.cl - 29); i--) recent.push(`<button class="jx-chip" data-jx="replay" data-n="${i}"><b>${i}</b><small>${stars(Number(j.sr[i - 1] || 1))}</small></button>`);
    const top = (data.top || []).map((r, i) => `<li><span>${i + 1}</span><b>@${String(r.username).replace(/[<>&"]/g, "")}</b><em>${r.pts}</em></li>`).join("");
    return `<div class="jx-hero"><div class="jx-hearts">${hearts}${j.bank ? `<b class="jx-bank">+${j.bank}</b>` : ""}</div><small>${lifeTxt}</small>
        ${data.adLeft > 0 && j.lives < JL.LIVES_MAX ? `<button class="jx-ad" data-jx="ad">📺 ${t("jam.adLife", { n: data.adLeft })}</button>` : ""}</div>
      <button class="jx-go" data-jx="play" data-n="${n}">▶ ${t("jam.play", { n })}</button>
      <button class="jx-help" data-jx="help">❓ ${t("jam.how")}</button>
      <div class="jx-inv"><span>↩ ${inv("undo")}</span><span>💡 ${inv("hint")}</span><span>➕ ${inv("slot")}</span><span>💥 ${inv("blast")}</span><span>🔀 ${inv("shuf")}</span><span>⏭ ${inv("skip")}</span></div>
      <button class="jx-gift" data-jx="gift" ${j.gift ? "disabled" : ""}>🎁 ${t("jam.gift")} <small>${j.gift ? t("jam.giftDone") : t("jam.giftD")}</small></button>
      <h4>${t("jam.shop")}</h4><p class="jm-note">${t("jam.shopD")}</p>${JL.PACKS.map(packCard).join("")}
      ${recent.length ? `<h4>${t("jam.replay")}</h4><div class="jx-chips">${recent.join("")}</div>` : ""}
      <h4>${t("jam.board")} <small>${t("jam.week", { n: data.week || 0 })}</small></h4><ol class="jx-top">${top || "<li><em>—</em></li>"}</ol>
      <p class="jm-note">${t("jam.note")}</p>`;
  }

  // ---------- play ----------
  const cellPx = () => {
    const root = $("jam"), avail = Math.min(root.clientWidth || 360, 470) - 26;
    return Math.max(34, Math.floor(Math.min(avail / stage.W, (window.innerHeight * 0.4) / stage.H, 78)));
  };
  function field(cell) {
    const vs = stage.vs.filter((v) => st.alive[v.id]).map((v) => {
      const w = v.o === "h" ? v.len : 1, h = v.o === "h" ? 1 : v.len;
      const cx = (v.x + w / 2) * cell, cy = (v.y + h / 2) * cell, free = JL.free(stage, st, v.id);
      return `<div class="jx-v ${free ? "" : "jx-blk"} ${hintId === v.id ? "jx-hint" : ""} ${blastMode ? "jx-bl" : ""}" data-id="${v.id}" style="width:${v.len * cell}px;height:${cell}px;left:${cx - (v.len * cell) / 2}px;top:${cy - cell / 2}px;transform:rotate(${ANG[v.dir]}deg)">${art(v.kind, v.len, JL.COLORS[v.color])}</div>`;
    }).join("");
    return `<div class="jx-field jx-th-${JL.THEMES[stage.theme]}" dir="ltr" style="width:${stage.W * cell}px;height:${stage.H * cell}px">${vs}</div>`;
  }
  function queue() {
    const n = st.crowd.length, show = st.crowd.slice(0, 44);
    return `<div class="jx-q"><div class="jx-qh"><b>👥 ${t("jam.queue")}</b><small>${t("jam.left", { n })}</small></div><div class="jx-dots" dir="ltr">${show.map((x, i) => `<i class="${i === 0 ? "f" : ""}" style="background:${JL.COLORS[x.c]}"></i>`).join("")}${n > 44 ? `<em>+${n - 44}</em>` : ""}</div></div>`;
  }
  function spots() {
    const total = JL.SLOTS + st.meta.extra;
    const cells = Array.from({ length: total }, (_, i) => {
      const p = st.park[i];
      if (!p) return `<div class="jx-sl"></div>`;
      const v = stage.vs[p.id];
      return `<div class="jx-sl on">${miniArt(v)}<span class="jx-seat"><i style="width:${Math.round(((v.seats - p.left) / v.seats) * 100)}%"></i></span></div>`;
    }).join("");
    return `<div class="jx-sp" dir="ltr">${cells}</div>`;
  }
  function tools() {
    const b = (k, ic, key, on) => `<button class="jx-tb ${on ? "on" : ""}" data-jx="${k}"><span>${ic}</span><small>${t("jam." + key)}</small><b>${have(key === "spot" ? "slot" : key === "shuf" ? "shuf" : key)}</b></button>`;
    return `<div class="jx-tools">${b("undo", "↩", "undo")}${b("hint", "💡", "hint")}${b("spot", "➕", "spot")}${b("blast", "💥", "blast", blastMode)}${b("shuf", "🔀", "shuf")}</div>`;
  }
  function overlay() {
    if (result) {
      const r = result;
      if (r.result === "won") return `<div class="jx-ov"><div class="jx-card"><h3>🎉 ${t("jam.won")}</h3><div class="jx-st">${stars(r.stars)}</div>${r.dates ? `<p class="jx-rw">${t("jam.dates", { n: fmtN(r.dates) })}</p>` : ""}<button class="jx-go" data-jx="next">▶ ${t("jam.nextStage")}</button><button class="jx-sec" data-jx="home">${t("jam.home")}</button></div></div>`;
      return `<div class="jx-ov"><div class="jx-card"><h3>😕 ${t("jam.lost")}</h3><button class="jx-go" data-jx="again">↻ ${t("jam.again")}</button><button class="jx-sec" data-jx="home">${t("jam.home")}</button></div></div>`;
    }
    if (st && JL.status(stage, st) === "lost") {
      const canU = have("undo") > 0 && st.hist.length, canS = have("slot") > 0 && st.meta.extra < JL.EXTRA_MAX;
      return `<div class="jx-ov"><div class="jx-card"><h3>😕 ${t("jam.lost")}</h3><p>${t("jam.lostD")}</p>
        ${canU ? `<button class="jx-sec" data-jx="undo">↩ ${t("jam.undo")} (${have("undo")})</button>` : ""}${canS ? `<button class="jx-sec" data-jx="spot">➕ ${t("jam.spot")} (${have("slot")})</button>` : ""}
        <button class="jx-go" data-jx="finish">↻ ${t("jam.again")}</button></div></div>`;
    }
    return "";
  }
  function play() {
    const cell = cellPx(), th = JL.THEMES[stage.theme];
    return `<div class="jx-bar"><button data-jx="leave">✕ ${t("jam.exit")}</button><div><b>${t("jam.stage", { n: stage.n })}</b><small>${t("jam.th." + th)}</small></div><span class="jx-hl">❤ ${data.jam.lives}${data.jam.bank ? "+" + data.jam.bank : ""}</span></div>
      ${queue()}<div class="jx-lab">${t("jam.spots")}</div>${spots()}<div class="jx-fw">${field(cell)}</div>
      ${blastMode ? `<p class="jx-tip">💥 ${t("jam.blastTip")}</p>` : ""}${tools()}${overlay()}`;
  }

  function render() {
    const root = $("jam");
    if (!root || root.classList.contains("hidden")) return;
    const head = `<header class="jm-head"><button class="jm-back" data-jx="close">‹ ${t("jm.back")}</button><b>🏜️ ${t("jam.t")}</b><button class="jm-back" data-jx="help">?</button></header>`;
    root.innerHTML = head + `<div class="jm-body">${view === "play" && stage ? play() : home()}</div>`;
    if (view === "home") startClock();
  }
  function startClock() {
    clearInterval(tick);
    tick = setInterval(() => {
      const el = $("jxClock");
      if (!el || !data || !data.jam) return clearInterval(tick);
      const left = data.jam.next - Date.now();
      if (left <= 0) { clearInterval(tick); load(); } else el.textContent = clock(left);
    }, 1000);
  }

  // ---------- actions ----------
  async function begin(n) {
    if (busy) return;
    busy = true;
    try {
      const r = await Pi.jamStart(n);
      apply(r);
      stage = JL.makeStage(r.n); st = JL.init(stage); moves = []; blastMode = false; hintId = null; result = null; fin = false; lock = false; view = "play";
    } catch (e) { G.toast(e.message); view = "home"; await load(); }
    busy = false;
    render();
  }
  async function finish() {
    if (fin) return;
    fin = true; lock = true;
    try {
      const r = await Pi.jamFinish(moves);
      apply(r); result = r;
      if (r.result === "won") { G.burst && G.burst(); setTimeout(() => Pi.maybeInterstitial && Pi.maybeInterstitial(), 1800); }
    } catch (e) { G.toast(e.message); fin = false; lock = false; }
    render();
  }
  function afterMove() {
    lock = false; hintId = null; blastMode = false;
    render();
    if (JL.status(stage, st) === "won") finish();
  }
  function onField(el) {
    if (lock || result || !st) return;
    const id = Number(el.dataset.id);
    if (blastMode) {
      if (have("blast") <= 0) return;
      lock = true; el.classList.add("jx-boom");
      moves.push("b" + id);
      setTimeout(() => { JL.blast(stage, st, id); afterMove(); }, 260);
      return;
    }
    const v = stage.vs[id], cell = cellPx();
    if (!JL.free(stage, st, id) || st.park.length >= JL.SLOTS + st.meta.extra) {
      el.classList.remove("jx-shake"); void el.offsetWidth; el.classList.add("jx-shake");
      if (navigator.vibrate) navigator.vibrate(40);
      if (st.park.length >= JL.SLOTS + st.meta.extra) return;
      return G.toast(t("jam.blocked"));
    }
    lock = true;
    const toEdge = JL.pathOf(v, stage.W, stage.H).length + v.len + 1;
    el.style.transition = "transform .32s cubic-bezier(.5,0,.9,.6)";
    el.style.transform = `rotate(${ANG[v.dir]}deg) translateX(${toEdge * cell}px)`;
    moves.push(id);
    setTimeout(() => { JL.tap(stage, st, id); afterMove(); }, 300);
  }
  async function buy(id) {
    try {
      const r = await Pi.buyJam(id);
      if (r && r.state) { G.S = r.state; G.render(); }
      G.toast(t("jam.bought"));
      await load();
    } catch (e) { if (e && e.message) G.toast(e.message); }
  }
  function toolAct(k) {
    if (lock || result || !st) return;
    const need = { undo: "undo", hint: "hint", spot: "slot", blast: "blast", shuf: "shuf" }[k];
    if (have(need) <= 0) { G.toast(t("jam.shop")); return leave(true); }
    if (k === "undo") { if (!JL.undo(stage, st).ok) return; moves.push("u"); }
    else if (k === "hint") { hintId = JL.hint(stage, st); moves.push("h"); setTimeout(() => { hintId = null; render(); }, 2600); }
    else if (k === "spot") { if (!JL.extraSlot(st).ok) return; moves.push("x"); }
    else if (k === "shuf") { JL.shuffle(stage, st); moves.push("s"); }
    else if (k === "blast") { blastMode = !blastMode; }
    render();
  }
  function leave(force) {
    if (!force && st && !result && !confirm(t("jam.exitAsk"))) return;
    view = "home"; stage = null; st = null; result = null; lock = false; blastMode = false;
    load();
  }

  async function act(b) {
    const a = b.dataset.jx;
    if (a === "close") { clearInterval(tick); view = "home"; stage = null; st = null; return $("jam").classList.add("hidden"); }
    if (a === "help") return alert([t("jam.h1"), t("jam.h2"), t("jam.h3")].join("\n\n"));
    if (view === "play") {
      if (a === "leave") return leave(false);
      if (["undo", "hint", "spot", "blast", "shuf"].includes(a)) return toolAct(a);
      if (a === "finish") return finish();
      if (a === "next") return begin(data.jam.cl + 1);
      if (a === "again") return begin(stage.n);
      if (a === "home") return leave(true);
      return;
    }
    if (!G.account) return G.toast(t("t.loginFirst"));
    if (busy) return;
    if (a === "play" || a === "replay") return begin(Number(b.dataset.n));
    busy = true; b.disabled = true;
    try {
      if (a === "gift") apply(await Pi.jamGift());
      else if (a === "ad") { const adId = await Pi.showRewardedAd(); if (!adId) throw new Error(t("e.k.adFail")); apply(await Pi.jamAd(adId)); }
      else if (a === "buy") { busy = false; await buy(b.dataset.x); b.disabled = false; return; }
      else if (a === "skip") {
        if (inv("skip") > 0) { if (confirm(t("jam.skipAsk", { n: data.jam.cl + 1 }))) apply(await Pi.jamSkip()); }
        else { busy = false; await buy("skip"); b.disabled = false; return; }
      }
    } catch (e) { G.toast(e.message); }
    busy = false; b.disabled = false;
    render();
  }
  $("jam").addEventListener("click", (e) => {
    const v = e.target.closest(".jx-v");
    if (v) return onField(v);
    const b = e.target.closest("[data-jx]");
    if (b) act(b);
  });
  $("jamOpen").addEventListener("click", () => {
    try { localStorage.setItem("oasis_seen_jam", "1"); } catch (e) {}
    $("jam").classList.remove("hidden"); view = "home"; render(); load();
  });
  document.addEventListener("langchange", render);
  window.addEventListener("resize", () => { if (view === "play") render(); });
})();
