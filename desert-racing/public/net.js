// Server calls and Pi. Guest mode (no Pi Browser) keeps everything local and cannot buy.
import { fresh, isPremium } from "./shared.js";
let token = null, user = null, state = null;
const KEY = "dr_guest_v1";
export const net = {
  pi: () => !!token,
  user: () => user,
  state: () => state,
};
async function api(path, body) {
  const r = await fetch(path, { method: body === undefined ? "GET" : "POST", headers: { "Content-Type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(d.error || "server"); e.code = d.error || "server"; throw e; }
  return d;
}
const guestLoad = () => { try { return { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch (e) { return fresh(); } };
const guestSave = (s) => { try { localStorage.setItem(KEY, JSON.stringify({ coins: s.coins, best: s.best })); } catch (e) {} };
const toView = (s) => ({ ...s, premium: isPremium(s, Date.now()) });
export async function signIn() {
  state = toView(guestLoad());
  if (!window.Pi) return state;
  try {
    window.Pi.init({ version: "2.0" });
    const a = await Promise.race([window.Pi.authenticate(["username", "payments"], (p) => { api("/api/payments/incomplete", { payment: p }).catch(() => {}); }), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 15000))]);
    const d = await fetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accessToken: a.accessToken }) }).then((r) => (r.ok ? r.json() : Promise.reject(new Error("auth"))));
    token = d.token; user = d.user; state = d.state;
  } catch (e) { token = null; user = null; }
  return state;
}
export async function startRun() { if (!token) return { lives: 3 }; const d = await api("/api/run/start", {}); state = d.state; return d; }
export async function endRun(score, coins, boostsUsed) {
  if (!token) { state.coins += coins; state.best = Math.max(state.best, Math.floor(score)); state.boosts = 0; guestSave(state); return state; }
  const d = await api("/api/run/end", { score, coins, boostsUsed }); state = d.state; return d;
}
export const setSkin = async (skin) => { if (token) state = (await api("/api/skin", { skin })).state; else state.skin = skin; };
export const config = () => api("/api/config");
// Pi payment: approve and complete go through our server, which checks everything with Pi.
export function buy(item, price, memo) {
  return new Promise((resolve, reject) => {
    if (!token) return reject(Object.assign(new Error("needPi"), { code: "needPi" }));
    window.Pi.createPayment({ amount: price, memo, metadata: { item } }, {
      onReadyForServerApproval: (id) => { api("/api/payments/approve", { paymentId: id }).catch((e) => reject(e)); },
      onReadyForServerCompletion: (id, txid) => { api("/api/payments/complete", { paymentId: id, txid }).then((d) => { state = d.state; resolve(d); }).catch(reject); },
      onCancel: () => reject(Object.assign(new Error("cancelled"), { code: "cancelled" })),
      onError: () => reject(Object.assign(new Error("fail"), { code: "fail" })),
    });
  });
}
