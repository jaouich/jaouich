// Alaska Frontier — API Worker (Pi Network Mainnet).
// Static files are served by the assets binding; only /api/* reaches this code.
// Secrets (set in Cloudflare, never in code): PI_API_KEY, SESSION_SECRET.
// Vars: OWNER_USERNAMES (comma-separated Pi usernames allowed in the Owner Panel).

const PI_API = 'https://api.minepi.com/v2';

// ---------- Catalog (server is the source of truth for prices) ----------
const ANIMALS = { husky: { rate: 12, cost: 90 }, reindeer: { rate: 32, cost: 280 }, bear: { rate: 85, cost: 780 }, wolf: { rate: 210, cost: 1900 } };
const BUILDINGS = { lodge: { rate: 22, cost: 150 }, mine: { rate: 64, cost: 480 }, sled: { rate: 155, cost: 1150 }, observatory: { rate: 420, cost: 2900 } };
const CARDS = { pup: { price: 1, rate: 50, name: 'Husky Pup' }, runner: { price: 3, rate: 180, name: 'Husky Runner' }, bearcard: { price: 7, rate: 500, name: 'Polar Bear' }, wolfcard: { price: 15, rate: 1200, name: 'White Wolf' }, aurora: { price: 30, rate: 3000, name: 'Aurora Husky' } };
const PLANS = { bronze: { price: 1, boost: 0.15, energy: 0, golden: 3, husky: 1, name: 'BRONZE' }, silver: { price: 3, boost: 0.40, energy: 50, golden: 4, husky: 1, name: 'SILVER' }, gold: { price: 7, boost: 0.90, energy: 120, golden: 5, husky: 2, name: 'GOLD' }, platinum: { price: 15, boost: 1.80, energy: 300, golden: 6, husky: 3, name: 'PLATINUM' } };
const SHOP = { tap: { price: 1, name: '+5 per tap' }, tank: { price: 5, name: 'Energy Tank +100' }, refill: { price: 1, name: 'Instant Refill' } };
const PLAN_DAYS = 30;
const CRYSTALS_PER_PI = 100000; // 10,000 crystals = 0.1 Pi
const MIN_CONVERT = 1000;
const MIN_WITHDRAW = 1;
const REF_JOIN_INVITER = 500; // crystals to the inviter when a friend joins with the link
const REF_JOIN_FRIEND = 300;  // welcome crystals for the new friend
const REF_FIRST_BUY = 1000;   // crystals to the inviter when the friend makes a first Pi purchase

function itemInfo(item) {
  if (SHOP[item]) return { price: SHOP[item].price, label: SHOP[item].name };
  if (item.startsWith('card:') && CARDS[item.slice(5)]) { const c = CARDS[item.slice(5)]; return { price: c.price, label: `${c.name} Husky Card` }; }
  if (item.startsWith('plan:') && PLANS[item.slice(5)]) { const p = PLANS[item.slice(5)]; return { price: p.price, label: `${p.name} Plan — 30 days` }; }
  return null;
}

// ---------- Helpers ----------
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const err = (message, status = 400) => json({ error: message }, status);
const now = () => Date.now();
const iso = () => new Date().toISOString();
const rid = (p) => `${p}_${now().toString(36)}_${crypto.randomUUID().slice(0, 8)}`;
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const r4 = (n) => Math.round(n * 10000) / 10000;
const isWallet = (v) => /^G[A-Z2-7]{55}$/.test(String(v || '').trim());
const isTx = (v) => /^[0-9a-fA-F]{64}$/.test(String(v || '').trim());
function weekKey(t = now()) { const d = new Date(t); const day = (d.getUTCDay() + 6) % 7; const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day)); return monday.toISOString().slice(0, 10); }
const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };

const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64uStr = (s) => b64u(new TextEncoder().encode(s));
const fromB64u = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
async function hmac(secret, data) { const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return b64u(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data))); }
async function makeSession(env, uid, username) { const body = b64uStr(JSON.stringify({ uid, username, exp: now() + 7 * 86400000 })); return `${body}.${await hmac(env.SESSION_SECRET, body)}`; }
async function readSession(env, req) {
  const h = req.headers.get('authorization') || ''; const tok = h.startsWith('Bearer ') ? h.slice(7) : '';
  const [body, sig] = tok.split('.'); if (!body || !sig || !env.SESSION_SECRET) return null;
  if ((await hmac(env.SESSION_SECRET, body)) !== sig) return null;
  const s = parse(fromB64u(body), null); if (!s || s.exp < now()) return null; return s;
}
const isOwner = (env, username) => String(env.OWNER_USERNAMES || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean).includes(String(username || '').toLowerCase());

