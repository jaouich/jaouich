// 🃏 Card board: place your collectible cards on the board, collect their income, merge two identical cards into a higher level, climb the weekly ranking.
(function () {
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => window.I18N.t(k, v);
  const L = window.OasisLogic, G = window.OasisGame, Pi = window.PiBridge, KL = window.KombatLogic;
  if (!L || !G || !KL || !$("board")) return;
  const BD = L.BOARD, fmtN = (n) => Number(n).toLocaleString("en-US");
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  let info = null, sel = 0, busy = false, tab = "board";
  const card = (kind) => KL.nftById(kind) || { e: "🃏", r: "common" };
  const stars = (n) => "★".repeat(n) + "☆".repeat(BD.MAXLV - n);
  const everything = () => (info ? [...info.placed.map((x) => ({ ...x, on: true })), ...info.cards.map((x) => ({ ...x, on: false }))] : []);
  const partner = (c) => everything().find((x) => x.id !== c.id && x.kind === c.kind && x.lvl === c.lvl && !x.listed);

  async function call(fn, okMsg) {
    if (busy) return; busy = true;
    try {
      const r = await fn();
      if (r.board) info = r.board;
      if (r.state) { G.S = r.state; G.render(); }
      if (okMsg) G.toast(okMsg(r));
    } catch (e) { G.toast(e.message); }
    busy = false; draw();
  }
  const load = async () => { if (!G.account) return draw(); try { info = await Pi.board(); } catch (e) {} draw(); };

  function slotHtml(i) {
    const c = info.placed.find((x) => x.slot === i);
    if (!c) return `<button type="button" class="bd-slot" data-bd="empty" data-i="${i}"><span class="bd-plus">＋</span></button>`;
    const k = card(c.kind);
    return `<button type="button" class="bd-slot has r-${k.r} ${sel === c.id ? "sel" : ""}" data-bd="pick" data-id="${c.id}"><i>${k.e}</i><b>${stars(c.lvl)}</b><small>#${c.edition}</small></button>`;
  }
  function boardTab() {
    const cells = Array.from({ length: BD.MAX_SLOTS }, (_, i) => i < info.slots ? slotHtml(i) : `<div class="bd-slot lock" title="${t("bd.lock")}">🔒</div>`).join("");
    const chosen = everything().find((x) => x.id === sel), pm = chosen ? partner(chosen) : null;
    const k = chosen ? card(chosen.kind) : null;
    const act = chosen ? `<div class="bd-act"><b>${k.e} ${t("n.c." + chosen.kind)} #${chosen.edition} · ${t("bd.lv", { n: chosen.lvl })}</b>
      <small>${t("bd.card.d", { d: fmtN(BD.rate(k.r, chosen.lvl)), p: BD.pts(k.r, chosen.lvl) })}</small>
      <div class="bd-btns">${chosen.on ? `<button class="btn small" data-bd="remove">${t("bd.remove")}</button>` : (chosen.listed ? `<small>${t("bd.listed")}</small>` : `<button class="btn small gold" data-bd="place">${t("bd.place")}</button>`)}
      ${chosen.lvl < BD.MAXLV ? `<button class="btn small ${pm ? "gold" : ""}" data-bd="merge" ${pm ? "" : "disabled"}>${pm ? t("bd.merge", { n: chosen.lvl + 1 }) : t("bd.noPartner")}</button>` : `<span class="gr-max">✅ ${t("bd.max")}</span>`}</div></div>` : `<p class="jm-note">${t("bd.pick")}</p>`;
    const free = info.cards.map((c) => { const kk = card(c.kind); return `<button type="button" class="bd-mini r-${kk.r} ${sel === c.id ? "sel" : ""}" data-bd="pick" data-id="${c.id}"><i>${kk.e}</i><b>${stars(c.lvl)}</b><small>#${c.edition}${c.listed ? " 🏷️" : ""}</small></button>`; }).join("");
    return `<div class="mg-stats"><span>🃏 <b>${info.placed.length}/${info.slots}</b></span><span>⏱️ <b dir="ltr">+${fmtN(info.perHour)}/h</b></span><span>⭐ <b dir="ltr">${fmtN(info.ptsPerHour)}/h</b></span></div>
      <div class="bd-grid">${cells}</div>
      <button class="btn gold" data-bd="collect" ${info.pending > 0 ? "" : "disabled"}>${t("bd.collect", { n: fmtN(info.pending) })}</button>
      ${act}
      <h3 class="cp-h">${t("bd.mine", { n: info.cards.length })}</h3>
      ${info.cards.length ? `<div class="bd-minis">${free}</div>` : `<p class="jm-note">${t("bd.none")}</p>`}
      <div class="bd-shop"><button class="btn small" data-bd="shop">${t("bd.shop")}</button></div>
      <p class="jm-note">${t("bd.rules", { h: BD.CAP_H, s: BD.START_SLOTS, m: BD.MAX_SLOTS })}</p>`;
  }
  function rankTab() {
    const me = info.me;
    return `<p class="jm-note">${t("bd.rank.d")}</p><p class="cp-ends">⏳ ${t("cp.ends", { d: Math.max(0, Math.floor((info.ends - Date.now()) / 36e5)) + "h" })}</p>${me.rank ? `<p class="cp-me">${t("cp.me", { r: me.rank, v: fmtN(me.pts) })}</p>` : ""}`
      + (info.top.length ? info.top.map((r) => `<div class="ct-row ${G.account && r.username === G.account.username ? "me" : ""}"><i>${r.rank}</i><span><b>${esc(r.username)}</b>${r.prize && r.prize.dates ? `<small>🎁 ${fmtN(r.prize.dates)} 🌴${r.prize.jry ? " · " + r.prize.jry + " JRY" : ""}</small>` : ""}</span><em dir="ltr">${fmtN(r.pts)}</em></div>`).join("") : `<p class="jm-note">${t("ct.empty")}</p>`);
  }
  function draw() {
    const el = $("board"); if (el.classList.contains("hidden")) return;
    const keep = el.querySelector(".jm-body"), top = keep ? keep.scrollTop : 0;
    el.innerHTML = `<header class="jm-head"><button class="jm-back" data-bd="close">‹ ${t("ct.back")}</button><b>🃏 ${t("bd.title")}</b><span></span></header>
      <div class="ct-tabs"><button data-bd="tab" data-t="board" class="${tab === "board" ? "on" : ""}">${t("bd.tab.board")}</button><button data-bd="tab" data-t="rank" class="${tab === "rank" ? "on" : ""}">${t("bd.tab.rank")}</button></div>
      <div class="jm-body">${!G.account ? `<p class="jm-note">${t("t.loginFirst")}</p>` : !info ? `<p class="jm-note">…</p>` : tab === "board" ? boardTab() : rankTab()}</div>`;
    const nb = el.querySelector(".jm-body"); if (nb && top) nb.scrollTop = top;
  }
  document.addEventListener("click", async (e) => {
    if (e.target.closest("#boardOpen")) { $("board").classList.remove("hidden"); tab = "board"; draw(); return load(); }
    const b = e.target.closest("#board [data-bd]"); if (!b) return;
    const a = b.dataset.bd, chosen = everything().find((x) => x.id === sel);
    if (a === "close") return $("board").classList.add("hidden");
    if (a === "tab") { tab = b.dataset.t; return draw(); }
    if (a === "pick") { sel = sel === +b.dataset.id ? 0 : +b.dataset.id; return draw(); }
    if (a === "empty") { if (chosen && !chosen.on && !chosen.listed) return call(() => Pi.boardPlace(sel, +b.dataset.i)); return G.toast(t("bd.pickFirst")); }
    if (a === "place" && chosen) return call(() => Pi.boardPlace(sel));
    if (a === "remove" && chosen) return call(() => Pi.boardRemove(sel));
    if (a === "collect") return call(() => Pi.boardCollect(), (r) => t("bd.got", { n: fmtN(r.dates), p: fmtN(r.pts) }));
    if (a === "merge" && chosen) { const pm = partner(chosen); if (!pm) return; const keepId = chosen.edition < pm.edition ? chosen.id : pm.id; return call(() => Pi.boardMerge(chosen.id, pm.id), (r) => { sel = r.kept ? r.kept.id : keepId; G.burst(); return t("bd.merged", { n: r.kept.lvl }); }); }
    if (a === "shop") { $("board").classList.add("hidden"); const k = $("kombatOpen"); return k && k.click(); }
  });
  document.addEventListener("langchange", draw);
  setInterval(() => { if (!$("board").classList.contains("hidden") && !busy && G.account) load(); }, 30000);
})();
