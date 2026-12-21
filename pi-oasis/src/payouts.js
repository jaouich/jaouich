// App-to-User payouts: weekly prizes and referral withdrawals.
// Runs every hour (Cron Trigger) and can be started by the admin.
//
// Safety:
// - Every payout is a row in `payouts` before any Pi is sent (idempotent, unique per kind/ref/uid).
// - Pi payment ids are saved before the blockchain transaction is sent.
// - Before (re)sending, the app wallet's recent transactions are searched for the
//   payment id in the memo, so a lost response never causes a double payment.
// - The wallet seed stays in the PI_WALLET_SEED secret and is only used to sign here.
import { sendPi, publicKeyOf, HORIZON } from "./stellar.js";

export const MIN_PAYOUT = 0.01; // smaller prizes cost more in fees than they're worth
const PER_RUN = 8; // payouts handled per run (keeps each run short)
const round = (n) => Math.floor(n * 1e7) / 1e7;

// Queue the rows (weekly prizes, referral withdrawals) whether or not the outgoing wallet is set up:
// they wait in the player's box and are only SENT by processPayouts once the wallet works.
export async function queuePayouts(env, d) {
  const now = Date.now();
  // 2) Last week's prizes (once)
  const lastWeek = d.weekId(now - 7 * 86400000);
  const w = await d.one(env, "SELECT * FROM weeks WHERE id = ? AND paid = 0", lastWeek);
  if (w) {
    // Up to 100 winners share the pool by place (d.share). A share too small to send
    // (under MIN_PAYOUT) stays in the pool and rolls into this week's prize.
    const top = await d.all(env, "SELECT uid, score FROM week_scores WHERE week_id = ? AND score > 0 ORDER BY score DESC, updated_at ASC LIMIT 100", lastWeek);
    // Prize Pass: a share is only paid to players with an active pass; the others keep their place but their share rolls over
    const okMain = d.eligible ? await d.eligible(top.map((r) => r.uid), lastWeek + 7 * 86400000) : null;
    const prizes = top.map((r, i) => ({ uid: r.uid, place: i + 1, amount: round(w.prize_pool * d.share(i + 1)) })).filter((p) => p.amount >= MIN_PAYOUT && (!okMain || okMain.has(p.uid)));
    const paid = prizes.reduce((a, p) => a + p.amount, 0);
    const left = Math.max(0, round(w.prize_pool - paid));
    const stmts = prizes.map((p) =>
      env.DB.prepare("INSERT OR IGNORE INTO payouts (id, kind, ref, uid, amount, memo, status, created_at, updated_at) VALUES (?, 'prize', ?, ?, ?, ?, 'new', ?, ?)")
        .bind(crypto.randomUUID(), String(lastWeek), p.uid, p.amount, `Pi Oasis weekly prize #${p.place}`, now, now)
    );
    if (left > 0) stmts.push(env.DB.prepare("INSERT INTO weeks (id, prize_pool, paid) VALUES (?, ?, 0) ON CONFLICT(id) DO UPDATE SET prize_pool = ROUND(prize_pool + excluded.prize_pool, 7)").bind(d.weekId(now), left));
    stmts.push(env.DB.prepare("UPDATE weeks SET paid = ? WHERE id = ?").bind(prizes.length ? 1 : 2, lastWeek)); // 2 = all rolled over
    await env.DB.batch(stmts);
    // tell every winner that the prize is waiting in the box
    if (d.notify && prizes.length) await d.notify(env, prizes.map((p) => ({ uid: p.uid, kind: "piprize", ref: lastWeek, vars: { p: p.place, pi: String(p.amount) } }))).catch((e) => d.logError(env, "payouts: notify", 0, e.message));
  }

  // 2b) Jerry Kombat's own pool: last week's Kombat ranking shares the Kombat-only pool (prize rows use ref "k<week>")
  if (d.kShare) {
    const kLast = d.kWeekId(now - 7 * 86400000);
    const kp = await d.one(env, "SELECT * FROM kombat_pool WHERE week_id = ? AND paid = 0", kLast);
    if (kp) {
      const top = await d.all(env, "SELECT uid, earned FROM kombat_weeks WHERE week_id = ? AND earned > 0 ORDER BY earned DESC, updated_at ASC LIMIT ?", kLast, d.kN);
      const okK = d.eligible ? await d.eligible(top.map((r) => r.uid), kLast + 7 * 86400000) : null;
      const prizes = top.map((r, i) => ({ uid: r.uid, place: i + 1, amount: round(kp.pool * d.kShare(i + 1)) })).filter((p) => p.amount >= MIN_PAYOUT && (!okK || okK.has(p.uid)));
      const left = Math.max(0, round(kp.pool - prizes.reduce((a, p) => a + p.amount, 0)));
      const stmts = prizes.map((p) =>
        env.DB.prepare("INSERT OR IGNORE INTO payouts (id, kind, ref, uid, amount, memo, status, created_at, updated_at) VALUES (?, 'prize', ?, ?, ?, ?, 'new', ?, ?)")
          .bind(crypto.randomUUID(), "k" + kLast, p.uid, p.amount, `Jerry Kombat weekly prize #${p.place}`, now, now));
      if (left > 0) stmts.push(env.DB.prepare("INSERT INTO kombat_pool (week_id, pool, paid) VALUES (?, ?, 0) ON CONFLICT(week_id) DO UPDATE SET pool = ROUND(pool + excluded.pool, 7)").bind(d.kWeekId(now), left));
      stmts.push(env.DB.prepare("UPDATE kombat_pool SET paid = ? WHERE week_id = ?").bind(prizes.length ? 1 : 2, kLast));
      await env.DB.batch(stmts);
      if (d.notify && prizes.length) await d.notify(env, prizes.map((p) => ({ uid: p.uid, kind: "piprize", ref: "k" + kLast, vars: { p: p.place, pi: String(p.amount) } }))).catch((e) => d.logError(env, "payouts: kombat notify", 0, e.message));
    }
  }

  // 3) Referral withdrawals waiting
  const wd = await d.all(env, "SELECT * FROM withdrawals WHERE status = 'pending' ORDER BY created_at LIMIT 20");
  for (const x of wd) {
    await env.DB.batch([
      env.DB.prepare("INSERT OR IGNORE INTO payouts (id, kind, ref, uid, amount, memo, status, created_at, updated_at) VALUES (?, 'withdraw', ?, ?, ?, 'Pi Oasis referral rewards', 'new', ?, ?)")
        .bind(crypto.randomUUID(), x.id, x.uid, x.amount, now, now),
      env.DB.prepare("UPDATE withdrawals SET status = 'processing' WHERE id = ?").bind(x.id),
    ]);
  }

}