async function piFetch(env, path, init = {}) {
  if (!env.PI_API_KEY) throw new Error('PI_API_KEY is not configured on the server yet.');
  const res = await fetch(`${PI_API}${path}`, { ...init, headers: { authorization: `Key ${env.PI_API_KEY}`, 'content-type': 'application/json', ...(init.headers || {}) } });
  const text = await res.text(); const data = parse(text, { raw: text });
  if (!res.ok) throw new Error(`Pi API ${res.status}: ${data?.error_message || data?.error || text.slice(0, 160)}`);
  return data;
}

// ---------- Entitlements & game state ----------
const defaultEnt = () => ({ huskyCards: {}, plan: 'none', planUntil: 0, shopBonus: 0, tanks: 0, lastShopRefill: 0 });
function activePlan(ent) { return ent.plan !== 'none' && ent.planUntil > now() ? ent.plan : 'none'; }
function maxEnergyFor(ent) { const p = PLANS[activePlan(ent)]; return 100 + (ent.tanks || 0) * 100 + (p ? p.energy : 0); }
function overrides(ent, walletPi, week) {
  const plan = activePlan(ent);
  return { huskyCards: ent.huskyCards || {}, plan, planUntil: plan === 'none' ? 0 : ent.planUntil, shopBonus: ent.shopBonus || 0, maxEnergy: maxEnergyFor(ent), walletPi: { earned: r4(num(walletPi.earned)), available: r4(num(walletPi.available)), withdrawn: r4(num(walletPi.withdrawn)) }, week };
}
function spendValue(g) {
  let v = 0; const pk = Math.max(1, Math.floor(num(g.pickaxe, 1)));
  for (let l = 2; l <= pk; l++) v += 45 * l; // pickaxe cost to reach level l is 45*l
  for (const [k, a] of Object.entries(ANIMALS)) v += Math.max(0, Math.floor(num(g.huskies?.[k]))) * a.cost;
  for (const [k, b] of Object.entries(BUILDINGS)) v += Math.max(0, Math.floor(num(g.buildings?.[k]))) * b.cost;
  return v;
}
function passivePerHour(g, ent) {
  const plan = PLANS[activePlan(ent)]; const boost = plan ? plan.boost : 0; const hm = plan ? plan.husky : 1;
  let r = 0; for (const [k, a] of Object.entries(ANIMALS)) r += Math.max(0, num(g.huskies?.[k])) * a.rate * hm;
  for (const [k, b] of Object.entries(BUILDINGS)) r += Math.max(0, num(g.buildings?.[k])) * b.rate;
  for (const [k, c] of Object.entries(CARDS)) r += Math.max(0, num(ent.huskyCards?.[k])) * c.rate;
  return r * (1 + boost);
}
// Upper bound for how much value a fair player can gain in `dt` seconds.
function allowedGain(prev, ent, dtSec) {
  const plan = PLANS[activePlan(ent)]; const boost = plan ? plan.boost : 0; const golden = plan ? plan.golden : 3;
  const perTap = Math.max(1, (Math.max(1, num(prev.pickaxe, 1)) + (ent.shopBonus || 0)) * (1 + boost)) * golden;
  const energyTaps = maxEnergyFor(ent) + dtSec * 0.25;
  return 6000 + energyTaps * perTap * 1.2 + (passivePerHour(prev, ent) / 3600) * dtSec * 1.2 + 2 * (num(prev.streak) + 2) * 20;
}
const sanitizeGame = (g) => {
  const out = {};
  const keep = ['crystals', 'totalTaps', 'pickaxe', 'energy', 'huskies', 'buildings', 'pending', 'weeklyScore', 'streak', 'lastCheckin', 'giftRedeemed', 'claimed', 'collected', 'wallet', 'lastRefillAt', 'version', 'freeRefillsUsed', 'refillDay', 'lastDailyBonus', 'themePref', 'autoCollectUsed', 'autoCollectDay', 'instantRefillsUsed', 'instantRefillDay', 'lang'];
  for (const k of keep) if (g && k in g) out[k] = g[k];
  out.crystals = Math.max(0, num(out.crystals)); out.weeklyScore = Math.max(0, num(out.weeklyScore)); out.pickaxe = Math.max(1, Math.floor(num(out.pickaxe, 1)));
  out.totalTaps = Math.max(0, Math.floor(num(out.totalTaps))); out.energy = Math.max(0, num(out.energy));
  if (typeof out.wallet !== 'string' || (out.wallet && !isWallet(out.wallet))) out.wallet = '';
  if (!Array.isArray(out.claimed)) out.claimed = [];
  return out;
};

