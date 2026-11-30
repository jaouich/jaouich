// 🏆 Competitions: one page with only the rankings of every competition, each with its weekly prizes, plus the Pi wallet card for Pi prizes.
(function () {
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => window.I18N.t(k, v);
  const L = window.OasisLogic, G = window.OasisGame, Pi = window.PiBridge, KL = window.KombatLogic;
  if (!L || !G || !$("compete")) return;
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmtN = (n) => Number(n).toLocaleString("en-US");
  const left = (ends, now) => { const ms = Math.max(0, ends - (now || Date.now())), d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24; return d ? d + "d " + h + "h" : h + "h " + (Math.floor(ms / 6e4) % 60) + "m"; };
  const pz = (p) => (p && (p.dates || p.jry) ? [p.dates ? fmtN(p.dates) + " 🌴" : "", p.jry ? p.jry + " JRY" : ""].filter(Boolean).join(" · ") : "");
  let tab = "dates", data = {}, loading = false;

  // each tab: load() -> { rows: [{ rank, name, val, prize }], me: text, ends, note }
  const TABS = {
    dates: { label: "cp.t.dates", async load() {
      const d = await Pi.leaderboard();
      return { rows: d.top.map((r, i) => ({ name: r.username, val: fmtN(r.score), prize: pz({ dates: L.WEEK100.dates(i + 1), jry: L.WEEK100.jry(i + 1) }) })), ends: L.weekId(Date.now()) + 7 * 864e5,
        note: t("cp.dates.d", { n: L.WEEK100.N, pool: (Math.round((d.prizePool || 0) * 100) / 100).toString() }), wallet: true };
    } },
    kombat: { label: "cp.t.kombat", async load() {
      const d = await Pi.kombatTop(true);
      return { rows: d.top.map((r, i) => ({ name: r.username, val: fmtN(r.total), prize: (d.prizes || [])[i] ? fmtN(d.prizes[i]) + " 🪙" : "" })), ends: d.ends, note: t("cp.kombat.d") };
    } },
    merge: { label: "cp.t.merge", async load() {
      const d = await Pi.merge();
      return { rows: d.top.map((r) => ({ name: r.username, val: fmtN(r.pts), prize: pz(r.prize) })), ends: d.ends, me: d.me && d.me.rank ? t("cp.me", { r: d.me.rank, v: fmtN(d.me.pts) }) : "", note: t("cp.merge.d") };
    } },
    castle: { label: "cp.t.castle", async load() {
      const d = await Pi.castleTop();
      return { rows: d.top.map((r) => ({ name: r.username, val: fmtN(r.pts), prize: pz(r.prize) })), ends: d.ends, me: d.me && d.me.rank ? t("cp.me", { r: d.me.rank, v: fmtN(d.me.pts) }) : "", note: t("cp.castle.d") };
    } },
    league: { label: "cp.t.league", async load() {
      const d = await Pi.season();
      return { rows: d.top.map((r) => ({ name: r.username, val: fmtN(r.sp), prize: "", zone: r.zone })), ends: d.ends, me: d.rank ? t("cp.me", { r: d.rank, v: fmtN(d.sp) }) : "", note: t("cp.league.d") };
    } },
  };
  TABS.board = { label: "cp.t.board", async load() {
    const d = await Pi.board();
    return { rows: d.top.map((r) => ({ name: r.username, val: fmtN(r.pts), prize: pz(r.prize) })), ends: d.ends, me: d.me.rank ? t("cp.me", { r: d.me.rank, v: fmtN(d.me.pts) }) : "", note: t("bd.rank.d") };
  } };
  let fsMine = [], fsToday = 0, fsJoined = null;
  if (!window.OASIS_CONFIG || !window.OASIS_CONFIG.FEATURES || window.OASIS_CONFIG.FEATURES.fireside !== false) TABS.fire = { label: "cp.t.fire", async load() {
    const d = await Pi.fireside(); fsMine = d.mine; fsToday = d.today.n; fsJoined = d.joined;
    const FS = L.FIRESIDE, st = { paid: "cp.fire.st.paid", approved: "cp.fire.st.paid", pending: "sp.st.pending", fake: "cp.fire.st.fake", rejected: "cp.fire.st.fake" };
    const mineHtml = d.mine.length ? `<h3 class="cp-h">${t("cp.fire.mine")}</h3>` + d.mine.map((x) => `<div class="ct-row"><i>#${x.id}</i><span><small dir="ltr">${esc(x.url.replace("https://", "").slice(0, 44))}</small></span><em>${t(st[x.status] || "sp.st.pending")}</em></div>`).join("") : "";
    return { rows: d.top.map((r) => ({ name: r.username, val: fmtN(r.n), prize: pz(r.prize) })), ends: d.ends, note: t("cp.fire.d", { d: fmtN(FS.DATES), c: fmtN(FS.COINS), ch: FS.CHANNEL, m: FS.PER_DAY, n: FS.N }),
      me: t("cp.fire.today", { n: d.today.n, m: d.today.max }) + (d.me.rank ? " · " + t("cp.me", { r: d.me.rank, v: d.me.n }) : "") + (d.barred ? " · " + t("cp.fire.barred") : ""), fire: true, extra: mineHtml };
  } };
  TABS.refs = { label: "cp.t.refs", async load() {
    const d = await Pi.refRace(), me = d.me;
    return { rows: d.top.map((r) => ({ name: r.username, val: fmtN(r.n), prize: pz(r.prize) })), ends: d.ends, note: t("cp.refs.d", { n: L.REFRACE.N, c: d.cap }),
      me: (d.allTime && d.allTime.n ? t("cp.refs.all", { r: d.allTime.rank, n: fmtN(d.allTime.n) }) + " · " : "") + (me.rank ? t("cp.me", { r: me.rank, v: fmtN(me.n) }) + (d.ahead ? " · " + t("cp.refs.ahead", { u: d.ahead.username, n: d.ahead.need }) : "") : (d.ahead ? t("cp.refs.start", { n: me.n, u: d.ahead.username }) : t("cp.refs.none"))),
      extra: d.hall.length ? `<h3 class="cp-h">${t("cp.refs.hall")}</h3>` + d.hall.slice(0, 10).map((r) => `<div class="ct-row"><i>${r.rank}</i><span><b>${esc(r.username)}</b></span><em dir="ltr">${fmtN(r.n)}</em></div>`).join("") : "", share: true };
  } };
  if (window.__competeTabs) Object.assign(TABS, window.__competeTabs); // later systems (referral race, card board) add their tab here

  function walletCard() {
    const acc = G.account, a = acc && acc.payWallet, W = L.PI_WITHDRAW_MIN;
    const wait = (acc && acc.piWaiting) || 0, req = (acc && acc.piRequested) || 0, fmt = (x) => (Math.round(x * 1000) / 1000).toString();
    const can = acc && a && wait + 1e-9 >= W && acc.piHeld;
    return `<div class="cp-wallet cp-pi"><b>🎁 ${t("cp.pi.t")}</b>
      <small class="cp-need">${a ? "✅ " + t("cp.pi.have") : "👉 " + t("cp.pi.need")}</small>
      ${acc ? `<div class="cp-wrow"><input id="cpAddr" dir="ltr" placeholder="${t("cp.wallet.ph")}" value="${a ? esc(a) : ""}" maxlength="60" autocomplete="off" spellcheck="false"><button class="btn small gold" data-cp="wallet">${t("cp.wallet.save")}</button></div>
        <small class="cp-state">${a ? t("cp.wallet.saved") : ""}</small>
        <div class="cp-bal"><span>${t("cp.pi.wait")}</span><b dir="ltr">${fmt(wait)} π</b></div>
        ${req > 0 ? `<div class="cp-bal"><span>${t("cp.pi.req")}</span><b dir="ltr">${fmt(req)} π</b></div><small>${t("cp.pi.reqd")}</small>` : ""}
        ${acc.piHeld ? `<button class="btn gold" data-cp="withdraw" ${can ? "" : "disabled"}>${t("cp.pi.withdraw", { n: W })}</button><small>${can ? "" : (!a ? t("cp.pi.needFirst") : t("cp.pi.min", { n: W, w: fmt(wait) }))}</small>` : `<small>${t("cp.pi.auto")}</small>`}` : `<small>${t("t.loginFirst")}</small>`}
      <small class="cp-warn">⚠️ ${t("cp.wallet.warn")}</small></div>`;
  }
  function draw() {
    const el = $("compete"); if (el.classList.contains("hidden")) return;
    const keep = el.querySelector(".jm-body"), top = keep ? keep.scrollTop : 0, d = data[tab];
    const tabs = Object.keys(TABS).map((k) => `<button data-cp="tab" data-t="${k}" class="${k === tab ? "on" : ""}">${t(TABS[k].label)}</button>`).join("");
    const rows = d ? (d.rows.length ? d.rows.map((r, i) => `<div class="ct-row ${r.name === (G.account && G.account.username) ? "me" : ""}"><i>${i + 1}</i><span><b>${esc(r.name)}</b>${r.prize ? `<small>🎁 ${r.prize}</small>` : ""}</span><em dir="ltr">${r.val}</em></div>`).join("") : `<p class="jm-note">${t("ct.empty")}</p>`) : `<p class="jm-note">${loading ? "…" : t("cp.err")}</p>`;
    el.innerHTML = `<header class="jm-head"><button class="jm-back" data-cp="close">‹ ${t("ct.back")}</button><b>🏆 ${t("cp.title")}</b><span></span></header>
      <div class="ct-tabs cp-tabs">${tabs}</div>
      <div class="jm-body">${d && d.note ? `<p class="jm-note">${d.note}</p>` : ""}${d && d.ends ? `<p class="cp-ends">⏳ ${t("cp.ends", { d: left(d.ends) })}</p>` : ""}${d && d.me ? `<p class="cp-me">${d.me}</p>` : ""}${d && d.wallet ? (window.OasisProof ? window.OasisProof.html() : "") + walletCard() : ""}${d && d.fire ? `<div class="cp-wallet"><b>📣 ${t("cp.fire.join.t")}</b><small>${t("cp.fire.join.d", { n: fmtN(L.FIRESIDE.JOIN_COINS), ch: L.FIRESIDE.CHANNEL })}</small>
        <div class="cp-share"><button class="btn small" data-cp="fsopen">${t("cp.fire.open", { ch: L.FIRESIDE.CHANNEL })}</button>${fsJoined ? `<span class="gr-max">${fsJoined === "paid" ? "✅ " + t("cp.fire.join.done") : t("cp.fire.st.fake")}</span>` : `<button class="btn small gold" data-cp="fsjoin">${t("cp.fire.join.btn")}</button>`}</div></div>
      <div class="cp-wallet"><b>🔥 ${t("cp.fire.t")}</b><small>${t("cp.fire.steps")}</small><div class="cp-share"><button class="btn small gold" data-cp="fscopy">${t("cp.fire.copy")}</button></div>
        <div class="cp-wrow"><input id="cpFs" dir="ltr" placeholder="https://…" maxlength="300" autocomplete="off" spellcheck="false"><button class="btn small gold" data-cp="fssend">${t("cp.fire.send")}</button></div></div>` : ""}${d && d.share ? `<div class="cp-share"><button class="btn small gold" data-cp="post">🔥 ${t("cp.refs.fb")}</button><button class="btn small" data-cp="share">${t("cp.refs.share")}</button></div>` : ""}${rows}${d && d.extra ? d.extra : ""}
      <p class="jm-note">${t("cp.foot")}</p></div>`;
    const nb = el.querySelector(".jm-body"); if (nb && top) nb.scrollTop = top;
  }
  async function load(k) {
    loading = true; draw();
    try { data[k] = await TABS[k].load(); } catch (e) { data[k] = null; }
    loading = false; draw();
  }
  document.addEventListener("click", async (e) => {
    if (e.target.closest("#refRaceOpen")) { tab = "refs"; $("compete").classList.remove("hidden"); draw(); return load(tab); }
    if (e.target.closest("#competeOpen")) { $("compete").classList.remove("hidden"); draw(); return load(tab); }
    const b = e.target.closest("#compete [data-cp]"); if (!b) return;
    const a = b.dataset.cp;
    if (a === "close") return $("compete").classList.add("hidden");
    if (a === "tab") { tab = b.dataset.t; return load(tab); }
    if (a === "fscopy") { const link = G.refLink ? G.refLink() : ""; if (!link) return G.toast(t("t.loginFirst")); const txt = t("cp.fire.p" + ((fsToday % 3) + 1), { link }); try { await navigator.clipboard.writeText(txt); G.toast(t("t.copied")); } catch (x) { prompt("", txt); } return; }
    if (a === "fsopen") return void window.open(L.FIRESIDE.CHANNEL_URL, "_blank", "noopener");
    if (a === "fsjoin") { try { const r = await Pi.firesideJoin(); G.toast(t("cp.fire.join.got", { n: fmtN(r.coins) })); data.fire = null; } catch (x) { G.toast(x.message); } return load("fire"); }
    if (a === "fssend") { try { const r = await Pi.firesideSubmit(($("cpFs").value || "").trim()); fsMine = r.mine; G.toast(r.paid ? t("cp.fire.sentPaid", { d: fmtN(r.dates), c: fmtN(r.coins) }) : t("cp.fire.sent")); data.fire = null; } catch (x) { G.toast(x.message); } return load("fire"); }
    if (a === "fb" || a === "post") {
      const link = G.refLink ? G.refLink() : ""; if (!link) return G.toast(t("t.loginFirst"));
      const text = t("cp.refs.post", { link });
      try { if (window.PiBridge && G.account) window.PiBridge.track("share_click").catch(() => {}); } catch (x) {}
      if (a === "fb") return void window.open("https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(link) + "&quote=" + encodeURIComponent(text.replace(link, "").trim()), "_blank", "noopener");
      try { await navigator.clipboard.writeText(text); G.toast(t("t.copied")); } catch (x) { prompt("", text); }
      return;
    }
    if (a === "share") { const b2 = $("shareRef"); $("compete").classList.add("hidden"); return b2 && b2.click(); }
    if (a === "withdraw") {
      if (!confirm(t("cp.pi.confirm", { a: (G.account.payWallet || "").slice(0, 6) + "…" + (G.account.payWallet || "").slice(-4) }))) return;
      try { const r = await Pi.piWithdraw(); G.setAccount(r.account); G.toast(t("cp.pi.sent", { n: r.total })); } catch (x) { G.toast(x.message); }
      return draw();
    }
    if (a === "wallet") {
      try { const r = await Pi.wallet(($("cpAddr").value || "").trim()); G.setAccount(r.account); G.toast(t("cp.wallet.saved")); } catch (x) { G.toast(x.message); }
      draw();
    }
  });
  window.OasisCompete = { open(k) { if (k && TABS[k]) tab = k; $("compete").classList.remove("hidden"); draw(); return load(tab); } };
  document.addEventListener("langchange", draw);
})();