export async function processPayouts(env, d) {
  await queuePayouts(env, d).catch((e) => d.logError(env, "payouts: queue", 0, e.message));
  if (!env.PI_WALLET_SEED || !env.PI_NETWORK_API_KEY) return { skipped: "PI_WALLET_SEED or PI_NETWORK_API_KEY not set" };
  const now = Date.now();
  const report = { resumed: 0, created: 0, completed: 0, failed: 0 };
  let appAddress;
  try {
    appAddress = await publicKeyOf(env.PI_WALLET_SEED);
  } catch (e) {
    await d.logError(env, "payouts: PI_WALLET_SEED", 0, "not a valid S... wallet secret");
    return { skipped: "invalid PI_WALLET_SEED" };
  }

  // 1) Finish A2U payments Pi still has open (e.g. a previous run stopped half way)
  try {
    const inc = await d.pi(env, "/payments/incomplete_server_payments");
    for (const p of inc.incomplete_server_payments || []) {
      // One stuck payment must not stop the others
      try {
        await finishPayment(env, d, p, appAddress);
        report.resumed++;
      } catch (e) {
        report.failed++;
        const po = await d.one(env, "SELECT * FROM payouts WHERE pi_payment_id = ?", p.identifier);
        if (po) await failPayout(env, d, po, e);
        else await d.logError(env, "payouts: resume " + p.identifier, 0, String(e && e.message || e));
      }
    }
  } catch (e) {
    await d.logError(env, "payouts: resume", 0, e.message);
  }

  // 4) Send. A2U_LIVE = "0": the app's outgoing wallet is still waiting for Pi's approval, so
  // payouts stay queued ('new') and go out on their own once it is approved and A2U_LIVE is removed.
  if (env.A2U_LIVE === "0") return { ...report, held: true };
  // a run that stopped half way leaves its claim behind: free it after 10 minutes
  await d.run(env, "UPDATE payouts SET status = 'new' WHERE status = 'sending' AND pi_payment_id IS NULL AND updated_at < ?", now - 10 * 60e3);
  const todo = await d.all(env, "SELECT * FROM payouts WHERE status IN ('new', 'created') AND req_at IS NULL ORDER BY tries ASC, created_at LIMIT ?", PER_RUN);
  for (const po of todo) {
    try {
      let p;
      if (!po.pi_payment_id) {
        // Claim the row first: two runs at the same time (cron, withdraw, admin) must not create two Pi payments
        const claim = await d.run(env, "UPDATE payouts SET status = 'sending', updated_at = ? WHERE id = ? AND status = 'new' AND pi_payment_id IS NULL", Date.now(), po.id);
        if (!claim.meta.changes) continue;
        // Create the Pi payment and save its id before sending anything
        p = await d.pi(env, "/payments", {
          method: "POST",
          body: { payment: { amount: po.amount, memo: po.memo, metadata: { kind: po.kind, ref: po.ref }, uid: po.uid } },
        });
        await d.run(env, "UPDATE payouts SET pi_payment_id = ?, status = 'created', updated_at = ? WHERE id = ?", p.identifier, Date.now(), po.id);
        report.created++;
      } else {
        p = await d.pi(env, `/payments/${encodeURIComponent(po.pi_payment_id)}`);
      }
      await finishPayment(env, d, p, appAddress);
      report.completed++;
    } catch (e) {
      report.failed++;
      await failPayout(env, d, po, e);
    }
  }
  return report;
}