async function getUser(env, uid) { return env.DB.prepare('SELECT * FROM users WHERE uid = ?').bind(uid).first(); }
function userView(u) { return { state: parse(u.state, {}), ent: { ...defaultEnt(), ...parse(u.ent, {}) }, walletPi: parse(u.wallet_pi, { earned: 0, available: 0, withdrawn: 0 }) }; }

// Validate a game sent by the client against the stored one. Returns { game, rejected }.
function validateGame(u, incoming) {
  const { state: prev, ent } = userView(u);
  const week = weekKey();
  const g = sanitizeGame(incoming);
  const dt = Math.max(1, (now() - (u.saved_at || now())) / 1000);
  const fresh = !u.saved_at;
  let rejected = false;
  const sameWeek = u.week === week;
  const prevScore = sameWeek ? num(u.weekly_score) : 0;
  if (!fresh) {
    const allowed = allowedGain(prev, ent, dt);
    const prevWealth = num(prev.crystals) + spendValue(prev); const newWealth = g.crystals + spendValue(g);
    if (newWealth - prevWealth > allowed) rejected = true;
    if (sameWeek && g.weeklyScore - prevScore > allowed) rejected = true;
    if (!sameWeek) g.weeklyScore = Math.min(g.weeklyScore, allowedGain(prev, ent, Math.min(dt, (now() - Date.parse(week + 'T00:00:00Z')) / 1000)));
  } else if (g.crystals + spendValue(g) > 2000 || g.weeklyScore > 2000) {
    g.crystals = 128; g.weeklyScore = 0; g.pickaxe = 1; g.huskies = { husky: 1, reindeer: 0, bear: 0, wolf: 0 }; g.buildings = { lodge: 0, mine: 0, sled: 0, observatory: 0 };
  }
  g.energy = Math.min(g.energy, maxEnergyFor(ent));
  const game = rejected ? { ...prev, weeklyScore: prevScore, energy: Math.min(num(prev.energy), maxEnergyFor(ent)) } : g;
  return { game, rejected, week };
}

async function saveGame(env, u, game, week) {
  const r = await env.DB.prepare('UPDATE users SET state = ?, week = ?, weekly_score = ?, wallet = ?, saved_at = ? WHERE uid = ? AND saved_at = ?')
    .bind(JSON.stringify(game), week, num(game.weeklyScore), game.wallet || '', now(), u.uid, u.saved_at).run();
  return r.meta.changes === 1;
}

async function applyEntitlement(env, uid, item) {
  for (let i = 0; i < 5; i++) {
    const u = await getUser(env, uid); if (!u) return;
    const { state, ent } = userView(u);
    if (item === 'tap') ent.shopBonus = Math.min(500, (ent.shopBonus || 0) + 5);
    else if (item === 'tank') { ent.tanks = (ent.tanks || 0) + 1; state.energy = num(state.energy) + 100; }
    else if (item === 'refill') { ent.lastShopRefill = now(); state.energy = maxEnergyFor(ent); }
    else if (item.startsWith('card:')) { const id = item.slice(5); ent.huskyCards = { ...(ent.huskyCards || {}), [id]: num(ent.huskyCards?.[id]) + 1 }; }
    else if (item.startsWith('plan:')) { const id = item.slice(5); const base = activePlan(ent) === id ? ent.planUntil : now(); ent.plan = id; ent.planUntil = base + PLAN_DAYS * 86400000; }
    state.energy = Math.min(num(state.energy), maxEnergyFor(ent));
    const r = await env.DB.prepare('UPDATE users SET ent = ?, state = ?, saved_at = ? WHERE uid = ? AND saved_at = ?').bind(JSON.stringify(ent), JSON.stringify(state), now(), uid, u.saved_at).run();
    if (r.meta.changes === 1) return;
  }
  throw new Error('Could not apply the item, please retry.');
}

