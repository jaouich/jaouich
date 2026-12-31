// 🐪 Camel Express: a pixel camel on a rail cart. Tap left or right to change rails, collect date crates, avoid rocks and cacti.
// Free to play. No rewards, no payments: your best score is kept on this phone only. Rules live in express-logic.js.
(function () {
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => window.I18N.t(k, v);
  const X = window.ExpressLogic;
  if (!X || !$("express")) return;
  const Pi = window.PiBridge, G = window.OasisGame;
  const W = 108, H = 192, PPU = 4, CAMEL_Y = 142, LANE_X = [30, 54, 78];
  const BEST_KEY = "oasis_express_best";
  let busyStart = false, board = null, ranked = false, ticks = 0, acc = 0, evs = [], res = null, inv = X.freeInv(), cv, ctx, run = null, raf = 0, last = 0, view = "home", best = 0, hudKey = "", seed = 1;
  try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch (e) {}

  // ---------- pixel art ----------
  const PAL = { ".": null, b: "#7a4a24", d: "#3d2411", c: "#f4dca0", y: "#f4c430", Y: "#c99a12", k: "#222", w: "#fff", g: "#8d8d8d", G: "#bdbdbd", s: "#5c5c5c", n: "#2f9e44", N: "#1f7a31", o: "#e8872e", O: "#a85a12", t: "#e0b36a" };
  const CAMEL = [
    "....bb....",
    "....bb....",
    "...bdbb...",
    "....bb....",
    "..bbbbbb..",
    ".bbcbbcbb.",
    ".bbccccbb.",
    ".bbbccbbb.",
    "yyyyyyyyyy",
    "yYyyyyyyYy",
    ".kk....kk.",
  ];
  const ROCK = [
    "...GGGg...",
    "..GGggggs.",
    ".GgggggggS".replace("S", "s"),
    "gggggggsss",
    ".sssssss..",
  ];
  const CACTUS = [
    "..n..",
    "n.nN.",
    "nnnN.",
    ".nnNn",
    "..nNn",
    "..nN.",
    "..nN.",
    "..NN.",
  ];
  const CRATE = [
    "tttttttt",
    "tOOOOOOt",
    "tOooooOt",
    "tOoOoOot".replace("t", "t"),
    "tOooooOt",
    "tOOOOOOt",
    "tttttttt",
  ];
  const PALM = [
    "..nn.nn..",
    ".nnnnnnn.",
    "nnnNnNnnn",
    ".nnNdNnn.",
    "...bd....",
    "...bd....",
    "...bd....",
    "...bd....",
  ];
  const DOME = [
    "...tt...",
    "..tttt..",
    ".tttttt.",
    "tttttttt",
    "tcctcctt",
    "tcctcctt",
    "tttddttt",
    "tttddttt",
  ];
  const SKIN = { gold: { b: "#d9a81e", d: "#7a5a00", c: "#fff2b0" }, night: { b: "#2b2f6b", d: "#14163a", c: "#9aa3ff" }, ruby: { b: "#9c1c30", d: "#4d0a15", c: "#ffb3c0" } };
  function spr(rows, x, y, flash, over) {
    for (let r = 0; r < rows.length; r++) for (let c = 0; c < rows[r].length; c++) {
      const ch = rows[r][c], col = (over && over[ch]) || PAL[ch]; if (!col) continue;
      ctx.fillStyle = flash ? "#fff" : col; ctx.fillRect(Math.round(x + c), Math.round(y + r), 1, 1);
    }
  }
  const rect = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const yOf = (worldD, d) => CAMEL_Y - (worldD - d) * PPU;
  const hash = (n) => { let h = Math.imul(n + 1, 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 13; return (h >>> 0) / 4294967296; };

  const SKY = { farm: ["#7ec8f0", "#bfe6fa"], oasis: ["#5fb0e8", "#a9dcf5"], town: ["#4a3a78", "#e08a4a"] };
  const SAND = { farm: "#e3b068", oasis: "#e8bd7a", town: "#d9985a" };
  function drawScene(d) {
    const z = X.zoneAt(d);
    // ground and sky strip at the very top
    rect(0, 0, W, H, SAND[z]);
    const sky = SKY[z];
    for (let i = 0; i < 4; i++) rect(0, i * 6, W, 6, i < 2 ? sky[0] : sky[1]);
    // side decorations scroll with the distance
    const base = Math.floor(d / 9) - 2;
    for (let j = base; j < base + 22; j++) {
      const wd = j * 9, y = yOf(wd, d); if (y < 4 || y > H + 10) continue;
      const zz = X.zoneAt(wd), r = hash(j);
      for (const side of [0, 1]) {
        const x = side ? 94 : 2, rr = hash(j * 2 + side);
        if (zz === "farm") {
          if (rr < 0.42) spr(PALM, x - (side ? 0 : 0), y - 8);
          else { rect(x, y - 4, 12, 6, "#6b8a2c"); for (let k = 0; k < 4; k++) rect(x + 1 + k * 3, y - 3 + (k % 2) * 2, 2, 2, "#2f9e44"); }
        } else if (zz === "oasis") {
          if (rr < 0.7) { rect(x - 1, y - 6, 14, 10, "#2d7fc9"); rect(x, y - 5, 12, 8, "#5fb6f0"); rect(x + 3 + (j % 3), y - 3, 2, 1, "#fff"); }
          else spr(PALM, x, y - 8);
        } else {
          if (rr < 0.6) spr(DOME, x + 1, y - 8); else spr(PALM, x, y - 8);
        }
      }
      void r;
    }
    // rails
    rect(18, 0, 72, H, "rgba(0,0,0,0)");
    for (let l = 0; l < 3; l++) {
      const cx = LANE_X[l];
      rect(cx - 7, 24, 14, H, "#c9954f");
      rect(cx - 6, 24, 2, H, "#6e6e78"); rect(cx + 4, 24, 2, H, "#6e6e78");
      const tie0 = Math.floor(d / 2) - 2;
      for (let k = tie0; k < tie0 + 40; k++) { const y = yOf(k * 2, d); if (y > 22 && y < H) rect(cx - 7, y, 14, 1, "#7a4a24"); }
    }
    // town at the very top in the town zone
    if (z === "town") {
      for (let i = 0; i < 6; i++) spr(DOME, 2 + i * 17, 14 + (i % 2) * 3);
    }
  }
  function drawRows(d) {
    const first = Math.max(0, Math.floor(d / X.GAP) - 4);
    for (let i = first; i < first + 20; i++) {
      const row = X.rowAt(run.seed, i), y = yOf(row.dist, d); if (y < 14 || y > H + 6) continue;
      for (const o of row.obs) { if (o.kind === "rock") spr(ROCK, LANE_X[o.lane] - 5, y - 4); else spr(CACTUS, LANE_X[o.lane] - 2, y - 8); }
      if (row.crate >= 0 && row.dist > d - 0.01) spr(CRATE, LANE_X[row.crate] - 4, y - 5);
    }
  }
  function draw() {
    const d = run ? run.dist : 0;
    drawScene(d);
    if (run) drawRows(d);
    // the camel (blinks while protected after a hit)
    const lane = run ? run.lane : 1;
    const x = run ? (run._x == null ? LANE_X[lane] : run._x) : LANE_X[1];
    if (!run || run.grace <= 0 || Math.floor(run.grace * 10) % 2 === 0) { spr(CAMEL, x - 5, CAMEL_Y - 10, false, SKIN[inv.skin]); if (run && run.shield) { ctx.strokeStyle = "#7fd6ff"; ctx.strokeRect(Math.round(x - 7) + .5, CAMEL_Y - 12 + .5, 14, 14); } }
  }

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
    if (view === "home") over = `<div class="ex-ov"><h2>🐪 ${t("express.t")}</h2><p>${t("express.how")}</p><p class="ex-best">🏅 ${t("express.best")}: ${best}</p><button class="ex-btn" data-ex="start">▶ ${t("express.play")}</button><button class="ex-btn alt" data-ex="daily">🎯 ${t("express.daily")}</button><button class="ex-btn alt" data-ex="board">🏆 ${t("express.board")}</button><button class="ex-btn alt" data-ex="shop">🛒 ${t("express.shop")}</button><small>${t("express.note")}</small></div>`;
    else if (view === "shop") over = shopHtml();
    else if (view === "daily") over = dailyHtml();
    else if (view === "board") over = boardHtml();
    else if (view === "over") over = `<div class="ex-ov"><h2>${t("express.over")}</h2><p class="ex-big">⭐ ${run.score}</p><p>📏 ${Math.floor(run.dist)} · 📦 ${run.crates}</p><p class="ex-best">🏅 ${t("express.best")}: ${best}${run.score >= best && run.score > 0 ? " · " + t("express.new") : ""}</p>${ranked ? resHtml() : `<small>${t("express.unranked")}</small>`}${inv.tk > 0 && run.conts < 3 ? `<button class="ex-btn" data-ex="cont">🎟️ ${t("express.cont")} (${inv.tk})</button>` : ""}<button class="ex-btn" data-ex="start">↻ ${t("express.again")}</button><button class="ex-btn alt" data-ex="close">${t("jm.back")}</button></div>`;
    root.innerHTML = `${head}<div class="ex-hud" id="exHud"></div><div class="ex-stage"><div class="ex-box" id="exBox"><canvas id="exCv" width="${W}" height="${H}"></canvas>${over}</div></div>`;
    cv = $("exCv"); ctx = cv.getContext("2d"); ctx.imageSmoothingEnabled = false;
    fit(); hudKey = ""; if (run) hud(); draw();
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
    while (acc >= X.TICK && !run.over) { X.step(run, X.TICK); ticks++; acc -= X.TICK; }
    if (run.over) acc = 0;
    // smooth lane change
    const tx = LANE_X[run.lane]; run._x = run._x == null ? tx : run._x + (tx - run._x) * Math.min(1, dt * 18);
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
    run = X.newRun(seed, opt); run._x = LANE_X[1]; view = "play"; render(); last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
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