// Sends the blockchain transaction (if not already sent) and completes the Pi payment
async function finishPayment(env, d, p, appAddress) {
  if (p.status?.developer_completed) return markDone(env, d, p.identifier, p.transaction?.txid);
  if (p.status?.cancelled) {
    await d.run(env, "UPDATE payouts SET status = 'failed', error = 'cancelled by Pi', updated_at = ? WHERE pi_payment_id = ?", Date.now(), p.identifier);
    return;
  }
  if (p.from_address && p.from_address !== appAddress) throw new Error("PI_WALLET_SEED does not match the app wallet");
  if (Number(p.amount) <= 0) throw new Error("bad amount");
  let txid = p.transaction?.txid || (await findTxByMemo(p.network, appAddress, p.identifier));
  if (!txid) {
    txid = await sendPi({ seed: env.PI_WALLET_SEED, from: appAddress, to: p.to_address, amount: p.amount, memo: p.identifier, network: p.network });
  }
  await d.run(env, "UPDATE payouts SET txid = ?, status = 'sent', updated_at = ? WHERE pi_payment_id = ?", txid, Date.now(), p.identifier);
  await d.pi(env, `/payments/${encodeURIComponent(p.identifier)}/complete`, { method: "POST", body: { txid } });
  await markDone(env, d, p.identifier, txid);
}

async function markDone(env, d, piPaymentId, txid) {
  const po = await d.one(env, "SELECT * FROM payouts WHERE pi_payment_id = ?", piPaymentId);
  await d.run(env, "UPDATE payouts SET status = 'completed', txid = COALESCE(?, txid), updated_at = ? WHERE pi_payment_id = ?", txid || null, Date.now(), piPaymentId);
  if (po && po.kind === "withdraw") await d.run(env, "UPDATE withdrawals SET status = 'paid' WHERE id = ?", po.ref);
}

// Looks for an already-submitted transaction whose memo is this Pi payment id
async function findTxByMemo(network, address, memo) {
  const horizon = HORIZON[network];
  if (!horizon) return null;
  const r = await fetch(`${horizon}/accounts/${address}/transactions?order=desc&limit=50`);
  if (!r.ok) return null;
  const data = await r.json().catch(() => ({}));
  const hit = (data._embedded?.records || []).find((t) => t.memo === memo && t.successful !== false);
  return hit ? hit.hash : null;
}

async function failPayout(env, d, po, e) {
  const msg = String((e && (e.detail || e.message)) || e).slice(0, 300);
  await d.logError(env, `payout ${po.kind} ${po.amount} Pi`, 0, msg);
  // Created but nothing sent yet: retry next run. Not even created after 3 tries: give up.
  const tries = (po.tries || 0) + 1;
  // A gift is only a test: if the player's Testnet wallet can't receive it (e.g. never opened),
  // cancel it at Pi right away (or after 3 tries) so it never blocks the gifts to other players.
  const noWallet = /op_no_destination|not found|Pi API 4\d\d/i.test(msg);
  if (po.kind === "gift" && (noWallet || tries >= 3)) {
    if (po.pi_payment_id) {
      try { await d.pi(env, `/payments/${encodeURIComponent(po.pi_payment_id)}/cancel`, { method: "POST", body: {} }); } catch (e2) {}
    }
    await d.run(env, "UPDATE payouts SET tries = ?, error = ?, status = 'failed', updated_at = ? WHERE id = ?", tries, msg, Date.now(), po.id);
    return;
  }
  const giveUp = !po.pi_payment_id && tries >= 3;
  await d.run(env, "UPDATE payouts SET tries = ?, error = ?, status = ?, updated_at = ? WHERE id = ?", tries, msg, giveUp ? "failed" : po.status, Date.now(), po.id);
  if (giveUp && po.kind === "withdraw") {
    // Give the balance back (referral or market sales) so the player can try again later
    const wd = await d.one(env, "SELECT src FROM withdrawals WHERE id = ?", po.ref);
    const col = wd && wd.src === "mk" ? "mk_balance" : "ref_balance";
    await env.DB.batch([
      env.DB.prepare(`UPDATE users SET ${col} = ROUND(${col} + ?, 7) WHERE uid = ?`).bind(po.amount, po.uid),
      env.DB.prepare("UPDATE withdrawals SET status = 'failed' WHERE id = ?").bind(po.ref),
    ]);
  }
}