async function treasuryInfo(env) {
  const since = new Date(now() - 7 * 86400000).toISOString();
  const r = await env.DB.prepare("SELECT COALESCE(SUM(amount),0) AS total, COUNT(DISTINCT uid) AS players FROM payments WHERE status = 'completed' AND completed_at >= ?").bind(since).first();
  const total = r4(num(r?.total)); return { totalPaidWeek: total, treasury: Math.round(total * 0.10 * 100) / 100, playersPaid: num(r?.players) };
}
async function leaderboard(env) {
  const rows = await env.DB.prepare('SELECT username, weekly_score FROM users WHERE week = ? AND weekly_score > 0 ORDER BY weekly_score DESC LIMIT 100').bind(weekKey()).all();
  return (rows.results || []).map((x) => ({ name: x.username, score: Math.floor(num(x.weekly_score)) }));
}

async function statePayload(env, uid) {
  const u = await getUser(env, uid); const v = userView(u);
  const [pays, wds, convs, board, tre, friends] = await Promise.all([
    env.DB.prepare('SELECT id, item, label, amount, status, txid, created_at, completed_at FROM payments WHERE uid = ? ORDER BY created_at DESC LIMIT 30').bind(uid).all(),
    env.DB.prepare('SELECT id, address, amount, status, txid, created_at FROM withdrawals WHERE uid = ? ORDER BY created_at DESC LIMIT 30').bind(uid).all(),
    env.DB.prepare('SELECT crystals, pi, created_at FROM conversions WHERE uid = ? ORDER BY created_at DESC LIMIT 20').bind(uid).all(),
    leaderboard(env), treasuryInfo(env),
    env.DB.prepare('SELECT username, created_at, ref_paid FROM users WHERE referred_by = ? ORDER BY created_at DESC LIMIT 50').bind(uid).all(),
  ]);
  const week = weekKey();
  const game = { ...v.state, weeklyScore: u.week === week ? num(u.weekly_score) : 0 };
  return {
    me: { uid, username: u.username, isOwner: isOwner(env, u.username) }, game, fresh: !u.saved_at,
    overrides: { ...overrides(v.ent, v.walletPi, week), lastShopRefill: v.ent.lastShopRefill || 0 },
    payments: pays.results || [], withdrawals: wds.results || [], conversions: convs.results || [], leaderboard: board, ...tre,
    referral: { count: num(u.ref_count), earned: num(u.ref_earned), pending: num(u.ref_pending), referredBy: !!u.referred_by, friends: (friends.results || []).map((f) => ({ name: f.username, joined: f.created_at, bought: !!f.ref_paid })), rewards: { join: REF_JOIN_INVITER, friend: REF_JOIN_FRIEND, firstBuy: REF_FIRST_BUY } },
  };
}

