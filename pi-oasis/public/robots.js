// 🤖 Robot Invasion screen: shows the oasis defence, the next robot wave, the camps to raid and the Robot War ranking.
// All rules are decided by the server (robots-logic.js); this page only shows and sends the player's choices.
(function () {
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => window.I18N.t(k, v);
  const RL = window.RobotsLogic, G = window.OasisGame, Pi = window.PiBridge;
  if (!RL || !G) return;
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmtN = (n) => Number(n).toLocaleString("en-US");
  const ICON = { guard: "🪖", shooter: "🔫", tower: "🗼", drone: "🛸", mech: "🦾" };
  let open = false, V = null, MAP = null, ALLY = null, pick = null, top = null, busy = false, timer = 0, offset = 0, notes = [];

  const seen = (k) => { try { localStorage.setItem("oasis_seen_" + k, "1"); } catch (e) {} document.querySelectorAll(".hub-new[data-new=" + k + "]").forEach((x) => x.remove()); };
  async function load(act) {
    if (!G.account) { V = null; return render(); }
    try {
      const r = act ? await Pi.robotsAct(act) : await Pi.robots();
      V = r.robots; offset = r.now - Date.now();
      notes = [];
      const J = window.Joy, wins = (r.missed || []).filter((m) => m.ok).length;
      if (J && wins) { notes.push(J.say("win")); J.burst((r.missed || []).some((m) => m.boss && m.ok) ? "big" : "small"); } else if (J && (r.missed || []).some((m) => !m.ok && m.d)) notes.push(J.say("lose"));
      if (J && act && act.type === "collect" && r.res && r.res.got) { notes.push(J.say("work")); J.burst("small"); }
      (r.missed || []).forEach((m) => notes.push(m.ok ? t("rb.n.win", { d: fmtN(m.d) }) : m.d ? t("rb.n.lose", { d: fmtN(-m.d) }) : t("rb.n.safe")));
      if (r.res && act && act.type === "raid") { notes.push(r.res.win ? t("rb.n.rwin", { d: fmtN(r.res.d) }) : t("rb.n.rlose")); if (J) { if (r.res.win) J.burst("small"); notes.push(J.say(r.res.win ? "win" : "lose")); } }
      if (G.S && V) { G.S.dates = V.dates; G.render(); }
    } catch (e) { G.toast(e.message); }
    try { top = (await Pi.robotsTop()).top; } catch (e) {}
    try { MAP = await Pi.robotsMap(); } catch (e) {}
    try { ALLY = await Pi.robotsAlliances(); } catch (e) {}
    render();
  }
  const left = (at) => { const s = Math.max(0, Math.ceil((at - (Date.now() + offset)) / 1000)); return s >= 3600 ? Math.floor(s / 3600) + "h " + Math.floor((s % 3600) / 60) + "m" : Math.floor(s / 60) + "m " + (s % 60) + "s"; };
  // Oasis map: every player who plays Robot Invasion is a pin; the place comes from the name, so it never moves. Robot camps are fixed.
  const hash = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const spot = (name) => { const h = hash(name); return [20 + (h % 260), 20 + ((h >>> 9) % 260)]; };
  const CAMPXY = [[60, 60], [240, 70], [150, 40], [50, 230], [250, 230], [150, 150]];
  function mapHtml() {
    if (!MAP) return "";
    const pins = MAP.oases.map((o, i) => { const [x, y] = spot(o.name), r = Math.max(o.me ? 7 : 0, Math.min(11, 4 + Math.log10(1 + o.power) * 2)); return `<circle data-pin="${i}" cx="${x}" cy="${y}" r="${r}" fill="${o.me ? "#34d399" : "#ffd23f"}" stroke="#3a2400" stroke-width="1.5"/>`; }).join("");
    const camps = CAMPXY.map(([x, y], i) => `<text x="${x}" y="${y}" font-size="16" text-anchor="middle" data-camp="${i + 1}">🏕️</text>`).join("");
    const o = pick != null ? MAP.oases[pick] : null;
    return `<h4>🗺️ ${t("rb.map")}</h4><p class="jm-note">${t("rb.mapD")}</p>
      <svg class="rb-map" viewBox="0 0 300 300" role="img"><rect width="300" height="300" rx="14" fill="#2a1d0a"/><path d="M0 200 Q80 160 150 210 T300 180" stroke="#5b4320" stroke-width="2" fill="none"/>${camps}${pins}</svg>
      <p class="jm-note">${o ? `🌴 <b>${esc(o.name)}</b> · ${t("rb.power")} ${fmtN(o.power)} · 🏅 ${fmtN(o.rp)}${o.me ? " · " + t("rb.you") : ""}` : t("rb.mapTap", { r: MAP.rank })}</p>`;
  }
  function workHtml() {
    const W = V.work, now = Date.now() + offset, ready = V.jobs.some((j) => j.end <= now);
    const rows = V.jobs.map((j) => `<p class="jm-note">${ICON[j.id]} ${t("rb.work.row", { n: j.n, u: t("rb.u." + j.id) })} ${j.end <= now ? t("rb.work.ready") : cd(j.end)} · +${fmtN(j.pay)} 🌴</p>`).join("");
    const go = V.jobs.length < W.JOBS ? V.prices.filter((p) => V.u[p.id] > 0).map((p) => `<div class="ct-row"><i>${ICON[p.id]}</i><span><b>${t("rb.u." + p.id)} × ${V.u[p.id]}</b></span><em>${W.HOURS.map((h) => `<button class="btn small" data-rb="work" data-id="${p.id}" data-h="${h}">${t("rb.work.go", { n: 1, h })}</button>`).join(" ")}${V.stock && V.stock.engine > 0 ? ` <button class="btn small gold" data-rb="work" data-id="${p.id}" data-h="8" data-cv="1">${t("ec.convoy")}</button>` : ""}</em></div>`).join("") : "";
    return `<h4>⛏️ ${t("rb.work")}</h4><p class="jm-note">${t("rb.workD", { n: fmtN(W.DAY_MAX) })}</p>${rows}${ready ? `<button class="btn gold" data-rb="collect">${t("rb.work.collect")}</button>` : ""}${go}<p class="jm-note">${t("rb.work.left", { n: fmtN(V.workLeft) })}</p>`;
  }
  function marketHtml() {
    const M = V.market, max = Math.max(...M.hist), min = Math.min(...M.hist);
    const bars = M.hist.map((p, i) => `<rect x="${i * 20 + 2}" y="${40 - Math.round(36 * (p - min + 1) / (max - min + 1))}" width="16" height="${Math.round(36 * (p - min + 1) / (max - min + 1))}" rx="3" fill="${i === M.hist.length - 1 ? "#ffd23f" : "#6b4f1d"}"/>`).join("");
    return `<h4>📦 ${t("rb.mkt")}</h4><p class="jm-note">${t("rb.mktD", { s: Math.round(M.spread * 100) })}</p>
      <svg viewBox="0 0 160 42" class="rb-chart" role="img" style="width:100%;max-width:320px">${bars}</svg>
      <p class="jm-note">${t("rb.mkt.now", { p: M.price, t: cd(M.next) })}</p><p class="jm-note">${t("rb.mkt.hold", { n: M.hold, m: M.holdMax, b: M.buyLeft })}</p>
      <button class="btn small gold" data-rb="scrapBuy">${t("rb.mkt.buy")}</button> ${M.hold ? `<button class="btn small" data-rb="scrapSell" data-n="${M.hold}">${t("rb.mkt.sell")}</button>` : ""}`;
  }
  function goalHtml() {
    const g = V.goal; if (!g) return "";
    const w = Math.min(g.n, g.w), pct = Math.round(100 * w / g.n);
    return `<div class="ct-row"><i>🎯</i><span><b>${t("rb.goal", { n: g.n })}</b><small>${w}/${g.n} · +${fmtN(g.d)} 🌴</small><i style="display:block;height:6px;border-radius:3px;background:#6b4f1d"><i style="display:block;height:6px;border-radius:3px;width:${pct}%;background:#ffd23f"></i></i></span><em>${g.c ? "✅" : g.w >= g.n ? `<button class="btn small gold" data-rb="goal">${t("rb.goal.claim")}</button>` : ""}</em></div>`;
  }
  const TAGS = { r: "🎖️", b: "🐲", f: "🌾", t: "🏪" };
  const tagHtml = (x) => (x.tags ? ` <span title="${[...x.tags].map((c) => t("rb.tag." + c)).join(", ")}">${[...x.tags].map((c) => TAGS[c] || "").join("")}</span>` : "");
  function allyHtml() {
    if (!ALLY) return "";
    const mine = ALLY.mine ? `<p class="jm-note">${t("rb.ally.in", { n: esc(ALLY.mine.emoji + " " + ALLY.mine.name), b: ALLY.bonus, m: ALLY.max })}</p>` : `<p class="jm-note">${t("rb.ally.none", { m: ALLY.max })}</p>`;
    return `<h4>🤝 ${t("rb.ally")}</h4><p class="jm-note">${t("rb.allyD", { m: ALLY.max })}</p>${mine}` + (ALLY.top.length ? ALLY.top.map((x, i) => `<div class="ct-row"><i>${i + 1}</i><span><b>${esc(x.emoji + " " + x.name)}</b><small>${t("rb.power")} ${fmtN(x.power)} · ${x.members} 👥</small></span><em dir="ltr">${fmtN(x.rp)} 🏅</em></div>`).join("") : `<p class="jm-note">${t("rb.top0")}</p>`);
  }
  const cd = (at) => `<span data-cd="${at}">${left(at)}</span>`;
  function tick() { const el = $("robots"); if (!open || el.classList.contains("hidden")) return; el.querySelectorAll("[data-cd]").forEach((x) => { x.textContent = left(Number(x.dataset.cd)); }); }
  function advice() {
    if (!V) return "";
    if (V.units === 0) return t("rb.tip.none");
    if (V.power < V.wave.power) return t("rb.tip.low", { n: V.wave.power - V.power });
    if (!V.raidAt) return t("rb.tip.raid");
    return t("rb.tip.ok");
  }
  function render() {
    const el = $("robots");
    if (!open || el.classList.contains("hidden")) return;
    let body;
    if (!G.account) body = `<p class="jm-note">${t("t.loginFirst")}</p>`;
    else if (!V) body = `<p class="jm-note">…</p>`;
    else {
      body = `<p class="jm-note">${t("rb.how")}</p>
        <div class="rb-stats"><span>🛡️ <b data-count="${V.power}" data-ck="rb.power">${fmtN(V.power)}</b><small>${t("rb.power")}</small></span><span>🤖 <b>${fmtN(V.wave.power)}</b><small>${t("rb.next", { t: cd(V.wave.at) })}</small></span><span>🏅 <b data-count="${V.rp}" data-ck="rb.rp">${fmtN(V.rp)}</b><small>${t("rb.rp")}</small></span></div>
        ${V.rush ? `<p class="jm-note rb-tip">🔥 ${t("rb.rush")}</p>` : ""}${goalHtml()}
        ${V.wave.boss ? `<p class="jm-note">${t("rb.boss")}</p>` : ""}${V.streak ? `<p class="jm-note">${t("rb.streak", { n: V.streak, p: Math.round(Math.min(5, V.streak) * 10) })}</p>` : ""}
        ${V.shield ? `<p class="jm-note">🛡️ ${t("rb.shield", { t: cd(V.shield) })}</p>` : ""}
        <p class="jm-note rb-tip">💡 ${advice()}</p>
        ${notes.map((x) => `<p class="jm-note">${x}</p>`).join("")}
        ${mapHtml()}<h4>🏗️ ${t("rb.bld")}</h4><p class="jm-note">${t("rb.bldD")}</p>${V.q ? `<p class="jm-note">⏳ ${t("rb.bld." + V.q.id)} → ${cd(V.q.end)}</p>` : ""}` + V.bld.map((x) => `<div class="ct-row"><i>${{ wall: "🧱", hosp: "🏥", work: "🔧" }[x.id]}</i><span><b>${t("rb.bld." + x.id)} · ${t("rb.lv", { n: x.lv, m: x.max })}</b><small>${t("rb.bld." + x.id + ".d")}</small></span><em>${x.lv >= x.max ? "✅" : `<button class="btn small gold" data-rb="upgrade" data-id="${x.id}" ${V.q ? "disabled" : ""}>${fmtN(x.cost)} 🌴${x.steel ? " + " + x.steel + " ⚙️" : ""} · ${Math.max(1, Math.round(x.secs / 60))}m</button>`}</em></div>`).join("") + `<h4>🪖 ${t("rb.units")}</h4>` +
        V.prices.map((p) => `<div class="ct-row"><i>${ICON[p.id]}</i><span><b>${t("rb.u." + p.id)} × ${V.u[p.id]}</b><small>+${p.def} ${t("rb.power")} · ${fmtN(p.cost)} 🌴${p.need ? " + " + Object.keys(p.need).map((g) => p.need[g] + " " + ({ steel: "⚙️", engine: "🔧", grain: "🌾" }[g])).join(" ") : ""}</small></span><em><button class="btn small gold" data-rb="build" data-id="${p.id}">${t("rb.build")}</button> ${V.u[p.id] ? `<button class="btn small" data-rb="sell" data-id="${p.id}">${t("rb.sell", { d: fmtN(p.sell) })}</button>` : ""}</em></div>`).join("") +
        `<div id="ecoBox"></div>` + workHtml() + marketHtml() +
        `<h4>🏕️ ${t("rb.camps")}</h4><p class="jm-note">${t("rb.campsD", { n: fmtN(V.lootLeft) })}</p>` +
        V.camps.map((c) => `<div class="ct-row"><i>🏕️</i><span><b>${t("rb.camp", { k: c.k })}</b><small>${t("rb.power")} ${fmtN(c.power)} · +${fmtN(c.loot)} 🌴</small></span><em><button class="btn small gold" data-rb="raid" data-k="${c.k}" ${V.raidAt ? "disabled" : ""}>${V.raidAt ? cd(V.raidAt) : t("rb.raid")}</button></em></div>`).join("") +
        `<h4>📜 ${t("rb.log")}</h4>` + (V.log.length ? V.log.map((e) => `<p class="jm-note">${e.k === "r" ? "🏕️" : "🤖"} ${e.ok ? "✅" : "❌"} ${e.d ? (e.d > 0 ? "+" : "") + fmtN(e.d) + " 🌴" : ""} ${e.p ? "· " + (e.p > 0 ? "+" : "") + e.p + " 🏅" : ""}</p>`).join("") : `<p class="jm-note">${t("rb.log0")}</p>`) +
        allyHtml() + `<h4>🏆 ${t("rb.top")}</h4><p class="jm-note">${t("rb.topD")}</p>` + ((top || []).length ? top.map((x, i) => `<div class="ct-row"><i>${i + 1}</i><span><b>${esc(x.name)}${tagHtml(x)}</b><small>${t("rb.power")} ${fmtN(x.power)}</small></span><em dir="ltr">${fmtN(x.rp)} 🏅</em></div>`).join("") : `<p class="jm-note">${t("rb.top0")}</p>`) +
        `<p class="jm-note">${t("rb.tags")}</p><p class="jm-note">${t("rb.fair")}</p>`;
    }
    const old = el.querySelector(".jm-body"), sc = old ? old.scrollTop : 0;
    el.innerHTML = `<header class="jm-head"><button class="jm-back" data-rb="close">‹ ${t("jm.back")}</button><b>🤖 ${t("rb.t")}</b><span></span></header><div class="jm-body">${body}</div>`;
    if (sc) el.querySelector(".jm-body").scrollTop = sc;
    if (window.RobotsEco) window.RobotsEco.mount(el.querySelector("#ecoBox"));
    if (window.Joy) window.Joy.countUp(el);
  }
  document.addEventListener("click", (e) => { const c = e.target.closest ? e.target.closest("[data-pin]") : null; if (c && $("robots").contains(c)) { pick = Number(c.dataset.pin); render(); } });
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-rb]"); if (!b || !$("robots").contains(b) || busy) return;
    const a = b.dataset.rb;
    if (a === "close") { open = false; clearInterval(timer); $("robots").classList.add("hidden"); return; }
    busy = true;
    try {
      if (a === "upgrade") await load({ type: "upgrade", id: b.dataset.id });
      else if (a === "build") await load({ type: "build", id: b.dataset.id, n: 1 });
      else if (a === "sell") await load({ type: "sell", id: b.dataset.id, n: 1 });
      else if (a === "work") await load({ type: "work", id: b.dataset.id, n: 1, hours: Number(b.dataset.h), convoy: !!b.dataset.cv });
      else if (a === "collect") await load({ type: "collect" });
      else if (a === "goal") { await load({ type: "goal" }); if (window.Joy) { window.Joy.burst("big"); notes.push(window.Joy.say("chest")); render(); } }
      else if (a === "scrapBuy") await load({ type: "scrapBuy", n: 10 });
      else if (a === "scrapSell") await load({ type: "scrapSell", n: Number(b.dataset.n) });
      else if (a === "raid") await load({ type: "raid", k: Number(b.dataset.k) });
    } finally { busy = false; }
  });
  window.RobotsScreen = { get V() { return V; }, act: (a) => load(a), reload: () => load(), left };
  $("robotsOpen").addEventListener("click", () => { seen("robots"); open = true; notes = []; $("robots").classList.remove("hidden"); render(); load(); clearInterval(timer); timer = setInterval(tick, 1000); });
  document.addEventListener("langchange", render);
})();
