// 🎯 Oasis Events – short competitions, three a week (Mon-Tue, Wed-Thu, Fri-Sat; Sunday is the claim day).
// Points count real actions, so small oasis can win. The server keeps the scores; this page only shows them.
(function () {
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => window.I18N.t(k, v);
  const L = window.OasisLogic, G = window.OasisGame, Pi = window.PiBridge;
  if (!L || !G || !$("events")) return;
  const esc = (s) => String(s).replace(/[<>&"]/g, "");
  const fmtN = (n) => Num.fmt(n);
  let data = null, busy = false, tick = null, open = false;

  const dur = (ms) => {
    const s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
    const u = (x) => t("evc.u." + x);
    return d ? d + u("d") + " " + h + u("h") : h ? h + u("h") + " " + String(m).padStart(2, "0") + u("m") : m + u("m") + " " + String(s % 60).padStart(2, "0") + u("s");
  };
  const remain = (target) => dur(target - (data.now + (Date.now() - data.at)));

  async function load() {
    if (!G.account) return render();
    try { data = await Pi.events(); data.at = Date.now(); } catch (e) { G.toast(e.message); }
    render();
  }
  const weights = (id) => { const th = data.themes.find((x) => x.id === id); return th ? Object.keys(th.w).map((k) => t("evc.a." + k) + " ×" + th.w[k]).join(" · ") : ""; };
  const top = (ev) => ev.top.length ? `<div class="jm-top">${ev.top.map((r, i) => `<div><span dir="ltr">${i + 1}. @${esc(r.username)}</span><b>${fmtN(r.pts)}</b></div>`).join("")}</div>` : `<p class="jm-note">${t("evc.noTop")}</p>`;
  const mine = (ev) => ev.pts > 0
    ? `<div class="ev-me"><b>${t("evc.pts", { n: fmtN(ev.pts) })}</b><small>${ev.place ? t("evc.place", { n: ev.place }) : ""}</small></div>`
    : `<p class="jm-note">${t("evc.start")}</p>`;
  function prizeRows() {
    return `<div class="jm-top">${data.prizes.map((p) => `<div><span dir="ltr">#${p.from === p.to ? p.from : p.from + "–" + p.to}</span><b>${fmtN(p.dates)} 🌴 + ${p.pct}%</b></div>`).join("")}</div>`;
  }
  function finished(ev) {
    const pr = L.EVT.prize(ev.place), can = ev.pts >= data.min && pr && !ev.claimed;
    return `<div class="ev-fin"><div><b>${ev.e} ${t("evc.th." + ev.theme)}</b><small>${ev.pts > 0 ? t("evc.pts", { n: fmtN(ev.pts) }) + (ev.place ? " · " + t("evc.place", { n: ev.place }) : "") : t("evc.none")}</small></div>
      ${ev.claimed ? `<em>${t("evc.claimed")}</em>` : can ? `<button class="jm-cash" data-ev="claim" data-id="${esc(ev.id)}">🎁 ${t("evc.claim")}</button>` : `<em>${ev.pts > 0 && ev.pts < data.min ? t("evc.min", { n: data.min }) : "—"}</em>`}</div>`;
  }
  function body() {
    if (!G.account) return `<p class="jm-note">${t("t.loginFirst")}</p>`;
    if (!data) return `<p class="jm-note">…</p>`;
    const c = data.cur, n = data.next;
    return `${c ? `<div class="jm-hero"><div><small>${t("evc.live")}</small><b>${c.e} ${t("evc.th." + c.theme)}</b></div><div><small>${t("evc.ends")}</small><b dir="ltr" data-evcd="${c.end}">${remain(c.end)}</b></div></div>
        <p class="jm-note">${t("evc.thd." + c.theme)}</p><p class="jm-note">${weights(c.theme)}</p>${mine(c)}<h4>${t("evc.top")}</h4>${top(c)}`
      : `<div class="jm-hero"><div><small>${t("evc.rest")}</small><b>🎁</b></div>${n ? `<div><small>${t("evc.next", { n: n.e + " " + t("evc.th." + n.theme) })}</small><b dir="ltr" data-evcd="${n.start}">${remain(n.start)}</b></div>` : ""}</div>`}
      ${c && n ? `<p class="jm-note">${t("evc.next", { n: n.e + " " + t("evc.th." + n.theme) })} · <span dir="ltr" data-evcd="${n.start}">${remain(n.start)}</span></p>` : ""}
      ${data.last.length ? `<h4>${t("evc.finished")}</h4>${data.last.map(finished).join("")}` : ""}
      <h4>${t("evc.prizes")}</h4>${prizeRows()}
      <p class="jm-note">${t("evc.note", { n: data.min })}</p>`;
  }
  function render() {
    const el = $("events");
    if (!open || el.classList.contains("hidden")) return;
    el.innerHTML = `<header class="jm-head"><button class="jm-back" data-ev="close">‹ ${t("jm.back")}</button><b>🎯 ${t("evc.t")}</b><span></span></header><div class="jm-body">${body()}</div>`;
    clearInterval(tick);
    tick = setInterval(() => {
      if (!open || !data) return clearInterval(tick);
      document.querySelectorAll("#events [data-evcd]").forEach((x) => { x.textContent = remain(Number(x.dataset.evcd)); });
    }, 1000);
  }
  async function act(b) {
    const a = b.dataset.ev;
    if (a === "close") { open = false; clearInterval(tick); return $("events").classList.add("hidden"); }
    if (a === "claim") {
      if (busy) return;
      busy = true; b.disabled = true;
      try {
        const r = await Pi.eventsClaim(b.dataset.id);
        if (r && r.state) { G.S = r.state; G.render(); }
        G.toast(t("evc.got", { d: fmtN(r.dates), b: fmtN(r.bonus) }));
        await load();
        if (G.refresh) G.refresh();
      } catch (e) { G.toast(e.message); }
      busy = false;
    }
  }
  $("events").addEventListener("click", (e) => { const b = e.target.closest("[data-ev]"); if (b) act(b); });
  $("evOpen").addEventListener("click", () => {
    try { localStorage.setItem("oasis_seen_events", "1"); } catch (e) {}
    document.querySelectorAll(".hub-new[data-new=events]").forEach((x) => x.remove());
    open = true; $("events").classList.remove("hidden"); render(); load();
  });
  document.addEventListener("langchange", render);
})();
