// 🛡️ Owner panel (admin players only; the server checks it): Pi prizes to send by hand, with each player's wallet address.
(function () {
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => window.I18N.t(k, v);
  const G = window.OasisGame, Pi = window.PiBridge;
  if (!G || !$("owner")) return;
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const pi = (n) => (Math.round(Number(n) * 1000) / 1000).toString();
  const day = (ts) => (ts ? new Date(ts).toLocaleDateString(window.I18N.locale, { day: "numeric", month: "short" }) : "");
  const explorer = (a) => "https://blockexplorer.minepi.com/mainnet/accounts/" + encodeURIComponent(a);
  let data = null, busy = false, err = "";

  function card(p, waiting) {
    const changed = p.address && p.nowAddress && p.address !== p.nowAddress;
    return `<div class="ow-card ${waiting ? "wait" : ""}"><div class="ow-top"><b>@${esc(p.username)}</b><span class="ow-amt" dir="ltr">${pi(p.total)} π</span></div>
      <small>${t("ow.weeks", { n: p.weeks.length })}${p.requestedAt ? " · " + t("ow.reqAt", { d: day(p.requestedAt) }) : ""}</small>
      ${p.address ? `<code class="ow-addr" dir="ltr">${esc(p.address)}</code><div class="ow-btns"><button class="btn small" data-ow="copyaddr" data-a="${esc(p.address)}">${t("ow.copyAddr")}</button><button class="btn small" data-ow="copyamt" data-a="${pi(p.total)}">${t("ow.copyAmt")}</button><a class="btn small" href="${explorer(p.address)}" target="_blank" rel="noopener">${t("ow.explorer")}</a></div>` : `<small class="ow-warn">⚠️ ${t("ow.noAddr")}</small>`}
      ${changed ? `<small class="ow-warn">⚠️ ${t("ow.changed", { a: esc(p.nowAddress.slice(0, 6) + "…" + p.nowAddress.slice(-4)) })}</small>` : ""}
      ${p.history && p.history.length ? `<small class="ow-hist">${t("ow.hist")}: ${p.history.map((h) => pi(h.pi) + " π " + day(h.at) + (h.txid ? " #" + esc(String(h.txid).slice(0, 8)) : "")).join(" · ")}</small>` : ""}
      ${waiting ? "" : `<div class="ow-btns"><button class="btn gold" data-ow="sent" data-u="${esc(p.username)}" data-pi="${pi(p.total)}" data-a="${esc(p.address || "")}">${t("ow.sent")}</button><button class="btn small ghost" data-ow="back" data-u="${esc(p.username)}">${t("ow.back")}</button></div>`}</div>`;
  }
  function draw() {
    const el = $("owner"); if (el.classList.contains("hidden")) return;
    const keep = el.querySelector(".jm-body"), top = keep ? keep.scrollTop : 0;
    let body;
    if (err) body = `<p class="jm-note">${esc(err)}</p>`;
    else if (!data) body = `<p class="jm-note">…</p>`;
    else {
      body = `<div class="ow-total"><b>${t("ow.total", { n: data.players.length, pi: pi(data.requestedTotal) })}</b></div>`
        + (data.players.length ? data.players.map((p) => card(p, false)).join("") : `<p class="jm-note">${t("ow.none")}</p>`)
        + (data.waiting.length ? `<h3 class="cp-h">${t("ow.wait")}</h3>` + data.waiting.map((p) => card(p, true)).join("") : "")
        + `<p class="jm-note">${t("ow.rules")}</p>`;
    }
    el.innerHTML = `<header class="jm-head"><button class="jm-back" data-ow="close">‹ ${t("ct.back")}</button><b>🛡️ ${t("ow.title")}</b><span></span></header><div class="jm-body">${body}</div>`;
    const nb = el.querySelector(".jm-body"); if (nb && top) nb.scrollTop = top;
  }
  async function load() { err = ""; try { data = await Pi.ownerPi(); } catch (e) { err = e.message; } draw(); }
  const copy = async (x) => { try { await navigator.clipboard.writeText(x); G.toast(t("t.copied")); } catch (e) { prompt("", x); } };
  document.addEventListener("click", async (e) => {
    if (e.target.closest("#ownerOpen")) { $("owner").classList.remove("hidden"); draw(); return load(); }
    const b = e.target.closest("#owner [data-ow]"); if (!b) return;
    const a = b.dataset.ow;
    if (a === "close") return $("owner").classList.add("hidden");
    if (a === "copyaddr" || a === "copyamt") return copy(b.dataset.a);
    if (busy) return;
    if (a === "sent") {
      if (!confirm(t("ow.confirm", { pi: b.dataset.pi, u: b.dataset.u, a: b.dataset.a }))) return;
      const tx = (prompt(t("ow.txid"), "") || "").trim().toLowerCase();
      if (tx && !/^[0-9a-f]{64}$/.test(tx)) return G.toast(t("ow.badTx"));
      if (!tx && !confirm(t("ow.noProof"))) return;
      busy = true;
      try { const r = await Pi.ownerPaid(b.dataset.u, tx || null, !tx); G.toast(t("ow.done", { pi: pi(r.pi) })); } catch (x) { G.toast(x.message); }
      busy = false; return load();
    }
    if (a === "back") {
      if (!confirm(t("ow.backConfirm", { u: b.dataset.u }))) return;
      busy = true;
      try { await Pi.ownerBack(b.dataset.u); G.toast(t("ow.backDone")); } catch (x) { G.toast(x.message); }
      busy = false; return load();
    }
  });
  document.addEventListener("langchange", draw);
})();
