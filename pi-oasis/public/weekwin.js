// 🏅 Last week's winners (bottom of the Ranking tab) and the one-time "you won" card for each winner.
(function () {
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => window.I18N.t(k, v);
  const G = window.OasisGame, Pi = window.PiBridge;
  if (!G || !$("lastWeek")) return;
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmtN = (n) => Number(n).toLocaleString("en-US");
  const pi = (n) => (Math.round(Number(n) * 1000) / 1000).toString();
  let mine = null, lastData = null, lastMe = "";
  const medal = (p) => (p <= 3 ? ["🥇", "🥈", "🥉"][p - 1] : p + ".");

  function piLine(w) {
    if (w.pi > 0) return w.piStatus === "sent" || w.sent ? t("lw.pi.sent", { pi: pi(w.pi) }) : t("lw.pi.waiting", { pi: pi(w.pi) });
    return t("lw.nopi");
  }
  function openCompete() { const go = () => window.OasisCompete && window.OasisCompete.open("dates"); if (window.OasisCompete) return go(); if (window.JLazy) window.JLazy.load("compete").then(go).catch(() => {}); }
  function openBox() { const b = $("boxOpen"); if (b) { const x = document.querySelector("[data-tab=farm]"); if (x) x.click(); setTimeout(() => b.click(), 50); } }
  function draw(last, me) {
    lastData = last; lastMe = me;
    const el = $("lastWeek");
    const w = mine && mine.won;
    const card = w ? `<div class="lw-me"><b>🏆 ${t("lw.you", { p: w.place })}</b><span>${piLine(w)}</span><span>${t("lw.rewards", { d: fmtN(w.dates), j: fmtN(w.jry) })}${w.camel ? " · " + t("lw.camel") : ""}</span><button class="btn small gold" data-lw="box" type="button">${t("lw.box")}</button>${w.pi > 0 && !(w.piStatus === "sent" || w.sent) ? `<small class="lw-wallet">👛 ${t("lw.wallet")}</small><button class="btn small" data-lw="wallet" type="button">${t("lw.wallet.btn")}</button>` : ""}</div>` : "";
    const list = last && last.winners && last.winners.length
      ? last.winners.map((r) => `<div class="lw-row ${r.username === me ? "me" : ""}"><span class="lw-p">${medal(r.place)}</span><span class="lw-n">${esc(r.username)}</span><b dir="ltr">${r.pi > 0 ? pi(r.pi) + " π" + (r.sent ? " ✅" : " 🎁") : "—"}</b><small dir="ltr">${fmtN(r.dates)} 🌴 · ${fmtN(r.jry)} JRY</small></div>`).join("") + `<p class="hint">${t("lw.more")}</p>`
      : `<p class="hint">${t("lw.none")}</p>`;
    el.innerHTML = `<h3>${t("lw.t")}</h3>${card}${list}`;
  }
  $("lastWeek").addEventListener("click", (e) => { if (e.target.closest("[data-lw=box]")) openBox(); if (e.target.closest("[data-lw=wallet]")) openCompete(); });

  function popup(w, week) {
    const d = document.createElement("div");
    d.className = "ask-bg";
    d.innerHTML = `<div class="ask-card lw-pop"><h3>${t("lw.popup.t", { p: w.place })}</h3><p>${piLine(w)}</p><p>${t("lw.rewards", { d: fmtN(w.dates), j: fmtN(w.jry) })}${w.camel ? " · " + t("lw.camel") : ""}</p>
      ${w.pi > 0 && !(w.piStatus === "sent" || w.sent) ? `<p class="lw-wallet">👛 ${t("lw.wallet")}</p>` : ""}<div class="ask-btns">${w.pi > 0 && !(w.piStatus === "sent" || w.sent) ? `<button class="btn gold" data-x="wallet" type="button">${t("lw.wallet.btn")}</button>` : ""}<button class="btn gold" data-x="box" type="button">${t("lw.box")}</button><button class="btn secondary" data-x="close" type="button">${t("lw.close")}</button></div></div>`;
    d.addEventListener("click", (e) => {
      const x = e.target.closest("[data-x]");
      if (!x && e.target !== d) return;
      d.remove();
      if (x && x.dataset.x === "box") openBox();
      if (x && x.dataset.x === "wallet") openCompete();
    });
    document.body.appendChild(d);
    try { localStorage.setItem("oasis_wk_seen", String(week)); } catch (e) {}
  }
  async function load() {
    try { mine = await Pi.weekMine(); } catch (e) { return; }
    if (lastData) draw(lastData, lastMe);
    const w = mine && mine.won; if (!w) return;
    let seen = ""; try { seen = localStorage.getItem("oasis_wk_seen") || ""; } catch (e) {}
    if (seen !== String(mine.week)) setTimeout(() => popup(w, mine.week), 1500);
  }

  // ---- "Win Pi" bar on the Farm tab: the weekly Top 100 and the player's rank right now ----
  let wr = null, wrAt = 0;
  const share = (r) => { const b = window.OasisLogic && window.OasisLogic.WEEK100 ? window.OasisLogic.WEEK100.share(r) : 0; return b; };
  function drawBar() {
    const el = $("winBar"); if (!el) return;
    const N = 100;
    let h;
    if (!G.account || !wr) h = `<i>🏆</i><span><b>${t("wb.t")}</b><small>${t("wb.guest")}</small></span>`;
    else if (!wr.rank) h = `<i>🏆</i><span><b>${t("wb.t")}</b><small>${t("wb.none", { n: fmtN(wr.players) })}</small></span>`;
    else if (wr.rank <= N) {
      const est = wr.pool * share(wr.rank);
      h = `<i>🏆</i><span><b>${t("wb.in", { r: wr.rank, n: fmtN(wr.players) })}</b><small>${est > 0 ? t("wb.est", { p: pi(est) }) : t("wb.estno")}</small></span>`;
    } else h = `<i>🏆</i><span><b>${t("wb.out", { r: wr.rank, n: fmtN(wr.players) })}</b><small>${t("wb.gap", { g: fmtN(Math.max(1, Math.ceil(wr.cut - wr.score + 1))) })}</small></span>`;
    el.innerHTML = h + `<em>${t("wb.go")}</em>`;
  }
  async function loadBar(force) {
    if (!G.account || document.hidden) return drawBar();
    if (!force && Date.now() - wrAt < 60000) return;
    wrAt = Date.now();
    try { wr = await Pi.weekRank(); } catch (e) {}
    drawBar();
  }
  if ($("winBar")) {
    drawBar();
    $("winBar").addEventListener("click", () => { const x = document.querySelector("[data-tab=rank]"); if (x) x.click(); });
    document.addEventListener("pointerdown", () => loadBar(false), { passive: true });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) loadBar(false); });
    document.addEventListener("langchange", drawBar);
    let k = 0; const w2 = setInterval(() => { if (G.account) { clearInterval(w2); loadBar(true); } else if (++k > 60) clearInterval(w2); }, 1000);
  }
  window.OasisWeekWin = { draw };
  let tries = 0;
  const wait = setInterval(() => { if (G.account) { clearInterval(wait); load(); } else if (++tries > 60) clearInterval(wait); }, 1000);
  document.addEventListener("langchange", () => lastData && draw(lastData, lastMe));
})();
