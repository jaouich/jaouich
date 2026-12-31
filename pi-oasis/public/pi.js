// Connects the game to the Pi SDK and our server.
// Outside Pi Browser the game runs as a local demo (no sign-in, no payments).
(function () {
  const cfg = window.OASIS_CONFIG;
  let piReady = false;
  let user = null; // { username } as verified by our server via App Studio
  let session = null; // our server's session token

  function api(path, body) {
    return fetch(cfg.API_BASE + path, {
      method: body ? "POST" : "GET",
      headers: Object.assign(
        { "Content-Type": "application/json" },
        session ? { Authorization: "Bearer " + session } : {}
      ),
      body: body ? JSON.stringify(body) : undefined,
    }).then(async (r) => {
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        const code = data.error || "server";
        const msg = I18N.has("t." + code) ? I18N.t("t." + code, data.vars) : I18N.t("e." + code, data.vars);
        throw Object.assign(new Error(msg), { code, data });
      }
      return data;
    });
  }

  function withTimeout(promise, ms) {
    return Promise.race([
      promise,
      new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms)),
    ]);
  }

  // Pi.init must finish before Pi.authenticate. The Pi Sandbox (developer testing on a computer,
  // sandbox.minepi.com) shows the app inside a frame: tell the SDK, or sign-in never answers.
  const inFrame = (() => { try { return window.top !== window.self; } catch (e) { return true; } })();
  const sandbox = /[?&]sandbox=1\b/.test(location.search) || (inFrame && /sandbox\.minepi\.com/.test(document.referrer || ""));
  window.PI_SANDBOX = sandbox;
  // The Pi SDK script loads asynchronously (it must not block the page): wait for it here
  const sdkReady = new Promise((res) => {
    if (window.Pi) return res(true);
    const el = document.getElementById("piSdk");
    if (!el) return res(false);
    el.addEventListener("load", () => res(!!window.Pi));
    el.addEventListener("error", () => res(false));
    setTimeout(() => res(!!window.Pi), 10000);
  });
  const initDone = (async () => {
    if (!(await sdkReady) || !window.Pi) return false;
    try {
      await window.Pi.init({ version: "2.0", sandbox });
      piReady = true;
      return true;
    } catch (e) {
      console.warn("Pi SDK init failed", e);
      return false;
    }
  })();

  // A payment that didn't finish earlier (e.g. connection lost): let the server complete it
  function onIncompletePaymentFound(payment) {
    return api("/api/payments/incomplete", { payment }).catch(console.error);
  }

  let pending = null;
  function login() {
    return (pending ||= doLogin().finally(() => { pending = null; }));
  }
  async function doLogin() {
    if (!(await initDone)) throw new Error(I18N.t("t.openInPi"));
    let ref = null;
    try { ref = new URLSearchParams(location.search).get("ref") || localStorage.getItem("oasis_ref"); } catch {}
    // "payments" scope is required for the VIP subscription (Pi.createPayment).
    // "in_app_notifications": weekly prizes, sold offers and a daily reminder in the Pi app's
    // Notification Center. An older Pi Browser that doesn't know it gets the other scopes only.
    const scopes = ["username", "payments", "wallet_address"];
    let auth;
    try { auth = await withTimeout(window.Pi.authenticate([...scopes, "in_app_notifications"], onIncompletePaymentFound), 120000); }
    catch (e) { auth = await withTimeout(window.Pi.authenticate(scopes, onIncompletePaymentFound), 120000); }
    // Only the accessToken is sent. The server exchanges it with App Studio
    // and trusts only the identity App Studio returns (uid/username here are ignored).
    const res = await api("/api/auth", { accessToken: auth.accessToken, ref, lang: I18N.lang });
    session = res.session;
    user = res.user;
    return res;
  }

  // Buys a membership period (bronze 120 / silver 60 / gold 30 days) ("bronze" | "silver" | "gold"). The server checks the price.
  function buyVip(tierId) {
    const tier = window.OasisLogic.TIERS.find((x) => x.id === tierId && x.price);
    if (!tier) return Promise.reject(new Error(I18N.t("e.payment")));
    return pay({
      amount: tier.price,
      memo: `Pi Oasis – ${tier.id[0].toUpperCase() + tier.id.slice(1)} membership (${window.OasisLogic.tierDays(tier)} days)`,
      metadata: { type: "vip_month", tier: tier.id },
    });
  }
  // Partner card: bought once, kept for good
  function buyPartner() {
    return pay({ amount: window.OasisLogic.PARTNER_PI, memo: "Pi Oasis – Partner card", metadata: { type: "partner" } });
  }
  // Date shop: 5000 dates per 1 Pi
  function buyDates(packId) {
    const pack = window.OasisLogic.PACKS.find((x) => x.id === packId);
    if (!pack) return Promise.reject(new Error(I18N.t("e.payment")));
    return pay({ amount: pack.price, memo: `Pi Oasis – ${pack.dates} dates`, metadata: { type: "dates", pack: pack.id } });
  }
  // Free support: any whole amount from 1 Pi
  function buySupportFree(n) {
    const F = window.OasisLogic.SUPPORT_FREE;
    n = Math.floor(Number(n));
    if (!(n >= F.MIN && n <= F.MAX)) return Promise.reject(new Error(I18N.t("e.sf.amount")));
    return pay({ amount: n, memo: `Jerry Development – support ${n} Pi`, metadata: { type: "supfree", amt: n } });
  }
  // A House (alliance): 10 Pi, or 1 Pi for players who already supported with 10 Pi or more
  function buyBbox(tier) {
    return pay({ amount: tier, memo: `Pi Oasis Black Box ${tier}`, metadata: { type: "bbox", tier } });
  }
  function buyCar(tier, price) {
    return pay({ amount: price, memo: `Pi Oasis Collector Car ${tier}`, metadata: { type: "car", tier } });
  }
  function buyHouse(name, emoji, fee) {
    return pay({ amount: fee, memo: `Pi Oasis House ${name}`, metadata: { type: "house", name, emoji, fee } });
  }
  // VIP Club: 30 days for 5 Pi
  function buyVipc() {
    return pay({ amount: window.VipLogic.VIPC.PRICE, memo: "Pi Oasis VIP Club - 30 days", metadata: { type: "vipclub" } });
  }
  // Prize Pass: 1 Pi for 30 days (needed to be paid Pi prizes; playing and ranking stay free)
  function buyPass(price) {
    return pay({ amount: price, memo: "Pi Oasis Prize Pass - 30 days", metadata: { type: "prizepass" } });
  }
  // Beginner offer: 1 Pi once per player (plain in-game items)
  function buyStarter(price) {
    return pay({ amount: price, memo: "Pi Oasis Starter pack", metadata: { type: "starter" } });
  }
  // Yield multiplier: x2 / x3 / x10 for a fixed number of days
  function buyMult(id) {
    const m = window.OasisLogic.multById(id);
    if (!m) return Promise.reject(new Error(I18N.t("e.payment")));
    return pay({ amount: m.price, memo: `Pi Oasis yield ${m.id} - ${m.days} days`, metadata: { type: "mult", mult: m.id } });
  }
  // Royal card: one numbered copy, seen before paying
  function buyRoyal(tier, ed) {
    const t = window.OasisLogic.ROYAL.tierById(tier);
    if (!t || !(ed >= 1)) return Promise.reject(new Error(I18N.t("e.payment")));
    return pay({ amount: window.OasisLogic.ROYAL.priceOf(tier, ed), memo: `Pi Oasis royal card ${tier} #${ed}`, metadata: { type: "royal", tier, ed } });
  }
  // Founding supporter (support, not an investment)
  function buySupporter(id) {
    const s = window.OasisLogic.SUPPORTER.find((x) => x.id === id);
    if (!s) return Promise.reject(new Error(I18N.t("e.payment")));
    return pay({ amount: s.price, memo: `Jerry Development – founding supporter ${s.price} Pi`, metadata: { type: "sup", pack: s.id } });
  }
  // Level-up packs
  function buyLevel(packId) {
    const pack = window.OasisLogic.LEVEL_PACKS.find((x) => x.id === packId);
    if (!pack) return Promise.reject(new Error(I18N.t("e.payment")));
    return pay({ amount: pack.price, memo: `Pi Oasis – level-up pack ${pack.price} Pi`, metadata: { type: "lvl", pack: pack.id } });
  }
  // Camel Derby: golden feed or a new racing camel
  function buyDerby(o) {
    const D = window.DerbyLogic;
    const price = o.kind === "feed" ? (D.FEED_PACKS.find((x) => x.id === o.pack) || {}).price : (D.BREEDS.find((x) => x.id === o.breed) || {}).price;
    if (!price) return Promise.reject(new Error(I18N.t("e.payment")));
    return pay({ amount: price, memo: `Camel Derby – ${o.kind === "feed" ? o.pack : o.breed}`, metadata: { type: "derby", ...o } });
  }
  // Desert Jam helpers (digital items): the price comes from the shared logic, the server checks it again
  function buyJam(pack) {
    const pk = window.JamLogic && window.JamLogic.packById(pack);
    if (!pk) return Promise.reject(new Error(I18N.t("e.payment")));
    return pay({ amount: pk.price, memo: `Desert Jam – ${pack}`, metadata: { type: "jam", pack } });
  }
  // Pi Oasis - Farm. Build. Play. items (digital): the price comes from the shared logic, the server checks it again
  function buyOfarm(pack) {
    const pk = window.OFarmLogic && window.OFarmLogic.packById(pack);
    if (!pk) return Promise.reject(new Error(I18N.t("e.payment")));
    return pay({ amount: pk.price, memo: `Pi Oasis Farm – ${pk.name}`, metadata: { type: "ofarm", pack } });
  }
  // Camel Express items (digital: continue tokens, camel looks, run helpers): the price comes from the shared logic, the server checks it again
  function buyExpress(pack) {
    const pk = window.ExpressLogic && window.ExpressLogic.packById(pack);
    if (!pk) return Promise.reject(new Error(I18N.t("e.payment")));
    return pay({ amount: pk.price, memo: `Camel Express – ${pack}`, metadata: { type: "express", pack } });
  }
  // Desert Race items (digital): the price comes from the shared logic, the server checks it again
  function buyRally(pack) {
    const pk = window.RallyLogic && window.RallyLogic.packById(pack);
    if (!pk) return Promise.reject(new Error(I18N.t("e.payment")));
    return pay({ amount: pk.price, memo: `Desert Race – ${pack}`, metadata: { type: "rally", pack } });
  }
  // testJRY store (Testnet): pay Test-Pi, receive testJRY in the saved wallet
  function buyJry(pi) {
    return pay({ amount: pi, memo: `Pi Oasis – testJRY for ${pi} Test-Pi`, metadata: { type: "jry", pi } });
  }
  // Kombat coins: 200,000 per Pi
  function buyCoins(packId) {
    const pack = window.KombatLogic.COIN_PACKS.find((x) => x.id === packId);
    if (!pack) return Promise.reject(new Error(I18N.t("e.payment")));
    return pay({ amount: pack.price, memo: `Jerry Kombat – ${pack.coins} coins`, metadata: { type: "kcoins", pack: pack.id } });
  }
  // Palm boosts (hit power, energy tank, instant refill): the server checks the price again
  function buyPalm(kind, pack) {
    const PP = window.OasisLogic.PALMPI, pk = kind === "hit" ? PP.hitPack(pack) : kind === "cap" ? PP.capPack(pack) : kind === "regen" ? { price: PP.REGEN_PRICE } : kind === "lvl" ? { price: PP.LVL_PRICE } : { price: PP.FILL_PRICE };
    if (!pk) return Promise.reject(new Error(I18N.t("e.payment")));
    return pay({ amount: pk.price, memo: `Pi Oasis palm – ${kind}`, metadata: { type: "palm", kind, pack: pack || null } });
  }
  // Extra granary slots: 1 Pi each, the server checks the amount again
  function buySlots(n) {
    const SP = window.OasisLogic.STAKEPI;
    if (!SP.ok(n)) return Promise.reject(new Error(I18N.t("e.payment")));
    return pay({ amount: SP.cost(n), memo: `Pi Oasis – ${n} granary slots`, metadata: { type: "slots", n } });
  }
  // Extra daily stakes: 1 Pi = 20, 5 Pi = 100, 10 Pi = 200 (the server checks the amount again)
  function buyStakes(packId) {
    const pk = window.OasisLogic.STAKEDAY.pack(packId);
    if (!pk) return Promise.reject(new Error(I18N.t("e.payment")));
    return pay({ amount: pk.price, memo: `Pi Oasis – ${pk.n} extra stakes`, metadata: { type: "stakes", pack: pk.id } });
  }
  // Jerry Assistant: 5 Pi for 30 days (the server checks the amount again)
  function buyAssist() {
    const AS = window.OasisLogic.ASSIST;
    return pay({ amount: AS.PRICE, memo: "Pi Oasis – Jerry Assistant 30 days", metadata: { type: "assist" } });
  }
  // Stake cap pass: 5 Pi per step (+1 billion dates per deposit), the server checks the amount again
  function buyStakeCap(n) {
    const SC = window.OasisLogic.STAKECAP;
    if (!SC.ok(n)) return Promise.reject(new Error(I18N.t("e.payment")));
    return pay({ amount: SC.cost(n), memo: `Pi Oasis – granary cap x${n}`, metadata: { type: "stakecap", n } });
  }
  // Lucky wheel: 20 spins for 1 Pi
  function buySpins() {
    const W = window.OasisLogic.WHEEL;
    return pay({ amount: W.PRICE, memo: `Pi Oasis – ${W.SPINS} wheel spins`, metadata: { type: "spins" } });
  }
  // Business showcase: pay for a listing (the owner reviews it before it is shown)
  function buySponsor(id, plan) {
    return pay({ amount: plan.price, memo: `Pi Oasis showcase – ${plan.days} days`, metadata: { type: "sponsor", ad: id, plan: plan.id } });
  }
  // Points market: pay the seller's price for one offer
  function buyMk(o) {
    return pay({ amount: o.pi, memo: `Pi Oasis market #${o.id}`, metadata: { type: "mk", offer: o.id } });
  }
  // JRY, the in-game currency
  function buyJryPts(packId) {
    const pack = window.KombatLogic.JRYP.PACKS.find((x) => x.id === packId);
    if (!pack) return Promise.reject(new Error(I18N.t("e.payment")));
    return pay({ amount: pack.price, memo: `Jerry Development – ${pack.jry} JRY`, metadata: { type: "jrypts", pack: pack.id } });
  }
  // Players' testJRY market: pay the seller's price for one offer
  function buyOffer(o) {
    return pay({ amount: o.pi, memo: `testJRY market #${o.id}`, metadata: { type: "p2p", offer: o.id } });
  }
  let payOpen = true; // false on Mainnet until the app wallet is approved (set from the account)
  // What can be paid from the Pi waiting in the player's box (the server decides again)
  const BOX_OK = ["car", "bbox", "house", "vip_month", "dates", "spins", "jrypts", "kcoins", "kup", "derby", "royal", "lvl", "mult", "vipclub"];
  function choosePay(have, price) {
    return new Promise((resolve) => {
      const t = (k, v) => I18N.t(k, v), d = document.createElement("div");
      d.className = "ask-bg";
      d.innerHTML = `<div class="ask-card"><h3>🎁 ${t("box.pay.t")}</h3><p>${t("box.pay.d", { a: Math.round(have * 1000) / 1000, p: price })}</p>
        <div class="ask-btns"><button class="btn gold" data-c="box" type="button">${t("box.pay.box")}</button><button class="btn" data-c="pi" type="button">${t("box.pay.pi")}</button><button class="btn secondary" data-c="x" type="button">${t("lw.close")}</button></div></div>`;
      d.addEventListener("click", (e) => { const b = e.target.closest("[data-c]"); if (!b && e.target !== d) return; d.remove(); resolve(b ? b.dataset.c : "x"); });
      document.body.appendChild(d);
    });
  }
  async function pay(paymentData) {
    const acc = window.OasisGame && window.OasisGame.account, type = (paymentData.metadata && paymentData.metadata.type) || "vip_month";
    if (acc && session && acc.piWaiting >= paymentData.amount - 1e-9 && BOX_OK.includes(type)) {
      const c = await choosePay(acc.piWaiting, paymentData.amount);
      if (c === "x") throw new Error(I18N.t("t.cancelled"));
      if (c === "box") return api("/api/box/spend", { metadata: paymentData.metadata, amount: paymentData.amount });
    }
    return payPi(paymentData);
  }
  function payPi(paymentData) {
    return new Promise((resolve, reject) => {
      if (!piReady || !session) return reject(new Error(I18N.t("t.loginFirst")));
      if (!payOpen) return reject(new Error(I18N.t("e.payClosed")));
      window.Pi.createPayment(
        paymentData,
        {
          onReadyForServerApproval: (paymentId) =>
            api("/api/payments/approve", { paymentId }).catch((e) => {
              console.error("approve failed", e.code);
              reject(e);
            }),
          onReadyForServerCompletion: (paymentId, txid) =>
            api("/api/payments/complete", { paymentId, txid }).then(resolve, reject),
          onCancel: () => reject(new Error(I18N.t("e.cancelled"))),
          onError: () => reject(new Error(I18N.t("e.payment"))),
        }
      );
    });
  }

  // Rewarded ad (Pi Ad Network). Returns the adId when fully watched, otherwise null.
  // The server double-checks the adId with Pi before giving the reward.
  // Why ads can or can't play right now (shown on the Jerry Media Earnings page)
  // ok | nopi (not in Pi Browser) | old (Pi Browser too old) | pending (Pi hasn't enabled ads for this app yet)
  async function adsStatus() {
    if (!(await initDone) || !window.Pi || !window.Pi.Ads) return { s: "nopi" };
    try {
      if (window.Pi.nativeFeaturesList) {
        const f = await withTimeout(window.Pi.nativeFeaturesList(), 6000);
        if (Array.isArray(f) && !f.includes("ad_network")) return { s: "old" };
      }
      const ready = await withTimeout(window.Pi.Ads.isAdReady("rewarded"), 8000);
      if (ready && ready.ready) return { s: "ok" };
      const req = await withTimeout(window.Pi.Ads.requestAd("rewarded"), 12000);
      return req && req.result === "AD_LOADED" ? { s: "ok" } : { s: "pending", code: (req && req.result) || "" };
    } catch (e) { return { s: "pending", code: String((e && e.message) || e).slice(0, 60) }; }
  }
  async function showRewardedAd() {
    try {
      if (!piReady || !window.Pi.Ads) return null;
      const ready = await window.Pi.Ads.isAdReady("rewarded");
      if (!ready.ready) {
        const req = await window.Pi.Ads.requestAd("rewarded");
        if (req.result !== "AD_LOADED") return null;
      }
      const res = await window.Pi.Ads.showAd("rewarded");
      return res.result === "AD_REWARDED" ? res.adId || null : null;
    } catch (e) {
      console.warn("ad error", e);
      return null;
    }
  }

  // Interstitial ad at a natural break (end of a race or a mini-game): at most one every
  // INTER_EVERY breaks and never twice within INTER_GAP, only if Pi has an ad ready. No reward,
  // so nothing to verify; if no ad is ready the game simply goes on.
  const INTER_EVERY = 3, INTER_GAP = 180000;
  let interN = 0, interAt = 0;
  async function maybeInterstitial() {
    try {
      if (!piReady || !session || !window.Pi.Ads) return false;
      if (++interN % INTER_EVERY !== 0 || Date.now() - interAt < INTER_GAP) return false;
      const ready = await withTimeout(window.Pi.Ads.isAdReady("interstitial"), 3000);
      if (!ready || !ready.ready) return false;
      interAt = Date.now();
      await window.Pi.Ads.showAd("interstitial");
      return true;
    } catch (e) { return false; }
  }

  window.PiBridge = {
    maybeInterstitial,
    get user() { return user; },
    get loggedIn() { return !!session; },
    get piAvailable() { return piReady; },
    login,
    buyVip,
    buyDates,
    buyDerby,
    derby: () => api("/api/derby"),
    derbyTrain: (stat, feed) => api("/api/derby/train", { stat, feed }),
    derbyRace: (tactic, adId) => api("/api/derby/race", { tactic, adId }),
    derbySelect: (i) => api("/api/derby/select", { i }),
    derbyRename: (i, name) => api("/api/derby/rename", { i, name }),
    buyJam,
    buyExpress,
    ofarm: () => api("/api/ofarm"),
    ofarmSave: (st) => api("/api/ofarm/save", { st }),
    buyOfarm,
    express: () => api("/api/express"),
    expressEquip: (skin) => api("/api/express/equip", { skin }),
    expressUse: () => api("/api/express/use"),
    expressStart: () => api("/api/express/start"),
    expressFinish: (ev) => api("/api/express/finish", { ev }),
    buyRally,
    events: () => api("/api/events"),
    eventsClaim: (id) => api("/api/events/claim", { id }),
    rally: () => api("/api/rally"),
    rallyRace: (o) => api("/api/rally/race", o),
    rallyTrain: (stat, part) => api("/api/rally/train", { stat, part: !!part }),
    rallySelect: (i) => api("/api/rally/select", { i }),
    rallyGift: () => api("/api/rally/gift", {}),
    rallyAd: (adId) => api("/api/rally/ad", { adId }),
    jam: () => api("/api/jam"),
    jamStart: (n) => api("/api/jam/start", { n }),
    jamFinish: (moves) => api("/api/jam/finish", { moves }),
    jamSkip: () => api("/api/jam/skip", {}),
    jamGift: () => api("/api/jam/gift", {}),
    jamAd: (adId) => api("/api/jam/ad", { adId }),
    buyLevel,
    buySupporter,
    buyRoyal,
    buySupportFree,
    royal: () => api("/api/royal"),
    svc: () => api("/api/svc"),
    arena: () => api("/api/arena"),
    arenaQueue: (o) => api("/api/arena/queue", o),
    arenaRoom: (o) => api("/api/arena/room", o),
    arenaMove: (o) => api("/api/arena/move", o),
    arenaMatch: (o) => api("/api/arena/match?" + (o.code ? "code=" + encodeURIComponent(o.code) : "id=" + o.id)),
    arenaTop: () => api("/api/arena/top"),
    chatRooms: () => api("/api/chat/rooms"),
    chatMsgs: (room, since) => api("/api/chat/msgs?room=" + encodeURIComponent(room) + "&since=" + (since || 0)),
    chatSend: (room, text) => api("/api/chat/send", { room, text }),
    chatBlock: (user, on) => api("/api/chat/block", { user, on }),
    chatReport: (msg) => api("/api/chat/report", { msg }),
    adminChat: (o) => api("/api/admin/chat", o),
    mag: () => api("/api/mag"),
    dplan: () => api("/api/dplan"),
    fm: () => api("/api/friends/chests"),
    fmClaim: (n) => api("/api/friends/claim", { n }),
    surprise: () => api("/api/surprise"),
    surpriseOpen: () => api("/api/surprise", {}),
    dplanClaim: () => api("/api/dplan/claim", {}),
    assist: () => api("/api/assist"),
    assistSet: (o) => api("/api/assist/set", o),
    assistRun: () => api("/api/assist/run", {}),
    robots: () => api("/api/robots"),
    robotsAct: (o) => api("/api/robots/act", o),
    robotsMarket: () => api("/api/robots/market"),
    robotsMarketList: (o) => api("/api/robots/market/list", o),
    robotsMarketBuy: (o) => api("/api/robots/market/buy", o),
    robotsMarketCancel: (o) => api("/api/robots/market/cancel", o),
    robotsMarketCollect: () => api("/api/robots/market/collect", {}),
    robotsSwapNew: (o) => api("/api/robots/swap/new", o),
    robotsSwapAccept: (o) => api("/api/robots/swap/accept", o),
    robotsSwapCancel: (o) => api("/api/robots/swap/cancel", o),
    robotsTop: () => api("/api/robots/top"),
    robotsMap: () => api("/api/robots/map"),
    robotsAlliances: () => api("/api/robots/alliances"),
    castle: () => api("/api/castle"),
    vipc: () => api("/api/vipc"),
    adminVipc: (username, days) => api("/api/admin/vipc", { username, days }),
    vipcVoyage: (b) => api("/api/vipc/voyage", b),
    vipcPuzzle: (k) => api("/api/vipc/puzzle?k=" + k),
    vipcPuzzleSend: (k, answers) => api("/api/vipc/puzzle", { k, answers }),
    vipcQuiz: () => api("/api/vipc/quiz"),
    vipcQuizSend: (answers) => api("/api/vipc/quiz", { answers }),
    castleFinish: (map, log, endless) => api("/api/castle/finish", { map, log, endless: !!endless }),
    castleTop: () => api("/api/castle/top"),
    box: () => api("/api/box"),
    gift: (o) => api("/api/gift", o),
    catalog: (u) => api("/api/catalog" + (u ? "?u=" + encodeURIComponent(u) : "")),
    catalogClaim: (key) => api("/api/catalog/claim", { key }),
    svcRequest: (o) => api("/api/svc/request", o),
    adminSvc: (o) => api("/api/admin/svc", o),
    royalClaim: () => api("/api/royal/claim", {}),
    royalList: (card, pi) => api("/api/royal/list", { card, pi }),
    royalUnlist: (card) => api("/api/royal/unlist", { card }),
    supporters: () => api("/api/supporters"),
    buyJry,
    buyCoins,
    buyJryPts,
    buySpins, buyPalm, buySlots, buyStakes, buyStakeCap, buyAssist,
    setPayOpen: (v) => { payOpen = v !== false; },
    buyMk,
    buyPartner,
    buyMult,
    buyVipc,
    buyPass,
    buyStarter,
    buyCar,
    cars: () => api("/api/cars"),
    crypto: () => api("/api/crypto"),
    cryptoClaim: (b) => api("/api/crypto/claim", b),
    board: () => api("/api/board"),
    boardPlace: (item, slot) => api("/api/board/place", { item, slot }),
    boardRemove: (item) => api("/api/board/remove", { item }),
    boardCollect: () => api("/api/board/collect", {}),
    boardMerge: (a, b) => api("/api/board/merge", { a, b }),
    fireside: () => api("/api/fireside"),
    firesideJoin: () => api("/api/fireside/join", {}),
    firesideSubmit: (url) => api("/api/fireside/submit", { url }),
    refRace: () => api("/api/ref/race"),
    ownerPi: () => api("/api/admin/pi-winners"),
    ownerPaid: (username, txid, noProof) => api("/api/admin/pi-winners/paid-user", { username, txid, noProof: !!noProof }),
    ownerBack: (username) => api("/api/admin/pi-winners/unrequest", { username }),
    pay: () => api("/api/pay"),
    piWithdraw: () => api("/api/pi/withdraw", {}),
    wallet: (address) => api("/api/wallet", { address }),
    carMk: () => api("/api/carmarket"),
    carList: (car, price, cur) => api("/api/carmarket/list", { car, price, cur }),
    carCancel: (id) => api("/api/carmarket/cancel", { id }),
    carBuy: (id) => api("/api/carmarket/buy", { id }),
    buyBbox,
    bbox: () => api("/api/bbox"),
    bboxBurn: (id) => api("/api/bbox/burn", { id }),
    buyHouse,
    wheelSpin: () => api("/api/wheel/spin", {}),
    earnAd: (adId) => api("/api/earn/ad", { adId }),
    earnTop: () => api("/api/earn/top"),
    arcade: () => api("/api/arcade"),
    redeemCode: (code) => api("/api/code/redeem", { code }),
    adminCodes: (o) => api("/api/admin/codes", o),
    adminJryDrop: (o) => api("/api/admin/jrydrop", o),
    adminJryStats: () => api("/api/admin/jrystats"),
    quests: () => api("/api/quests"),
    questOpen: (id) => api("/api/quests/open", { id }),
    questClaim: (id, answer) => api("/api/quests/claim", { id, answer }),
    adminQuests: (o) => api("/api/admin/quests", o),
    arcadeClaim: (game, score, ms) => api("/api/arcade/claim", { game, score, ms }),
    sponsors: () => api("/api/sponsors"),
    sponsorClick: (id) => api("/api/sponsors/click", { id }).catch(() => {}),
    sponsorDraft: (o) => api("/api/sponsors/draft", o),
    sponsorAdmin: (action, id, note) => api("/api/admin/sponsors", { action, id, note }),
    buySponsor,
    adsStatus,
    mk: () => api("/api/mk"),
    mkOffer: (o) => api("/api/mk/offer", o),
    mkCancel: (id) => api("/api/mk/cancel", { id }),
    mkWithdraw: () => api("/api/mk/withdraw", {}),
    jryPtsSwap: (n, to) => api("/api/jrypts/swap", { n, to }),
    buyOffer,
    p2p: () => api("/api/p2p"),
    p2pOffer: (o) => api("/api/p2p/offer", o),
    p2pCheck: (id) => api("/api/p2p/check", { id }),
    p2pCancel: (id) => api("/api/p2p/cancel", { id }),
    jryRetry: () => api("/api/jry/retry", {}),
    showRewardedAd,
    me: () => api("/api/me"),
    action: (action) => api("/api/action", { action }),
    leaderboard: () => api("/api/leaderboard"),
    weekMine: () => api("/api/week/mine"),
    weekRank: () => api("/api/week/rank"),
    courtClaim: () => api("/api/court/claim", {}),
    court: () => api("/api/court"),
    season: () => api("/api/season"),
    seasonClaim: () => api("/api/season/claim", {}),
    streak: () => api("/api/streak"),
    streakClaim: () => api("/api/streak/claim", {}),
    ach: () => api("/api/ach"),
    achClaim: () => api("/api/ach/claim", {}),
    track: (name) => api("/api/event", { name }),
    merge: () => api("/api/merge"),
    mergeClaim: () => api("/api/merge/claim", {}),
    level: () => api("/api/level"),
    levelClaim: () => api("/api/level/claim", {}),
    levelTop: () => api("/api/level/top"),
    houses: () => api("/api/houses"),
    houseJoin: (id) => api("/api/houses/join", { id }),
    houseLeave: () => api("/api/houses/leave", {}),
    decrees: () => api("/api/decrees"),
    decreeCreate: (o) => api("/api/decrees/create", o),
    decreeVote: (id, opt) => api("/api/decrees/vote", { id, opt }),
    election: () => api("/api/election"),
    electionRun: (speech) => api("/api/election/run", { speech }),
    electionVote: (uid) => api("/api/election/vote", { uid }),
    redeemVip: () => api("/api/referral/redeem-vip", {}),
    partners: (action, username) => api("/api/admin/partners", { action, username }),
    kup: (kind, arg) => {
      const U = window.KombatLogic.KUP;
      const m = kind === "tank" ? { pack: arg } : kind === "pass" ? {} : { lv: arg };
      const price = kind === "tank" ? U.TANK.find((x) => x.id === arg).price : kind === "auto" ? U.AUTO.find((x) => x.lv === arg).price : kind === "forge" ? U.FORGE[arg - 1] : U.PASS.price;
      return pay({ amount: price, memo: `Jerry Kombat – ${kind}`, metadata: { type: "kup", kind, ...m } });
    },
    kombatPi: () => api("/api/kombat/pi"),
    kombatTop: (week) => api("/api/kombat/top" + (week ? "?week=1" : "")),
    kombatWeekClaim: () => api("/api/kombat/week/claim", {}),
    kombatBoss: () => api("/api/kombat/boss"),
    stats: () => api("/api/stats"),
    ping: () => api("/api/ping", {}),
    kombatBossClaim: () => api("/api/kombat/boss/claim", {}),
    players: () => api("/api/admin/players", {}),
    airdrop: () => api("/api/admin/airdrop", {}),
    token: (action, extra) => api("/api/admin/token", Object.assign({ action }, extra || {})),
    jryMarket: () => api("/api/jry/market"),
    community: () => api("/api/community"),
    nft: () => api("/api/nft"),
    tribes: () => api("/api/tribes"),
    partnerRequest: (note) => api("/api/partner/request", { note }),
    partnerRequests: (action, uid) => api("/api/admin/partner-requests", { action, uid }),
    tribeCreate: (name, emoji) => api("/api/tribes/create", { name, emoji }),
    tribeJoin: (id) => api("/api/tribes/join", { id }),
    tribeLeave: () => api("/api/tribes/leave", {}),
    tribeClaim: () => api("/api/tribes/claim", {}),
    nftMint: (kind) => api("/api/nft/mint", { kind }),
    nftList: (id, price, cur) => api("/api/nft/list", { id, price, cur }),
    nftWant: (id, want) => api("/api/nft/list", { id, want }),
    nftBuy: (id, price, cur) => api("/api/nft/buy", { id, price, cur }),
    nftSwap: (id, give) => api("/api/nft/swap", { id, give }),
    vote: (id, opt) => api("/api/community/vote", { id, opt }),
    polls: (action, extra) => api("/api/admin/polls", Object.assign({ action }, extra || {})),
    saveWallet: (address) => api("/api/kombat/wallet", { address }),
    airdropBlock: (username, on) => api("/api/admin/airdrop/block", { username, on }),
    testGifts: (action) => api("/api/admin/test-gifts", { action }),
    setInviter: (username) => api("/api/referral/set-inviter", { username }),
    withdraw: () => api("/api/referral/withdraw", {}),
  };
})();
