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
    ART.draw(ctx, { d, x: ART.CX + (laneF - 1) * ART.LS, lane: run ? run.lane : 1, skin: inv.skin, t: tClock, shield: !!(run && run.shield), magnet: !!(run && run.magnet), grace: run ? run.grace : 0, jh: run && run.air > 0 ? 70 * Math.sin(Math.PI * (1 - run.air / X.JUMP_T)) : 0, lean: (run ? (run.lane - laneF) * 0.16 : 0) - (run && run.air > 0 ? 0.06 : 0), speed: run ? run.speed : 7, run, over: !!(run && run.over) });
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

  // drawn icons (inline SVG) instead of emoji
  const sv = (d, fill, vb) => `<svg class="ex-ic" viewBox="${vb || "0 0 24 24"}" aria-hidden="true">${d.replace(/FILL/g, fill)}</svg>`;
  const IC = {
    heart: sv('<path d="M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.8-8 11-8 11z" fill="FILL" stroke="rgba(0,0,0,.35)" stroke-width="1"/><path d="M7 8.5c.6-1.4 2-1.9 3-1.4" stroke="rgba(255,255,255,.55)" stroke-width="1.4" fill="none" stroke-linecap="round"/>', "#ef3b4f"),
    heartOff: sv('<path d="M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.8-8 11-8 11z" fill="FILL" stroke="rgba(255,255,255,.25)" stroke-width="1"/>', "#3a2f45"),
    leaf: sv('<path d="M12 3c4 3 6 6 6 9a6 6 0 0 1-12 0c0-3 2-6 6-9z" fill="FILL"/><path d="M12 8v13" stroke="#14532d" stroke-width="1.4"/>', "#4ade80"),
    crate: sv('<rect x="3" y="6" width="18" height="14" rx="2" fill="FILL" stroke="#5e3a1a" stroke-width="1.4"/><path d="M3 11h18M9 6v14M15 6v14" stroke="#5e3a1a" stroke-width="1.2"/><path d="M5 6l3-3h8l3 3" fill="#d9a05a" stroke="#5e3a1a" stroke-width="1"/>', "#c98a44"),
    star: sv('<path d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5L2.5 9.3l6.6-.8z" fill="FILL" stroke="#b7791f" stroke-width="1"/>', "#ffd34d"),
    shield: sv('<path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z" fill="FILL" stroke="#0e5f8a" stroke-width="1.2"/><path d="M12 6v12" stroke="rgba(255,255,255,.6)" stroke-width="1.5"/>', "#4cc3ff"),
    target: sv('<circle cx="12" cy="12" r="9" fill="none" stroke="FILL" stroke-width="2.2"/><circle cx="12" cy="12" r="5" fill="none" stroke="FILL" stroke-width="2.2"/><circle cx="12" cy="12" r="1.8" fill="FILL"/>', "#ff6b6b"),
    trophy: sv('<path d="M7 3h10v5a5 5 0 0 1-10 0z" fill="FILL" stroke="#b7791f" stroke-width="1.2"/><path d="M7 5H3c0 4 2 5 4 5M17 5h4c0 4-2 5-4 5" fill="none" stroke="#b7791f" stroke-width="1.6"/><path d="M12 13v4M8 21h8M9 17h6" stroke="#b7791f" stroke-width="2" stroke-linecap="round"/>', "#ffd34d"),
    cart: sv('<path d="M2 4h3l2.5 11h11L21 7H6.5" fill="none" stroke="FILL" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="9" cy="19.5" r="1.8" fill="FILL"/><circle cx="17" cy="19.5" r="1.8" fill="FILL"/>', "#fff"),
    medal: sv('<path d="M8 2l4 7 4-7" fill="none" stroke="#ef3b4f" stroke-width="2.4"/><circle cx="12" cy="15" r="6.5" fill="FILL" stroke="#b7791f" stroke-width="1.4"/><path d="M12 11.5l1.1 2.3 2.5.3-1.8 1.7.5 2.5-2.3-1.2-2.3 1.2.5-2.5-1.8-1.7 2.5-.3z" fill="#fff6c8"/>', "#ffd34d"),
    gift: sv('<rect x="3" y="9" width="18" height="12" rx="1.5" fill="FILL"/><rect x="2" y="6" width="20" height="4" rx="1" fill="#f0a21b"/><path d="M12 6v15" stroke="#ef3b4f" stroke-width="3"/><path d="M12 6C9 1 5 3 7.5 6M12 6c3-5 7-3 4.5 0" fill="none" stroke="#ef3b4f" stroke-width="2"/>', "#ffcf5a"),
    ticket: sv('<path d="M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4z" fill="FILL" stroke="#b7791f" stroke-width="1.2"/><path d="M14 7v10" stroke="#b7791f" stroke-width="1.4" stroke-dasharray="2 2"/>', "#ffd34d"),
    play: sv('<path d="M7 4l13 8-13 8z" fill="FILL"/>', "currentColor"),
    check: sv('<circle cx="12" cy="12" r="10" fill="FILL"/><path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>', "#34c46a"),
    ruler: sv('<path d="M3 15l12-12 6 6-12 12z" fill="FILL" stroke="#6b4a1a" stroke-width="1.2"/><path d="M7 11l2 2M10 8l2 2M13 5l2 2" stroke="#6b4a1a" stroke-width="1.2"/>', "#e8c27a"),
    camel: sv('<path d="M3 18v-6l2-3 2 2 2-5 3 5h3l2-3 2 3v7h-2v-4h-2v4h-2v-4h-3v4H9v-4H7v4z" fill="FILL"/>', "#ffd34d"),
  };

  // ---------- screens ----------
  function hearts() { let s = ""; for (let i = 0; i < X.LIVES; i++) s += i < (run ? run.lives : X.LIVES) ? IC.heart : IC.heartOff; return s; }
  function hud() {
    const lr = liveRank();
    const key = run ? [run.lives, run.crates, run.score, run.shield, X.zoneAt(run.dist), lr.n].join("|") : "";
    if (key === hudKey) return; hudKey = key;
    const el = $("exHud"); if (!el || !run) return;
    el.innerHTML = `<span>${hearts()}</span><span>${IC.leaf} ${t("express.zone." + X.zoneAt(run.dist))}</span><span>${run.shield ? IC.shield + " " : ""}${IC.crate} ${run.crates}</span><span>${IC.star} ${run.score}</span>${lr.n ? `<span class="ex-lr">${IC.trophy} #${lr.n}</span>` : ""}`;
    const rv = $("exRival"); if (rv) rv.textContent = lr.next ? `▲ ${lr.next.name} · ${lr.next.pts - run.score}` : "";
  }
  // where this run would stand in this week's top list right now (uses the list fetched when the game opened)
  function liveRank() {
    const top = board && Array.isArray(board.top) ? board.top : null; if (!top || !run) return { n: 0 };
    const me = G && G.account && G.account.username, others = top.filter((r) => r.username !== me), mine = Math.max(run.score, board.week || 0);
    const ahead = others.filter((r) => r.pts > mine);
    const nx = others.filter((r) => r.pts > run.score).pop();
    return { n: ahead.length + 1, next: nx ? { name: String(nx.username).replace(/[<>&"]/g, "").slice(0, 14), pts: nx.pts } : null };
  }
  function resHtml() {
    if (!res) return `<small>${t("express.saving")}</small>`;
    if (res.err !== undefined) return `<small>${t("express.rankErr")}</small>`;
    const goal = res.newly ? `<p class="ex-best">${IC.target} +${res.newly * (board && board.daily ? board.daily.tk : 1)} ${IC.ticket}</p>` : "";
    return `<p>${IC.trophy} ${t("express.week")}: ${res.week} · #${res.rank}</p>${goal}`;
  }
  const GOAL = { crates: "express.g.crates", dist: "express.g.dist", score: "express.g.score", clean: "express.g.clean" };
  function dailyHtml() {
    const dl = board && board.daily;
    const goals = dl ? dl.goals : X.dailyOf(X.dayOf(Date.now())), tk = dl ? dl.tk : X.DAILY_TK;
    const rows = goals.map((g) => `<div class="ex-row"><span>${g.done ? IC.check : IC.target} ${t(GOAL[g.id], { n: g.n })}</span><span>+${tk} ${IC.ticket}</span></div>`).join("") + (dl || (G && G.account) ? "" : `<small>${t("express.needPi")}</small>`);
    return `<div class="ex-ov ex-shopv"><h2>${IC.target} ${t("express.daily")}</h2><div class="ex-list">${rows}</div><small>${t("express.dailynote")}</small><button class="ex-btn alt" data-ex="home">${t("jm.back")}</button></div>`;
  }
  function boardHtml() {
    if (!board) return `<div class="ex-ov"><h2>${IC.trophy} ${t("express.board")}</h2><small>${t(G && G.account ? "express.saving" : "express.needPi")}</small><button class="ex-btn alt" data-ex="home">${t("jm.back")}</button></div>`;
    const me = G && G.account && G.account.username;
    const rows = board.top.map((r, i) => `<div class="ex-row${r.username === me ? " me" : ""}"><span>${i + 1}. ${String(r.username).replace(/[<>&"]/g, "")}</span><span>${r.pts}</span></div>`).join("") || `<small>${t("express.empty")}</small>`;
    return `<div class="ex-ov ex-shopv"><h2>${IC.trophy} ${t("express.board")}</h2><p class="ex-best">${t("express.week")}: ${board.week}${board.rank ? " · #" + board.rank : ""}</p><div class="ex-list">${rows}</div><small>${t("express.boardnote")}</small><button class="ex-btn alt" data-ex="home">${t("jm.back")}</button></div>`;
  }
  function packName(pk) {
    const k = pk.tk ? t("express.p.tk", { n: pk.tk }) : pk.skin ? t("express.p.skin." + pk.skin) : t("express.p.up." + pk.up);
    return `${pk.e} ${k}`;
  }
  function shopHtml() {
    const rows = X.PACKS.map((pk) => {
      const own = (pk.skin && inv.skins.includes(pk.skin)) || (pk.up && inv.ups.includes(pk.up));
      const full = pk.tk && inv.tk + pk.tk > X.TK_MAX;
      const btn = own ? `<i>${IC.check}</i>` : `<button class="ex-buy" data-ex="buy" data-pack="${pk.id}"${full ? " disabled" : ""}>${pk.price} π</button>`;
      const eq = pk.skin && own ? `<button class="ex-buy alt" data-ex="equip" data-skin="${inv.skin === pk.skin ? "" : pk.skin}">${inv.skin === pk.skin ? t("express.worn") : t("express.wear")}</button>` : "";
      return `<div class="ex-row"><span>${packName(pk)}</span><span>${eq}${btn}</span></div>`;
    }).join("");
    return `<div class="ex-ov ex-shopv"><h2>${IC.cart} ${t("express.shop")}</h2><p class="ex-best">${IC.ticket} ${inv.tk}</p><div class="ex-list">${rows}</div><small>${t("express.shopnote")}</small><button class="ex-btn alt" data-ex="home">${t("jm.back")}</button></div>`;
  }
  function render() {
    const root = $("express");
    const head = `<header class="jm-head"><button class="jm-back" data-ex="close">‹ ${t("jm.back")}</button><b>${IC.camel} ${t("express.t")}</b><span class="jm-back" style="visibility:hidden">‹</span></header>`;
    let over = "";
    const st = G && G.account && G.account.starter && G.account.starter.available ? G.account.starter : null;
    const starter = st ? `<button class="ex-btn gift" data-ex="starter">${IC.gift} ${t("express.starter", { k: st.exTk || 0 })} · ${st.price} π</button>` : "";
    if (view === "home") over = `<div class="ex-ov ex-home"><h2>${IC.camel} ${t("express.t")}</h2><p>${t("express.how")}</p>${starter}<p class="ex-best">${IC.medal} ${t("express.best")}: ${best}</p><button class="ex-btn" data-ex="start">${IC.play} ${t("express.play")}</button><button class="ex-btn alt" data-ex="daily">${IC.target} ${t("express.daily")}</button><button class="ex-btn alt" data-ex="board">${IC.trophy} ${t("express.board")}</button><button class="ex-btn alt" data-ex="shop">${IC.cart} ${t("express.shop")}</button><small>${t("express.note")}</small></div>`;
    else if (view === "shop") over = shopHtml();
    else if (view === "daily") over = dailyHtml();
    else if (view === "board") over = boardHtml();
    else if (view === "over") over = `<div class="ex-ov"><h2>${t("express.over")}</h2><p class="ex-big">${IC.star} ${run.score}</p><p>${IC.ruler} ${Math.floor(run.dist)} · ${IC.crate} ${run.crates}</p><p class="ex-best">${IC.medal} ${t("express.best")}: ${best}${run.score >= best && run.score > 0 ? " · " + t("express.new") : ""}</p>${ranked ? resHtml() : `<small>${t("express.unranked")}</small>`}${inv.tk > 0 && run.conts < 3 ? `<button class="ex-btn" data-ex="cont">${IC.ticket} ${t("express.cont")} (${inv.tk})</button>` : ""}<button class="ex-btn" data-ex="start">↻ ${t("express.again")}</button><button class="ex-btn alt" data-ex="close">${t("jm.back")}</button></div>`;
    root.innerHTML = `${head}<div class="ex-hud" id="exHud"></div><div class="ex-rival" id="exRival"></div><div class="ex-stage"><div class="ex-box" id="exBox"><canvas id="exCv" width="${W * 2}" height="${H * 2}"></canvas>${view === "play" ? `<button class="ex-jump" id="exJump" type="button" aria-label="Jump"><svg viewBox="0 0 24 24" width="28" height="28"><path d="M12 4l7 8h-4v8H9v-8H5z" fill="#fff"/></svg></button>` : ""}${over}</div></div>`;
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
        if (e.type === "crate") { ART.fx("crate", px, ART.GY - 70); if (window.Joy) Joy.sfx("coin"); } else if (e.type === "hit") { ART.fx("hit", px, ART.GY - 60); if (window.Joy) Joy.sfx("error"); } else if (e.type === "shield") ART.fx("shield", px, ART.GY);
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
  function hop() { if (view === "play" && run && !run.over && X.jump(run)) { evs.push([ticks, "j"]); if (window.Joy) Joy.sfx("jump"); ART.fx("crate", ART.CX + (laneF - 1) * ART.LS, ART.GY - 10); } }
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
  let pd = null;
  $("express").addEventListener("pointerdown", (e) => {
    if (view !== "play") return;
    const box = $("exBox"); if (!box || !box.contains(e.target)) return;
    if (e.target.closest && e.target.closest("#exJump")) { hop(); e.preventDefault(); return; }
    const r = box.getBoundingClientRect(); pd = { x: e.clientX, y: e.clientY, left: e.clientX < r.left + r.width / 2 }; e.preventDefault();
  });
  $("express").addEventListener("pointerup", (e) => {
    if (!pd) return; const d = pd; pd = null; if (view !== "play") return;
    if (d.y - e.clientY > 36 && Math.abs(e.clientX - d.x) < 60) hop(); else steer(d.left ? -1 : 1);
  });
  document.addEventListener("keydown", (e) => {
    if ($("express").classList.contains("hidden")) return;
    if (e.key === "ArrowLeft" || e.key === "a") steer(-1); else if (e.key === "ArrowRight" || e.key === "d") steer(1); else if (e.key === "ArrowUp" || e.key === "w" || e.key === " ") { hop(); e.preventDefault(); }
  });
  $("expressOpen").addEventListener("click", () => {
    try { localStorage.setItem("oasis_seen_express", "1"); } catch (e) {}
    $("express").classList.remove("hidden"); view = "home"; run = null; render(); loadInv();
  });
  document.addEventListener("langchange", () => { if (!$("express").classList.contains("hidden")) render(); });
  window.addEventListener("resize", fit);
})();
