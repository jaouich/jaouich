// 🏁 Desert Race – a stage-based rally. The server picks the rivals, runs the race (rally-logic.js) and decides the place;
// this page shows the garage, sends your choices and animates the checkpoint times it gets back.
(function () {
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => window.I18N.t(k, v);
  const RL = window.RallyLogic, G = window.OasisGame, Pi = window.PiBridge;
  if (!RL || !G) return;
  const fmtN = (n) => Num.fmt(n);
  const esc = (s) => String(s).replace(/[<>&"]/g, "");
  const TERR_E = { sand: "🏜️", rock: "🪨", dune: "⛰️" };
  const TERR_C = { sand: "#e8c27a", rock: "#a89a8c", dune: "#f0a45a" };
  let data = null, view = "home", busy = false, stageN = 0, tactic = "steady", nitro = -1, result = null, raf = 0, playing = false, tick = null;

  // ---------- data ----------
  async function load() {
    if (!G.account) return render();
    try { data = await Pi.rally(); } catch (e) { G.toast(e.message); }
    if (data && data.rally && (!stageN || stageN > data.rally.cl + 1)) stageN = data.rally.cl + 1;
    render();
  }
  function apply(r) {
    if (!r) return;
    data = Object.assign(data || {}, r);
    if (r.state) { G.S = r.state; G.render(); }
  }
  const R = () => data && data.rally;
  const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  const stars = (n) => "★".repeat(n) + "☆".repeat(3 - n);

  // ---------- home ----------
  const statBar = (i, v, veh) => {
    const maxed = v.s[i] >= RL.MAX_STAT, cost = RL.trainCost(v.s[i]);
    const key = RL.STATS[i];
    return `<div class="ry-stat"><span>${t("ry." + key)}</span>
      <div class="ry-bar"><i style="width:${v.s[i]}%"></i><b>${v.s[i]}</b></div>
      ${maxed ? `<em>${t("ry.max")}</em>` : `<button data-ry="train" data-i="${i}">${t("ry.train", { n: fmtN(cost) })}</button>${R().parts > 0 ? `<button class="part" data-ry="part" data-i="${i}">${t("ry.part")}</button>` : ""}`}</div>`;
  };
  function routeStrip(stg) {
    return `<div class="ry-route" dir="ltr">${stg.terr.map((x, i) => `<div style="background:${TERR_C[x]}"><span>${TERR_E[x]}</span><small>${t("ry.tr." + x)}</small></div>`).join("")}</div>`;
  }
  function vehCard(k) {
    const r = R(), o = RL.vehById(k), idx = r.veh.findIndex((x) => x.k === k), own = idx >= 0;
    const pk = RL.PACKS.find((p) => p.veh === k);
    if (own) return `<button class="ry-vb ${idx === r.act ? "on" : ""}" data-ry="select" data-i="${idx}"><i data-sp="veh:${o.id}" style="background:${o.color}">${o.e}</i><b>${t("ry.veh." + k)}</b><small>⚡ ${RL.vpower(r.veh[idx])}</small></button>`;
    return `<button class="ry-vb lock" data-ry="buy" data-x="${pk.id}"><i data-sp="veh:${o.id}" style="background:${o.color}">${o.e}</i><b>${t("ry.veh." + k)}</b><small>${pk.price}π</small></button>`;
  }
  function packCard(p) {
    const r = R(), isVeh = !!p.veh;
    if (isVeh && r.veh.some((x) => x.k === p.veh)) return "";
    const o = isVeh ? RL.vehById(p.veh) : null;
    const name = isVeh ? t("ry.p." + p.id) : t("ry.p." + p.id);
    const desc = isVeh ? `${t("ry.vd." + o.aff)}. ${t("ry.p.vehD")}` : p.parts ? t("ry.p.partsD") : t("ry.p." + p.id + "D");
    const own = p.nitro ? `🔥 ${r.nitro}` : p.parts ? `🔧 ${r.parts}` : p.fuel ? `⛽ ${r.bank}` : "";
    return `<div class="jx-pack"><span class="jx-pi">${p.price}π</span><div><b>${isVeh ? o.e + " " : ""}${name}</b><small>${desc}</small>${own ? `<small class="jx-own">${t("ry.have")}: ${own}</small>` : ""}</div>
      <button data-ry="buy" data-x="${p.id}">＋</button></div>`;
  }
  function home() {
    if (!G.account) return `<p class="jm-note">${t("t.loginFirst")}</p>`;
    if (!R()) return `<p class="jm-note">…</p>`;
    const r = R(), n = stageN || r.cl + 1, stg = RL.stage(n), v = r.veh[r.act], o = RL.vehById(v.k);
    const fuelTxt = r.fuel >= RL.FUEL_MAX ? t("ry.full") : t("ry.next", { t: `<b id="ryClock">${clock(r.next - Date.now())}</b>` });
    const tank = Array.from({ length: RL.FUEL_MAX }, (_, i) => `<i class="${i < r.fuel ? "on" : ""}">⛽</i>`).join("");
    const recent = [];
    for (let i = r.cl; i >= Math.max(1, r.cl - 29); i--) recent.push(`<button class="jx-chip" data-ry="stage" data-n="${i}"><b>${i}</b><small>${stars(Number(r.sr[i - 1] || 1))}</small></button>`);
    const top = (data.top || []).map((x, i) => `<li><span>${i + 1}</span><b>@${esc(x.username)}</b><em>${x.pts}</em></li>`).join("");
    const nitroChips = [-1, 0, 1, 2, 3, 4].map((i) => `<button class="${nitro === i ? "on" : ""}" data-ry="nitro" data-i="${i}">${i < 0 ? "—" : t("ry.cp", { n: i + 1 })}</button>`).join("");
    return `<div class="jx-hero"><div class="jx-hearts ry-tank">${tank}${r.bank ? `<b class="jx-bank">+${r.bank}</b>` : ""}</div><small>${fuelTxt}</small>
        ${data.adLeft > 0 && r.fuel < RL.FUEL_MAX ? `<button class="jx-ad" data-ry="ad">📺 ${t("ry.adFuel", { n: data.adLeft })}</button>` : ""}</div>
      <div class="ry-stagecard jx-th-${RL.THEMES[stg.theme]}"><div><b>${t("ry.stage", { n })}</b><small>${t("jam.th." + RL.THEMES[stg.theme])} · ${t("ry.rivals", { n: stg.level })}</small></div>${routeStrip(stg)}</div>
      <h4>${t("ry.tactic")}</h4>
      <div class="ry-tac">${RL.TACTICS.map((x) => `<button class="${x === tactic ? "on" : ""}" data-ry="tactic" data-x="${x}"><b>${t("ry.tc." + x)}</b><small>${t("ry.tc." + x + ".d")}</small></button>`).join("")}</div>
      <h4>🔥 ${t("ry.nitro")} <small>${r.nitro}</small></h4>
      <div class="ry-nit">${nitroChips}</div>
      <button class="jx-go" data-ry="race">🏁 ${t("ry.race", { n })}</button>
      <button class="jx-help" data-ry="help">❓ ${t("ry.how")}</button>
      <h4>🏠 ${t("ry.garage")} <small>${t("ry.parts", { n: r.parts })}</small></h4>
      <div class="ry-garage"><div class="ry-hd"><i data-sp="veh:${o.id}" style="background:${o.color}">${o.e}</i><div><b>${t("ry.veh." + v.k)}</b><small>${t("ry.vd." + o.aff)} · ⚡ ${t("ry.power")} ${RL.vpower(v)} · 🥇 ${v.w}/${v.r}</small></div></div>
        ${[0, 1, 2].map((i) => statBar(i, v)).join("")}</div>
      <div class="ry-vehs">${RL.VEHICLES.map((x) => vehCard(x.id)).join("")}</div>
      <button class="jx-gift" data-ry="gift" ${r.gift ? "disabled" : ""}>🎁 ${t("ry.gift")} <small>${r.gift ? t("ry.giftDone") : t("ry.giftD")}</small></button>
      <h4>${t("ry.shop")}</h4><p class="jm-note">${t("ry.shopD")}</p>${RL.PACKS.map(packCard).join("")}
      ${recent.length ? `<h4>${t("ry.replay")}</h4><div class="jx-chips">${recent.join("")}</div>` : ""}
      <h4>${t("ry.board")} <small>${t("ry.week", { n: data.week || 0 })}</small></h4><ol class="jx-top">${top || "<li><em>—</em></li>"}</ol>
      <p class="jm-note">${t("ry.note")}</p>`;
  }

  // ---------- the race ----------
  const nm = (x) => (x.me ? t("ry.you") : "@" + esc(x.bot || x.name));
  function raceView() {
    const r = result, stg = RL.stage(r.n);
    const lanes = r.race.map((x, i) => `<div class="ry-lane ${x.me ? "me" : ""}" data-i="${i}"><span class="ry-nm">${nm(x)}</span><div class="ry-car" id="ryc${i}"><i data-sp="veh:${x.k}">${RL.vehById(x.k).e}</i>${x.nitro >= 0 ? `<u>🔥</u>` : ""}</div></div>`).join("");
    const flags = stg.terr.map((x, i) => `<div style="background:${TERR_C[x]}"><span>${TERR_E[x]}</span>${r.race.find((q) => q.me).nitro === i ? "<u>🔥</u>" : ""}</div>`).join("");
    const rows = [...r.race].sort((a, b) => a.place - b.place).map((x) => `<div class="${x.me ? "db-me" : ""}"><span>${x.place}. ${nm(x)} ${RL.vehById(x.k).e}</span><b dir="ltr">${x.total.toFixed(2)}s</b></div>`).join("");
    const won = r.stars > 0;
    return `<div class="ry-trackwrap jx-th-${RL.THEMES[stg.theme]}"><div class="ry-ground" dir="ltr">${flags}</div><div class="ry-lanes" dir="ltr">${lanes}</div><div class="ry-go" id="ryGo">${t("ry.go")}</div></div>
      <div id="ryRes" class="ry-res ${playing ? "hidden" : ""}">
        <h3>${won ? "🎉 " + t("ry.won") : t("ry.place", { n: r.place })}</h3>
        <div class="jx-st">${won ? stars(r.stars) : ""}</div>
        <p class="ry-pl">${["🥇", "🥈", "🥉"][r.place - 1] || "#" + r.place} ${t("ry.place", { n: r.place })}</p>
        <p class="jx-rw">${t("ry.dates", { n: fmtN(r.dates) })}${r.first ? `<small> · ${t("ry.first")}</small>` : ""}</p>
        ${won ? "" : `<p class="jm-note">${t("ry.lost")}</p>`}
        <div class="jx-top ry-rows">${rows}</div>
        ${won && r.first ? `<button class="jx-go" data-ry="next">▶ ${t("ry.nextStage")}</button>` : `<button class="jx-go" data-ry="again">🏁 ${t("ry.again")}</button>`}
        <button class="jx-help" data-ry="home">${t("ry.home")}</button></div>`;
  }
  // position (0..1) of a racer at race time x
  function posAt(times, x) {
    let acc = 0;
    for (let i = 0; i < times.length; i++) {
      if (x < acc + times[i]) return (i + (x - acc) / times[i]) / times.length;
      acc += times[i];
    }
    return 1;
  }
  function animate() {
    cancelAnimationFrame(raf);
    const r = result, T = Math.max(...r.race.map((x) => x.total)), DUR = 11000;
    const start = performance.now(), cars = r.race.map((_, i) => $("ryc" + i));
    const go = $("ryGo");
    playing = true;
    const step = (now) => {
      const el = Math.min(1, (now - start) / DUR), x = el * T * 1.0;
      r.race.forEach((q, i) => {
        const p = posAt(q.t, x);
        if (cars[i]) cars[i].style.left = `calc(${p * 100}% - ${p * 34}px)`;
      });
      if (go && el > 0.08) go.style.opacity = "0";
      if (el < 1) raf = requestAnimationFrame(step);
      else { playing = false; const box = $("ryRes"); if (box) box.classList.remove("hidden"); if (r.stars > 0) G.burst && G.burst(); }
    };
    raf = requestAnimationFrame(step);
  }

  async function race(n) {
    if (busy) return;
    busy = true;
    try {
      const r = await Pi.rallyRace({ n, tactic, nitro });
      apply(r); result = r; view = "race"; nitro = -1; playing = true;
      if (r.first) stageN = R().cl + 1;
      render();
      if (r.stars > 0) setTimeout(() => Pi.maybeInterstitial && Pi.maybeInterstitial(), 13500);
    } catch (e) { G.toast(e.message); await load(); }
    busy = false;
  }

  // ---------- render ----------
  function render() {
    const el = $("rally");
    if (el.classList.contains("hidden")) return;
    el.innerHTML = `<header class="jm-head"><button class="jm-back" data-ry="${view === "race" ? "home" : "close"}">‹ ${t("jm.back")}</button><b>🏁 ${t("ry.t")}</b><button class="jm-back" data-ry="help">?</button></header>
      <div class="jm-body">${view === "race" && result ? raceView() : home()}</div>`;
    clearInterval(tick);
    if (view === "home" && R() && R().fuel < RL.FUEL_MAX) {
      tick = setInterval(() => {
        const c = $("ryClock"); if (!c) return clearInterval(tick);
        const ms = R().next - Date.now();
        if (ms <= 0) { clearInterval(tick); load(); } else c.textContent = clock(ms);
      }, 1000);
    }
    if (view === "race" && result && playing) animate();
  }

  async function buy(id) {
    try {
      const r = await Pi.buyRally(id);
      if (r && r.state) { G.S = r.state; G.render(); }
      G.toast(t("ry.bought"));
      await load();
    } catch (e) { if (e && e.message) G.toast(e.message); }
  }
  async function act(b) {
    const a = b.dataset.ry;
    if (a === "close") { clearInterval(tick); cancelAnimationFrame(raf); playing = false; view = "home"; return $("rally").classList.add("hidden"); }
    if (a === "help") return alert([t("ry.h1"), t("ry.h2"), t("ry.h3")].join("\n\n"));
    if (a === "home") { cancelAnimationFrame(raf); playing = false; view = "home"; result = null; return load(); }
    if (a === "tactic") { tactic = b.dataset.x; return render(); }
    if (a === "nitro") {
      const i = Number(b.dataset.i);
      if (i >= 0 && R().nitro < 1) { G.toast(t("e.rally.noNitro")); return; }
      nitro = i; return render();
    }
    if (a === "stage") { stageN = Number(b.dataset.n); render(); return $("rally").querySelector(".jm-body").scrollTo({ top: 0, behavior: "smooth" }); }
    if (!G.account) return G.toast(t("t.loginFirst"));
    if (a === "race") return race(stageN || R().cl + 1);
    if (a === "again") { result = null; view = "home"; return race(stageN || R().cl + 1); }
    if (a === "next") { cancelAnimationFrame(raf); playing = false; result = null; view = "home"; stageN = R().cl + 1; return load(); }
    if (busy) return;
    busy = true; b.disabled = true;
    try {
      if (a === "gift") apply(await Pi.rallyGift());
      else if (a === "ad") { const adId = await Pi.showRewardedAd(); if (!adId) throw new Error(t("e.k.adFail")); apply(await Pi.rallyAd(adId)); }
      else if (a === "train") apply(await Pi.rallyTrain(Number(b.dataset.i), false));
      else if (a === "part") apply(await Pi.rallyTrain(Number(b.dataset.i), true));
      else if (a === "select") apply(await Pi.rallySelect(Number(b.dataset.i)));
      else if (a === "buy") { busy = false; await buy(b.dataset.x); b.disabled = false; return; }
    } catch (e) { G.toast(e.message); }
    busy = false; b.disabled = false;
    render();
  }
  $("rally").addEventListener("click", (e) => {
    const b = e.target.closest("[data-ry]");
    if (b) act(b);
  });
  $("rallyOpen").addEventListener("click", () => {
    try { localStorage.setItem("oasis_seen_rally", "1"); } catch (e) {}
    $("rally").classList.remove("hidden"); view = "home"; result = null; render(); load();
  });
  document.addEventListener("langchange", render);
})();