// ---------- Routes ----------
async function route(req, env, url) {
  const p = url.pathname; const m = req.method;
  const body = m === 'POST' || m === 'PUT' ? await req.json().catch(() => ({})) : {};

  if (p === '/api/health') return json({ ok: true, piKey: !!env.PI_API_KEY, db: !!env.DB });

  if (p === '/api/public' && m === 'GET') return json({ leaderboard: await leaderboard(env), ...(await treasuryInfo(env)) });

  if (p === '/api/auth' && m === 'POST') {
    const token = String(body.accessToken || ''); if (!token) return err('Missing access token');
    const res = await fetch(`${PI_API}/me`, { headers: { authorization: `Bearer ${token}` } });
    if (!res.ok) return err('Pi login could not be verified. Please open the app in Pi Browser and try again.', 401);
    const me = await res.json(); if (!me?.uid || !me?.username) return err('Invalid Pi user', 401);
    const ins = await env.DB.prepare('INSERT INTO users (uid, username, created_at) VALUES (?, ?, ?) ON CONFLICT(uid) DO NOTHING').bind(me.uid, me.username, iso()).run();
    if (ins.meta.changes === 0) await env.DB.prepare('UPDATE users SET username = ? WHERE uid = ?').bind(me.username, me.uid).run();
    const ref = String(body.ref || '').trim().replace(/^@/, '').slice(0, 64);
    if (ins.meta.changes === 1 && ref && ref.toLowerCase() !== me.username.toLowerCase()) {
      const inviter = await env.DB.prepare('SELECT uid FROM users WHERE lower(username) = lower(?)').bind(ref).first();
      if (inviter) await env.DB.batch([
        env.DB.prepare('UPDATE users SET referred_by = ?, ref_pending = ref_pending + ? WHERE uid = ?').bind(inviter.uid, REF_JOIN_FRIEND, me.uid),
        env.DB.prepare('UPDATE users SET ref_count = ref_count + 1, ref_pending = ref_pending + ?, ref_earned = ref_earned + ? WHERE uid = ?').bind(REF_JOIN_INVITER, REF_JOIN_INVITER, inviter.uid),
      ]);
    }
    return json({ session: await makeSession(env, me.uid, me.username), ...(await statePayload(env, me.uid)) });
  }

  const s = await readSession(env, req); if (!s) return err('Please log in with Pi again.', 401);
  const uid = s.uid;

  if (p === '/api/state' && m === 'GET') return json(await statePayload(env, uid));

  if (p === '/api/save' && m === 'PUT') {
    const u = await getUser(env, uid); if (!u) return err('Unknown user', 401);
    if (u.saved_at && now() - u.saved_at < 1500) return json({ ok: true, skipped: true });
    const { game, rejected, week } = validateGame(u, body.game || {});
    const credit = num(u.ref_pending);
    if (credit > 0) game.crystals = num(game.crystals) + credit;
    const ok = await saveGame(env, u, game, week);
    if (ok && credit > 0) await env.DB.prepare('UPDATE users SET ref_pending = MAX(0, ref_pending - ?) WHERE uid = ?').bind(credit, uid).run();
    const v = userView(await getUser(env, uid));
    return json({ ok, rejected, game: rejected ? game : undefined, credit: ok && !rejected ? credit : 0, weeklyScore: game.weeklyScore, overrides: overrides(v.ent, v.walletPi, week) });
  }

  if (p === '/api/plan/cancel' && m === 'POST') {
    const u = await getUser(env, uid); const { ent } = userView(u); ent.plan = 'none'; ent.planUntil = 0;
    await env.DB.prepare('UPDATE users SET ent = ? WHERE uid = ?').bind(JSON.stringify(ent), uid).run();
    return json(await statePayload(env, uid));
  }

  // Pi payments: the client creates the payment with Pi.createPayment; the server approves and completes it.
  if (p === '/api/pay/approve' && m === 'POST') {
    const paymentId = String(body.paymentId || ''); if (!paymentId) return err('Missing paymentId');
    const pay = await piFetch(env, `/payments/${encodeURIComponent(paymentId)}`);
    const item = String(pay?.metadata?.item || ''); const info = itemInfo(item);
    if (!info) return err('Unknown item');
    if (pay.user_uid !== uid) return err('This payment belongs to another user', 403);
    if (Math.abs(num(pay.amount) - info.price) > 1e-7) return err('Wrong amount for this item');
    if (item === 'refill') { const { ent } = userView(await getUser(env, uid)); if (now() - (ent.lastShopRefill || 0) < 3600000) return err('Instant Refill is available once per hour.'); }
    if (item === 'tap') { const { ent } = userView(await getUser(env, uid)); if ((ent.shopBonus || 0) >= 500) return err('Tap bonus is already at the +500 cap.'); }
    await env.DB.prepare("INSERT INTO payments (id, uid, username, item, label, amount, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'approved', ?) ON CONFLICT(id) DO NOTHING").bind(paymentId, uid, s.username, item, info.label, info.price, iso()).run();
    if (!pay.status?.developer_approved) await piFetch(env, `/payments/${encodeURIComponent(paymentId)}/approve`, { method: 'POST' });
    return json({ ok: true });
  }

  if ((p === '/api/pay/complete' || p === '/api/pay/incomplete') && m === 'POST') {
    const paymentId = String(body.paymentId || body.payment?.identifier || '');
    const pay = await piFetch(env, `/payments/${encodeURIComponent(paymentId)}`);
    if (pay.user_uid !== uid) return err('This payment belongs to another user', 403);
    const item = String(pay?.metadata?.item || ''); const info = itemInfo(item);
    const txid = String(body.txid || pay.transaction?.txid || '');
    if (!info || Math.abs(num(pay.amount) - info.price) > 1e-7) return err('Payment does not match a shop item');
    if (!txid) {
      if (p === '/api/pay/incomplete') { await piFetch(env, `/payments/${encodeURIComponent(paymentId)}/cancel`, { method: 'POST' }).catch(() => {}); await env.DB.prepare("UPDATE payments SET status = 'cancelled' WHERE id = ?").bind(paymentId).run(); return json({ ok: true, cancelled: true }); }
      return err('Missing transaction id');
    }
    if (!pay.status?.developer_completed) await piFetch(env, `/payments/${encodeURIComponent(paymentId)}/complete`, { method: 'POST', body: JSON.stringify({ txid }) });
    await env.DB.prepare("INSERT INTO payments (id, uid, username, item, label, amount, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'approved', ?) ON CONFLICT(id) DO NOTHING").bind(paymentId, uid, s.username, item, info.label, info.price, iso()).run();
    const r = await env.DB.prepare("UPDATE payments SET status = 'completed', txid = ?, completed_at = ? WHERE id = ? AND status != 'completed'").bind(txid, iso(), paymentId).run();
    if (r.meta.changes === 1) {
      await applyEntitlement(env, uid, item);
      const me2 = await env.DB.prepare('SELECT referred_by, ref_paid FROM users WHERE uid = ?').bind(uid).first();
      if (me2?.referred_by && !me2.ref_paid) {
        const f = await env.DB.prepare('UPDATE users SET ref_paid = 1 WHERE uid = ? AND ref_paid = 0').bind(uid).run();
        if (f.meta.changes === 1) await env.DB.prepare('UPDATE users SET ref_pending = ref_pending + ?, ref_earned = ref_earned + ? WHERE uid = ?').bind(REF_FIRST_BUY, REF_FIRST_BUY, me2.referred_by).run();
      }
    }
    return json({ ok: true, item, ...(await statePayload(env, uid)) });
  }

  if (p === '/api/convert' && m === 'POST') {
    const amt = Math.floor(num(body.crystals));
    if (amt < MIN_CONVERT) return err(`Convert at least ${MIN_CONVERT.toLocaleString('en-US')} crystals.`);
    for (let i = 0; i < 4; i++) {
      let u = await getUser(env, uid);
      if (body.game) { const v = validateGame(u, body.game); if (!v.rejected) { await saveGame(env, u, v.game, v.week); u = await getUser(env, uid); } }
      const { state, walletPi } = userView(u);
      if (num(state.crystals) < amt) return err('Not enough crystals in your saved balance.');
      const pi = r4(amt / CRYSTALS_PER_PI);
      state.crystals = num(state.crystals) - amt;
      const w = { earned: r4(num(walletPi.earned) + pi), available: r4(num(walletPi.available) + pi), withdrawn: r4(num(walletPi.withdrawn)) };
      const r = await env.DB.prepare('UPDATE users SET state = ?, wallet_pi = ?, saved_at = ? WHERE uid = ? AND saved_at = ?').bind(JSON.stringify(state), JSON.stringify(w), now(), uid, u.saved_at).run();
      if (r.meta.changes === 1) { await env.DB.prepare('INSERT INTO conversions (id, uid, crystals, pi, created_at) VALUES (?, ?, ?, ?, ?)').bind(rid('cv'), uid, amt, pi, iso()).run(); return json({ ok: true, pi, ...(await statePayload(env, uid)) }); }
    }
    return err('Busy, please retry.', 409);
  }

  if (p === '/api/withdraw' && m === 'POST') {
    const amt = r4(num(body.amount)); const address = String(body.address || '').trim();
    if (amt < MIN_WITHDRAW) return err(`Minimum withdrawal is ${MIN_WITHDRAW} Pi.`);
    if (!isWallet(address)) return err('Invalid Pi wallet address. Must be G + 55 Base32 characters.');
    const r = await env.DB.prepare("UPDATE users SET wallet_pi = json_set(wallet_pi, '$.available', round(json_extract(wallet_pi, '$.available') - ?, 4)), wallet = ? WHERE uid = ? AND json_extract(wallet_pi, '$.available') >= ?").bind(amt, address, uid, amt - 1e-9).run();
    if (r.meta.changes !== 1) return err('Amount is more than your Available to Withdraw.');
    await env.DB.prepare("INSERT INTO withdrawals (id, uid, username, address, amount, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)").bind(rid('wd'), uid, s.username, address, amt, iso(), iso()).run();
    return json({ ok: true, ...(await statePayload(env, uid)) });
  }

  // ---------- Owner panel ----------
  if (p.startsWith('/api/owner')) {
    if (!isOwner(env, s.username)) return err('Owner only', 403);
    if (p === '/api/owner' && m === 'GET') {
      const [wds, pos, board, tre] = await Promise.all([
        env.DB.prepare('SELECT * FROM withdrawals ORDER BY created_at DESC LIMIT 100').all(),
        env.DB.prepare('SELECT * FROM payouts ORDER BY created_at DESC LIMIT 100').all(),
        env.DB.prepare('SELECT username, weekly_score, wallet FROM users WHERE week = ? AND weekly_score > 0 ORDER BY weekly_score DESC LIMIT 30').bind(weekKey()).all(),
        treasuryInfo(env),
      ]);
      return json({ withdrawals: wds.results || [], payouts: pos.results || [], top30: (board.results || []).map((x) => ({ name: x.username, score: Math.floor(num(x.weekly_score)), wallet: x.wallet || '' })), ...tre });
    }
    if (p === '/api/owner/withdrawal' && m === 'POST') {
      const w = await env.DB.prepare('SELECT * FROM withdrawals WHERE id = ?').bind(String(body.id || '')).first();
      if (!w || w.status !== 'pending') return err('Withdrawal not found or not pending');
      if (body.action === 'sent') {
        if (!isTx(body.txid)) return err('TxID must be exactly 64 hex characters.');
        await env.DB.batch([
          env.DB.prepare("UPDATE withdrawals SET status = 'sent', txid = ?, updated_at = ? WHERE id = ? AND status = 'pending'").bind(String(body.txid).trim(), iso(), w.id),
          env.DB.prepare("UPDATE users SET wallet_pi = json_set(wallet_pi, '$.withdrawn', round(json_extract(wallet_pi, '$.withdrawn') + ?, 4)) WHERE uid = ?").bind(w.amount, w.uid),
        ]);
      } else if (body.action === 'returned') {
        await env.DB.batch([
          env.DB.prepare("UPDATE withdrawals SET status = 'returned', updated_at = ? WHERE id = ? AND status = 'pending'").bind(iso(), w.id),
          env.DB.prepare("UPDATE users SET wallet_pi = json_set(wallet_pi, '$.available', round(json_extract(wallet_pi, '$.available') + ?, 4)) WHERE uid = ?").bind(w.amount, w.uid),
        ]);
      } else return err('Unknown action');
      return json({ ok: true });
    }
    if (p === '/api/owner/payout' && m === 'POST') {
      if (!isTx(body.txid)) return err('TxID must be exactly 64 hex characters.');
      const amount = r4(num(body.amount)); if (amount <= 0) return err('Amount must be more than 0.');
      await env.DB.prepare("INSERT INTO payouts (id, winner, address, amount, txid, status, created_at) VALUES (?, ?, ?, ?, ?, 'sent', ?)").bind(rid('po'), String(body.winner || ''), String(body.address || ''), amount, String(body.txid).trim(), iso()).run();
      return json({ ok: true });
    }
    if (p === '/api/owner/payout/return' && m === 'POST') {
      await env.DB.prepare("UPDATE payouts SET status = 'returned' WHERE id = ?").bind(String(body.id || '')).run();
      return json({ ok: true });
    }
  }
  return err('Not found', 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/validation-key.txt') return env.VALIDATION_KEY ? new Response(String(env.VALIDATION_KEY).trim(), { headers: { 'content-type': 'text/plain' } }) : new Response('Not set', { status: 404 });
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try { return await route(req, env, url); }
    catch (e) { return err(e?.message || 'Server error', 500); }
  },
};
