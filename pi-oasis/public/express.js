// 🐪 Camel Express: a camel on a rail cart in a shaded, animated desert scene. Tap left or right to change rails, collect date crates, avoid rocks and cacti.
// Free to play. No rewards, no payments: your best score is kept on this phone only. Rules live in express-logic.js.
(function () {
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => window.I18N.t(k, v);
  const X = window.ExpressLogic;
  if (!X || !$("express")) return;
  const Pi = window.PiBridge, G = window.OasisGame;
  const BEST_KEY = "oasis_express_best";
  let busyStart = false, board = null, ranked = false, ticks = 0, acc = 0, evs = [], res = null, inv = X.freeInv(), cv, ctx, run = null, raf = 0, last = 0, view = "home", best = 0, hudKey = "", seed = 1;
  try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch (e) {}

  // ---------- drawing (the art is in express-art.js) ----------
  const ART = window.ExpressArt, W = ART.CW, H = ART.CH;
  let laneF = 1, tClock = 0, idleD = 0, idleRaf = 0, idleLast = 0;
  function draw() {
    if (!ctx) return;
    const d = run ? run.dist : idleD;
    ART.draw(ctx, { d, x: ART.CX + (laneF - 1) * ART.LS, lane: run ? run.lane : 1, skin: inv.skin, t: tClock, shield: !!(run && run.shield), magnet: !!(run && run.magnet), grace: run ? run.grace : 0, lean: run ? (run.lane - laneF) * 0.16 : 0, speed: run ? run.speed : 7, run, over: !!(run && run.over) });
  }
  // a calm animated scene behind the menus
  function idleLoop(ts) {
    idleRaf = 0;
    if ($("express").classList.contains("hidden") || view === "play") return;
    const dt = Math.min(0.1, (ts - idleLast) / 1000 || 0); idleLast = ts;
    tClock += dt; idleD += dt * 6; laneF = 1; ART.update(dt); if (Math.random() < 0.5) ART.dust(ART.CX, 0);
    draw();
    idleRaf = requestAnimationFrame(idleLoop);
  }
  function startIdle() { if (idleRaf || view === "play") return; idleLast = performance.now(); idleRaf = requestAnimationFrame(idleLoop); }

  // ---------- screens ----------
  function hearts() { let s = ""; for (let i = 0; i < X.LIVES; i++) s += i < (run ? run.lives : X.LIVES) ? "❤️" : "🖤"; return s; }
  function hud() {
    const key = run ? [run.lives, run.crates, run.score, run.shield, X.zoneAt(run.dist)].join("|") : "";
    if (key === hudKey) return; hudKey = key;
    const el = $("exHud"); if (!el || !run) return;
    el.innerHTML = `<span>${hearts()}</span><span>🌴 ${t("express.zone." + X.zoneAt(run.dist))}</span><span>${run.shield ? "🛡️ " : ""}📦 ${run.crates}</span><span>⭐ ${run.score}</span>`;
  }
  function resHtml() {
    if (!res) return `<small>${t("express.saving")}</small>`;
    if (res.err !== undefined) return `<small>${t("express.rankErr")}</small>`;
    const goal = res.newly ? `<p class="ex-best">🎯 +${res.newly * (board && board.daily ? board.daily.tk : 1)} 🎟️</p>` : "";
    return `<p>🏆 ${t("express.week")}: ${res.week} · #${res.rank}</p>${goal}`;
  }
  const GOAL = { crates: "express.g.crates", dist: "express.g.dist", score: "express.g.score", clean: "express.g.clean" };
  function dailyHtml() {
    const dl = board && board.daily;
    const goals = dl ? dl.goals : X.dailyOf(X.dayOf(Date.now())), tk = dl ? dl.tk : X.DAILY_TK;
    const rows = goals.map((g) => `<div class="ex-row"><span>${g.done ? "✅" : "🎯"} ${t(GOAL[g.id], { n: g.n })}</span><span>+${tk} 🎟️</span></div>`).join("") + (dl || (G && G.account) ? "" : `<small>${t("express.needPi")}</small>`);
    return `<div class="ex-ov ex-shopv"><h2>🎯 ${t("express.daily")}</h2><div class="ex-list">${rows}</div><small>${t("express.dailynote")}</small><button class="ex-btn alt" data-ex="home">${t("jm.back")}</button></div>`;
  }
  function boardHtml() {
    if (!board) return `<div class="ex-ov"><h2>🏆 ${t("express.board")}</h2><small>${t(G && G.account ? "express.saving" : "express.needPi")}</small><button class="ex-btn alt" data-ex="home">${t("jm.back")}</button></div>`;
    const me = G && G.account && G.account.username;
    const rows = board.top.map((r, i) => `<div class="ex-row${r.username === me ? " me" : ""}"><span>${i + 1}. ${String(r.username).replace(/[<>&"]/g, "")}</span><span>${r.pts}</span></div>`).join("") || `<small>${t("express.empty")}</small>`;
    return `<div class="ex-ov ex-shopv"><h2>🏆 ${t("express.board")}</h2><p class="ex-best">${t("express.week")}: ${board.week}${board.rank ? " · #" + board.rank : ""}</p><div class="ex-list">${rows}</div><small>${t("express.boardnote")}</small><button class="ex-btn alt" data-ex="home">${t("jm.back")}</button></div>`;
  }
  function packName(pk) {
    const k = pk.tk ? t("express.p.tk", { n: pk.tk }) : pk.skin ? t("express.p.skin." + pk.skin) : t("express.p.up." + pk.up);
    return `${pk.e} ${k}`;
  }
  function shopHtml() {
    const rows = X.PACKS.map((pk) => {
      const own = (pk.skin && inv.skins.includes(pk.skin)) || (pk.up && inv.ups.includes(pk.up));
      const full = pk.tk && inv.tk + pk.tk > X.TK_MAX;
      const btn = own ? `<i>✅</i>` : `<button class="ex-buy" data-ex="buy" data-pack="${pk.id}"${full ? " disabled" : ""}>${pk.price} π</button>`;
      const eq = pk.skin && own ? `<button class="ex-buy alt" data-ex="equip" data-skin="${inv.skin === pk.skin ? "" : pk.skin}">${inv.skin === pk.skin ? t("express.worn") : t("express.wear")}</button>` : "";
      return `<div class="ex-row"><span>${packName(pk)}</span><span>${eq}${btn}</span></div>`;
    }).join("");
    return `<div class="ex-ov ex-shopv"><h2>🛒 ${t("express.shop")}</h2><p class="ex-best">🎟️ ${inv.tk}</p><div class="ex-list">${rows}</div><small>${t("express.shopnote")}</small><button class="ex-btn alt" data-ex="home">${t("jm.back")}</button></div>`;
  }
  function render() {
    const root = $("express");
    const head = `<header class="jm-head"><button class="jm-back" data-ex="close">‹ ${t("jm.back")}</button><b>🐪 ${t("express.t")}</b><span class="jm-back" style="visibility:hidden">‹</span></header>`;
    let over = "";
    const st = G && G.account && G.account.starter && G.account.starter.available ? G.account.starter : null;
    const starter = st ? `<button class="ex-btn gift" data-ex="starter">🎁 ${t("express.starter", { k: st.exTk || 0 })} · ${st.price} π</button>` : "";
    if (view === "home") over = `<div class="ex-ov"><h2>🐪 ${t("express.t")}</h2><p>${t("express.how")}</p>${starter}<p class="ex-best">🏅 ${t("express.best")}: ${best}</p><button class="ex-btn" data-ex="start">▶ ${t("express.play")}</button><button class="ex-btn alt" data-ex="daily">🎯 ${t("express.daily")}</button><button class="ex-btn alt" data-ex="board">🏆 ${t("express.board")}</button><button class="ex-btn alt" data-ex="shop">🛒 ${t("express.shop")}</button><small>${t("express.note")}</small></div>`;
    else if (view === "shop") over = shopHtml();
    else if (view === "daily") over = dailyHtml();
    else if (view === "board") over = boardHtml();
    else if (view === "over") over = `<div class="ex-ov"><h2>${t("express.over")}</h2><p class="ex-big">⭐ ${run.score}</p><p>📏 ${Math.floor(run.dist)} · 📦 ${run.crates}</p><p class="ex-best">🏅 ${t("express.best")}: ${best}${run.score >= best && run.score > 0 ? " · " + t("express.new") : ""}</p>${ranked ? resHtml() : `<small>${t("express.unranked")}</small>`}${inv.tk > 0 && run.conts < 3 ? `<button class="ex-btn" data-ex="cont">🎟️ ${t("express.cont")} (${inv.tk})</button>` : ""}<button class="ex-btn" data-ex="start">↻ ${t("express.again")}</button><button class="ex-btn alt" data-ex="close">${t("jm.back")}</button></div>`;
    root.innerHTML = `${head}<div class="ex-hud" id="exHud"></div><div class="ex-stage"><div class="ex-box" id="exBox"><canvas id="exCv" width="${W * 2}" height="${H * 2}"></canvas>${over}</div></div>`;
    cv = $("exCv"); ctx = cv.getContext("2d"); ctx.setTransform(2, 0, 0, 2, 0, 0);
    fit(); hudKey = ""; if (run) hud(); draw(); if (view !== "play") startIdle();
  }
  function fit() {
    const box = $("exBox"); if (!box) return;
    const availH = Math.max(240, window.innerHeight - 130), availW = Math.min(window.innerWidth - 16, 520);
    const scale = Math.min(availW / W, availH / H);
    box.style.width = Math.floor(W * scale) + "px"; box.style.height = Math.floor(H * scale) + "px";
  }

  // ---------- loop ----------
  function loop(ts) {
    if (view !== "play" || $("express").classList.contains("hidden")) return;
    const dt = Math.min(0.1, (ts - last) / 1000 || 0); last = ts;
    acc += dt;
    while (acc >= X.TICK && !run.over) {
      X.step(run, X.TICK); ticks++; acc -= X.TICK;
      for (const e of run.events) {
        const px = ART.CX + (laneF - 1) * ART.LS;
        if (e.type === "crate") ART.fx("crate", px, ART.GY - 70); else if (e.type === "hit") ART.fx("hit", px, ART.GY - 60); else if (e.type === "shield") ART.fx("shield", px, ART.GY);
      }
    }
    if (run.over) acc = 0;
    // smooth lane change, animation clock, dust
    laneF += (run.lane - laneF) * Math.min(1, dt * 14); tClock += dt; ART.update(dt); if (Math.random() < 0.6) ART.dust(ART.CX + (laneF - 1) * ART.LS, run.speed);
    draw(); hud();
    if (run.over) return finish();
    raf = requestAnimationFrame(loop);
  }
  async function start() {
    if (busyStart) return; busyStart = true;
    ranked = false; res = null; evs = []; ticks = 0; acc = 0;
    let opt = { shield: inv.ups.includes("shield"), magnet: inv.ups.includes("magnet") };
    seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) | 0;
    if (G && G.account && Pi && Pi.expressStart) {
      try { const r = await Pi.expressStart(); seed = r.seed | 0; opt = { shield: !!r.shield, magnet: !!r.magnet }; ranked = true; } catch (e) {}
    }
    busyStart = false;
    run = X.newRun(seed, opt); laneF = 1; view = "play"; render(); last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
  }
  async function finish() {
    if (run.score > best) { best = run.score; try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) {} }
    view = "over"; res = null; render();
    if (ranked) {
      try { res = await Pi.expressFinish(evs); if (res && res.ex) inv = X.norm(res.ex); } catch (e) { res = { err: (e && e.message) || "" }; }
      if (view === "over") render();
    }
  }
  function steer(dir) { if (view === "play" && run && !run.over) { X.move(run, dir); evs.push([ticks, dir < 0 ? "l" : "r"]); } }

  $("express").addEventListener("click", (e) => {
    const b = e.target.closest("[data-ex]"); if (!b) return;
    if (b.dataset.ex === "close") { cancelAnimationFrame(raf); view = "home"; run = null; $("express").classList.add("hidden"); }
    else if (b.dataset.ex === "start") start();
    else if (b.dataset.ex === "shop") { view = "shop"; render(); }
    else if (b.dataset.ex === "daily" || b.dataset.ex === "board") { view = b.dataset.ex; render(); loadInv(); }
    else if (b.dataset.ex === "home") { view = run && run.over ? "over" : "home"; render(); }
    else if (b.dataset.ex === "buy") buy(b.dataset.pack);
    else if (b.dataset.ex === "starter") buyStarter(b);
    else if (b.dataset.ex === "equip") equip(b.dataset.skin);
    else if (b.dataset.ex === "cont") cont();
  });
  async function loadInv() {
    if (!G || !G.account || !Pi || !Pi.express) return;
    try { const r = await Pi.express(); if (r && r.ex) inv = X.norm(r.ex); board = r; } catch (e) {}
    if ($("express") && !$("express").classList.contains("hidden") && view !== "play") render();
  }
  async function buy(id) {
    if (!G || !G.account) return G && G.toast(t("express.needPi"));
    try { await Pi.buyExpress(id); G.toast(t("express.bought")); await loadInv(); } catch (e) { if (e && e.message) G.toast(e.message); }
  }
  async function buyStarter(btn) {
    const st = G && G.account && G.account.starter; if (!st || !st.available) return;
    btn.disabled = true;
    try {
      await Pi.buyStarter(st.price); G.toast(t("starter.done"));
      try { const me = await Pi.me(); if (me && me.account) G.setAccount(me.account); } catch (e) {}
      await loadInv();
    } catch (e) { if (e && e.message) G.toast(e.message); }
    if (view === "home") render();
  }
  async function equip(skin) {
    try { const r = await Pi.expressEquip(skin); if (r && r.ex) inv = X.norm(r.ex); render(); } catch (e) { if (e && e.message) G.toast(e.message); }
  }
  async function cont() {
    if (!run || !run.over || inv.tk < 1) return;
    try {
      const r = await Pi.expressUse(); if (r && r.ex) inv = X.norm(r.ex);
      if (X.resume(run)) { evs.push([ticks, "c"]); view = "play"; render(); last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); }
    } catch (e) { if (e && e.message) G.toast(e.message); }
  }
  $("express").addEventListener("pointerdown", (e) => {
    if (view !== "play") return;
    const box = $("exBox"); if (!box || !box.contains(e.target)) return;
    const r = box.getBoundingClientRect(); steer(e.clientX < r.left + r.width / 2 ? -1 : 1); e.preventDefault();
  });
  document.addEventListener("keydown", (e) => {
    if ($("express").classList.contains("hidden")) return;
    if (e.key === "ArrowLeft" || e.key === "a") steer(-1); else if (e.key === "ArrowRight" || e.key === "d") steer(1);
  });
  $("expressOpen").addEventListener("click", () => {
    try { localStorage.setItem("oasis_seen_express", "1"); } catch (e) {}
    $("express").classList.remove("hidden"); view = "home"; run = null; render(); loadInv();
  });
  document.addEventListener("langchange", () => { if (!$("express").classList.contains("hidden")) render(); });
  window.addEventListener("resize", fit);
})();
