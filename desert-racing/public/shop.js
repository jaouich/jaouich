import { t } from "./i18n.js";
import { CATALOG } from "./shared.js";
import { net, buy } from "./net.js";
let busy = false;
// Same GamePay surface the generator asked for; the real work is in net.js and the Worker.
window.GamePay = { buy: (id) => doBuy(id, () => {}), restore: async () => ({ premium: !!net.state()?.premium }), isPremium: () => !!net.state()?.premium };
async function doBuy(id, onMsg) {
  if (busy) return; const L = t();
  if (!CATALOG[id]) return;
  if (!net.pi()) { onMsg(L.needPi); return; }
  busy = true; onMsg(L.paying);
  try { await buy(id, CATALOG[id].price, L.items[id][0]); onMsg(L.done); }
  catch (e) { onMsg(e.code === "cancelled" ? L.cancelled : e.code === "payClosed" ? L.closed : e.code === "owned" ? L.owned : e.code === "needPi" ? L.needPi : L.fail); }
  busy = false;
}
export function renderShop(el, msgEl, onChange) {
  const L = t(), s = net.state() || {};
  const say = (m) => { msgEl.textContent = m; onChange(); renderShop(el, msgEl, onChange); msgEl.textContent = m; };
  msgEl.textContent = net.pi() ? (s.premium ? `${L.premium} ${new Date(s.premium_until).toLocaleDateString()}` : "") : L.needPi;
  el.innerHTML = Object.keys(CATALOG).map((id) => { const x = L.items[id]; const owned = id === "skin_gold" && (s.skins || []).includes("skin_gold"); return `<div class=card><b>${x[0]}</b><p>${x[1]}</p><span>${CATALOG[id].price} Pi</span> <button data-buy=${id} ${owned ? "disabled" : ""}>${owned ? L.equip : L.buy}</button></div>`; }).join("");
  el.querySelectorAll("[data-buy]").forEach((b) => (b.onclick = () => doBuy(b.dataset.buy, say)));
}
