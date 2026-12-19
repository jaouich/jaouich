// 🦊 Jerry the helper: today's plan built from the player's own state, answers to common questions (fixed texts, 3 languages),
// and the optional Jerry Assistant (5 Pi / 30 days): chores only, it never adds weekly-ranking points.
(function () {
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => window.I18N.t(k, v);
  const G = window.OasisGame, Pi = window.PiBridge, L = window.OasisLogic;
  if (!G || !L) return;
  const fmtN = (n) => Number(n).toLocaleString("en-US");
  let open = false, SU = null, RV = null, F = null, A = null, D = null, busy = false, msg = "", offset = 0, timer = 0;
  async function load() {
    if (!G.account) { A = null; return render(); }
    try { A = await Pi.assist(); } catch (e) { G.toast(e.message); }
    try { D = await Pi.dplan(); offset = D.now - Date.now(); } catch (e) {}
    try { F = await Pi.fm(); } catch (e) {}
    try { SU = await Pi.surprise(); } catch (e) {}
    try { RV = (await Pi.robots()).robots; } catch (e) {}
    render();
  }
  const left = (at) => { const s = Math.max(0, Math.ceil((at - (Date.now() + offset)) / 1000)); return s >= 3600 ? Math.floor(s / 3600) + "h " + Math.floor((s % 3600) / 60) + "m" : Math.floor(s / 60) + "m " + (s % 60) + "s"; };
  const cd = (at) => `<span data-cd="${at}">${left(at)}</span>`;
  function dailyCard() {
    if (!D) return "";
    const n = D.tasks.filter((x) => x.done).length, all = n === D.tasks.length;
    return `<h4>🗓️ ${t("dp.t")} <small>${n}/${D.tasks.length}</small></h4><p class="jm-note">${t("dp.d", { t: cd(D.resetAt) })}</p>
      <div class="gd-bar"><i style="width:${Math.round((n / D.tasks.length) * 100)}%"></i></div>` +
      D.tasks.map((x) => `<div class="ct-row"><i>${x.done ? "✅" : "⬜"}</i><span><b>${t("dp." + x.id)}</b>${x.at && !x.done ? `<small>⏱️ ${cd(x.at)}</small>` : ""}</span><em>${x.done ? "" : `<button class="btn small gold" data-gd="go" data-go="${x.go}">${t("dp.go")}</button>`}</em></div>`).join("") +
      `<p><button class="btn gold" data-gd="chest" ${all && !D.claimed ? "" : "disabled"}>🎁 ${D.claimed ? t("dp.claimed") : t("dp.chest", { n: fmtN(D.reward) })}</button></p>`;
  }
  function friendsCard() {
    if (!F) return "";
    const link = G.refLink ? G.refLink() : "";
    return `<h4>🤝 ${t("fm.t")} <small>${F.friends} 👥</small></h4><p class="jm-note">${t("fm.d")}</p>` + F.steps.map((x) => `<div class="ct-row"><i>${x.done ? "✅" : x.open ? "🎁" : "🔒"}</i><span><b>${t("fm.step", { n: x.n })}</b><small>+${fmtN(x.dates)} 🌴${Object.keys(x.u || {}).map((k) => " · " + x.u[k] + "× " + t("rb.u." + k)).join("")}${x.tag ? " · 🏷️ " + t("fm.tag") : ""}</small></span><em>${x.done ? "" : `<button class="btn small gold" data-gd="fm" data-n="${x.n}" ${x.open ? "" : "disabled"}>${x.open ? t("fm.claim") : F.friends + "/" + x.n}</button>`}</em></div>`).join("") +
      (F.tag ? `<p class="jm-note">🏷️ ${t("fm.tagOn")}</p>` : "") + `<p class="jm-note">${t("fm.fair")}</p>` + (link ? `<button class="btn" data-gd="fmcopy">📋 ${t("fm.copy")}</button>` : "");
  }
  // "Do this next": the three most useful things right now, best first, each with a button
  function next() {
    const S = G.S, now = G.now(), out = [];
    if (!S) return out;
    if ((S.stakes || []).some((x) => x.end <= now)) out.push({ k: "stake", go: "" });
    if (SU && SU.ready) out.push({ k: "surprise", act: "surprise" });
    if (S.lastDaily !== L.dayId(now)) out.push({ k: "daily", go: "" });
    if (RV) {
      if (RV.power < RV.wave.power) out.push({ k: "low", go: "robots", a: fmtN(RV.power), b: fmtN(RV.wave.power) });
      if ((RV.jobs || []).some((j) => j.end <= now)) out.push({ k: "collect", go: "robots" });
      if (!RV.raidAt) out.push({ k: "raid", go: "robots" });
    }
    if (F && F.steps.some((x) => x.open)) out.push({ k: "fm", act: "fmopen" });
    if (D && !D.claimed && D.tasks.every((x) => x.done)) out.push({ k: "chest", act: "chest" });
    return out;
  }
  function nextCard() {
    const n = next().slice(0, 3);
    return `<h4>🎯 ${t("gd.next")}</h4>` + (n.length ? n.map((x) => `<div class="ct-row"><i>👉</i><span><b>${t("gd.nx." + x.k, x)}</b></span><em>${x.act ? `<button class="btn small gold" data-gd="${x.act}">OK</button>` : x.go ? `<button class="btn small gold" data-gd="go" data-go="${x.go}">${t("dp.go")}</button>` : ""}</em></div>`).join("") : `<p class="jm-note">🎉 ${t("gd.nx.ok")}</p>`);
  }
  function surpriseCard() {
    if (!SU) return "";
    return `<h4>🎁 ${t("jy.sur.t")}</h4><p class="jm-note">${t("jy.sur.d")}</p>` + (SU.ready ? `<p><button class="btn gold" data-gd="surprise">${t("jy.sur.open")}</button></p>` : `<p class="jm-note">${t("jy.sur.done")}</p>`) + `<p><button class="btn small" data-gd="sound">${window.Joy && window.Joy.soundOn() ? t("jy.soundOn") : t("jy.soundOff")}</button></p>`;
  }
  function plan() {
    const S = G.S, now = G.now(), tips = [];
    if (!S) return tips;
    if (S.lastDaily !== L.dayId(now)) tips.push(t("gd.tip.daily"));
    if ((S.stakes || []).some((x) => x.end <= now)) tips.push(t("gd.tip.claim"));
    else if ((S.stakes || []).length < L.stakeSlots(S, 0) && S.dates >= L.C.MIN_STAKE) tips.push(t("gd.tip.stake"));
    if (S.palm && L.palmEnergy(S.palm, now) >= L.P.maxEnergy(S.palm.lv, S.palm.ec) * 0.9) tips.push(t("gd.tip.palm"));
    tips.push(t("gd.tip.robots"));
    return tips;
  }
  const until = (ts) => new Date(ts).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  function assistCard() {
    if (!A) return "";
    const U = A.units, on = A.until > 0;
    let h = `<h4>🤖 ${t("as.title")}</h4><p class="jm-note">${t("as.d", { p: A.price, d: A.days })}</p><p class="jm-note">${t("as.fair")}</p>`;
    if (on) {
      h += `<p class="jm-note">✅ ${t("as.active", { d: until(A.until) })}</p>
        <label class="jm-note"><input type="checkbox" id="asAuto" ${A.auto ? "checked" : ""}> ${t("as.auto")}</label>
        <label class="jm-note"><input type="checkbox" id="asClaim" ${A.claim ? "checked" : ""}> ${t("as.claim")}</label>
        <label class="jm-note"><input type="checkbox" id="asChores" ${A.chores ? "checked" : ""}> ${t("as.chores")}</label>
        <label class="jm-note"><input type="checkbox" id="asWork" ${A.work ? "checked" : ""}> ${t("as.work")}</label>
        <label class="jm-note"><input type="checkbox" id="asSell" ${A.sell.on ? "checked" : ""}> ${t("as.sell")}</label>
        <label class="jm-note"><input type="checkbox" id="asFeed" ${A.sell.feed ? "checked" : ""}> ${t("as.feed")}</label>
        <p class="jm-note">${t("as.keep")}</p>
        <div class="rb-stats">${["grain", "steel", "engine"].map((k) => `<span><input id="asK_${k}" type="number" inputmode="numeric" min="0" value="${A.sell.keep[k]}" style="width:70px"><small>${t("ec.g." + k)}</small></span>`).join("")}<span><input id="asRes" type="number" inputmode="numeric" min="0" value="${A.sell.reserve}" style="width:80px"><small>${t("as.reserve")}</small></span></div>
        <p class="jm-note">${t("as.scrap")}</p>
        <div class="rb-stats"><span><input id="asScB" type="number" inputmode="numeric" min="0" max="100" value="${A.scrap.buy}" style="width:60px"><small>${t("as.scBuy")}</small></span><span><input id="asScS" type="number" inputmode="numeric" min="0" max="300" value="${A.scrap.sell}" style="width:60px"><small>${t("as.scSell")}</small></span></div>
        <p class="jm-note">${t("as.restake")}</p>
        <div class="rb-stats"><span><select id="asStO"><option value="">—</option>${["h1", "d1", "w1"].map((o) => `<option value="${o}" ${A.stake.opt === o ? "selected" : ""}>${o}</option>`).join("")}</select><small>${t("as.stOpt")}</small></span><span><input id="asStA" type="number" inputmode="numeric" min="0" value="${A.stake.amt}" style="width:90px"><small>${t("as.stAmt")}</small></span></div>
        <p class="jm-note">${t("as.targets")}</p>
        <div class="rb-stats">${["guard", "shooter", "tower"].map((k) => `<span><input id="asU_${k}" type="number" inputmode="numeric" min="0" max="300" value="${U[k]}" style="width:70px"><small>${t("rb.u." + k)}</small></span>`).join("")}</div>
        <p><button class="btn small gold" data-gd="save">${t("as.save")}</button> <button class="btn small" data-gd="run">${t("as.run")}</button></p>`;
      if (A.log && A.log.length) h += `<h4>📰 ${t("as.report")}</h4>` + A.log.slice(0, 5).map((e) => `<p class="jm-note">${new Date(e.at).toLocaleString()} · +${fmtN(Math.max(0, e.dates))} 🌴 · ${t("as.rep", { c: e.claimed, l: e.listed, b: e.bought, s: e.sent })}</p>`).join("");
      if (A.last) h += `<p class="jm-note">${t("as.last", { c: A.last.claimed, b: A.last.built, d: new Date(A.last.at).toLocaleString() })}</p>`;
    }
    if (!on || A.until - A.now < 60 * 86400000) h += `<p><button class="btn small gold" data-gd="buy">${t(on ? "as.more" : "as.buy", { p: A.price })}</button></p>`;
    return h;
  }
  function render() {
    const el = $("guide");
    if (!open || el.classList.contains("hidden")) return;
    const faq = [1, 2, 3, 4, 5, 6].map((i) => `<details class="gd-q"><summary>${t("gd.q" + i)}</summary><p class="jm-note">${t("gd.a" + i)}</p></details>`).join("");
    const body = !G.account ? `<p class="jm-note">${t("t.loginFirst")}</p>` : `<h4>📋 ${t("gd.plan")}</h4>${plan().map((x) => `<p class="jm-note">• ${x}</p>`).join("")}${msg ? `<p class="jm-note">${msg}</p>` : ""}${nextCard()}${surpriseCard()}${dailyCard()}${friendsCard()}<h4>❓ ${t("gd.faq")}</h4>${faq}${assistCard()}`;
    const old = el.querySelector(".jm-body"), sc = old ? old.scrollTop : 0;
    el.innerHTML = `<header class="jm-head"><button class="jm-back" data-gd="close">‹ ${t("jm.back")}</button><b>🦊 ${t("gd.t")}</b><span></span></header><div class="jm-body">${body}</div>`;
    if (sc) el.querySelector(".jm-body").scrollTop = sc;
  }
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-gd]"); if (!b || !$("guide").contains(b) || busy) return;
    const a = b.dataset.gd;
    if (a === "close") { open = false; clearInterval(timer); $("guide").classList.add("hidden"); return; }
    if (a === "go") { open = false; clearInterval(timer); $("guide").classList.add("hidden"); if (b.dataset.go === "robots") $("robotsOpen").click(); return; }
    busy = true;
    try {
      if (a === "surprise") { const r = await Pi.surpriseOpen(); SU = r; msg = t(r.lucky ? "jy.sur.lucky" : "jy.sur.got", { n: fmtN(r.gained) }); if (G.S) { G.S.dates += r.gained; G.render(); } window.Joy && window.Joy.burst(r.lucky ? "big" : "small"); render(); }
      else if (a === "sound") { window.Joy && window.Joy.toggle(); render(); }
      else if (a === "fmopen") { const st = F.steps.find((x) => x.open); if (st) { const r = await Pi.fmClaim(st.n); F = r; msg = t("fm.got", { n: fmtN(r.gained) }) + " " + window.Joy.say("friend"); if (G.S) { G.S.dates += r.gained; G.render(); } window.Joy.burst("big"); render(); } }
      else if (a === "fm") { const r = await Pi.fmClaim(Number(b.dataset.n)); F = r; msg = t("fm.got", { n: fmtN(r.gained) }); if (G.S) { G.S.dates += r.gained; G.render(); } render(); }
      else if (a === "fmcopy") { const txt = t("fm.share", { link: G.refLink() }); try { await navigator.clipboard.writeText(txt); G.toast(t("t.copied")); } catch (x) { prompt("", txt); } }
      else if (a === "chest") { const r = await Pi.dplanClaim(); D = r; msg = t("dp.got", { n: fmtN(r.gained) }) + " " + window.Joy.say("chest"); window.Joy.burst("big"); if (G.S) { G.S.dates += r.gained; G.render(); } render(); }
      else if (a === "buy") { if (confirm(t("as.confirm", { p: A.price, d: A.days }))) { await Pi.buyAssist(); msg = t("as.bought"); await load(); } }
      else if (a === "save") { const num = (id) => Number($(id).value) || 0, o = { claim: $("asClaim").checked, auto: $("asAuto").checked, chores: $("asChores").checked, work: $("asWork").checked, sell: { on: $("asSell").checked, feed: $("asFeed").checked, keep: { grain: num("asK_grain"), steel: num("asK_steel"), engine: num("asK_engine") }, reserve: num("asRes") }, scrap: { buy: num("asScB"), sell: num("asScS") }, stake: { opt: $("asStO").value, amt: num("asStA") } }; ["guard", "shooter", "tower"].forEach((k) => { o[k] = Number($("asU_" + k).value) || 0; }); A = await Pi.assistSet(o); msg = t("as.saved"); render(); }
      else if (a === "run") { A = await Pi.assistRun(); msg = t("as.done", { c: A.done.claimed, b: A.done.built }); render(); if (G.account) { try { const me = await Pi.me(); if (me && me.state) { G.S = me.state; G.render(); } } catch (x) {} } }
    } catch (x) { G.toast(x.message); } finally { busy = false; }
  });
  $("guideOpen").addEventListener("click", () => { try { localStorage.setItem("oasis_seen_guide", "1"); } catch (e) {} document.querySelectorAll(".hub-new[data-new=guide]").forEach((x) => x.remove()); open = true; msg = ""; $("guide").classList.remove("hidden"); render(); load(); clearInterval(timer); timer = setInterval(() => { if (open) document.querySelectorAll("#guide [data-cd]").forEach((x) => { x.textContent = left(Number(x.dataset.cd)); }); }, 1000); });
  document.addEventListener("langchange", render);
})();
