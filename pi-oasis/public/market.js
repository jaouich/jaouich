// 📈 Oasis Market (lazy screen): a real player-to-player exchange. Players trade their real dates and Kombat coins (in lots) for Oasis Coin (OSC).
// OSC is virtual: nothing is bought with, paid out in, or converted to Pi. The server does all matching and bookkeeping; this file only shows it.
(function () {
  const root = document.getElementById("tab-market"), tabBtn = document.getElementById("marketTab"), Pi = window.PiBridge;
  if (!root || !tabBtn || !Pi || !Pi.api) return;
  const T = {
    en: { baz: "Player bazaars", bazd: "Other player markets: dates and coins for Pi, cars, robots and cards.", bz: { mkOpen: ["🏪", "Sell for Pi"], garageOpen: ["🚗", "Car market"], robotsOpen: ["🤖", "Robots market"], catOpen: ["🃏", "Cards market"] }, sub: "Farm. Build. Play. Trade.", lots: "lots", wk: "Every week the top 10 of the weekly ranking and of each game ranking also win OSC: 50, 30, 20, then 5 each.", sign: "Sign in with Pi first", inv: "Invite friends, earn OSC", invd: "Share your link. For each friend who really plays (2 different days) you get 10 OSC, for your first 30 friends. Up to 5 friends a day.", invb: "Share my link", invc: "Link copied", invn: "OSC is a game unit with no cash value.", bo: "Buy OSC", bod: "OSC is the market coin. Buy it with Pi, then trade it for dates, Kombat coins and JRY.", bon: "OSC is a game unit: it cannot be converted back to Pi and is not refundable. Prices are set by players.", bop: "{o} OSC", boOk: "OSC added to your balance", boFail: "Payment was not completed", adm: "Owner control", admOn: "The market is OPEN", admOff: "The market is PAUSED (nobody can place orders)", admStop: "Pause the market", admGo: "Resume the market", admAsk: "Pause all orders now? Players can still see prices.", an: "Market analysis", anNote: "Information only, not advice. Prices are set by players.", tr: { up: "rising", dn: "falling", flat: "flat" }, pr: { b: "buyers are stronger", s: "sellers are stronger", e: "balanced" },
      l1: "Trend over the last hours: {t}. Today {p}% versus the opening price.", l2: "Best buyer pays {b} OSC, cheapest seller asks {a} OSC (gap {g}%).", l2n: "No player is selling right now: the price depends on who lists first.", l3: "Waiting orders: {bq} lots wanted vs {aq} lots offered, so {pr}.", l4: "Last 24 hours: {v} lots traded in {n} trades.",
      gt: "How to use the market", gs: ["Get OSC first: sell some of your dates, Kombat coins or JRY points. Nobody gets free OSC.", "Pick a good. 1 lot = 1,000 dates, 10,000 Kombat coins or 100 JRY points.", "Choose My price, write the price you want per lot, then tap BUY or SELL. Your order waits in the list until another player accepts it. Sellers and buyers set any price they like.", "Market means trade right now at the best prices available (it never slides more than 20% from the last price).", "You can cancel a waiting order at any time: your OSC or goods come back.", "Supply and demand: more buyers push the price up, more sellers push it down. The 🤖 Oasis Bot only buys. 1% of what sellers receive is burned, and OSC can never be converted to Pi."], osc: "OSC balance", port: "Portfolio", daily: "Claim +25 OSC", goods: "Trade dates, Kombat coins and JRY", buy: "BUY", sell: "SELL", market: "Market", limit: "My price", qty: "Quantity", price: "Your price per lot (OSC): you decide, no limits", est: "≈", fee: "1% fee on sales is burned", asks: "Sellers", bids: "Buyers", bot: "Oasis Bot", tape: "Latest trades", hold: "My goods", orders: "My open orders", cancel: "Cancel", empty: "Nothing yet", vol: "Vol 24h", learn: "Learn to trade", got: "Got it (+5 OSC)", done: "Done ✓", foot: "OSC is an in-game unit.", signin: "Sign in with Pi to trade. You can watch the market as a guest.", halted: "The market is paused for a moment.", filled: "Filled {n} at {p} OSC", rests: "{n} waiting in the order book", nofill: "No seller or buyer at that price yet", cancelled: "Order cancelled", dailyok: "+25 OSC added", lessonok: "+5 OSC, nice!", first: "🎉 Your first trade! Welcome to the market", now: "now", offline: "Offline",
      err: { "mk.halted": "The market is paused for a moment.", "mk.young": "New accounts can trade after 30 minutes.", "mk.funds": "Not enough OSC.", "mk.goods": "You do not own enough of this (lots need the full amount).", "mk.cap": "Daily buy limit reached for this good.", "mk.floor": "JRY cannot trade below its game value.", "mk.youngJ": "JRY trading opens 24 hours after the account is created.", "mk.fast": "Too many orders, slow down a little.", "mk.many": "You have too many open orders.", "mk.noOrder": "Order not found.", "mk.daily": "Already claimed today.", "mk.lesson": "Already done.", busy: "Busy, try again.", session: "Sign in with Pi first." },
      les: [["What is a trend?", "When prices make higher highs and higher lows, the trend is up (green). Lower highs and lower lows: down (red). A trend is a habit, not a promise."], ["What is risk?", "Prices can fall as well as rise. Never put all your OSC in one good: you may hold a good that keeps falling."], ["Why diversify?", "Spread your risk: do not sell or buy everything at once, and remember what you trade are your real dates and coins."]],
      g: { dates: "Dates", coins: "Kombat coins", jry: "JRY points" }, lot: "1 lot = {n} {g}", bal: "You have {n} {g}", cap: "Daily buy limit: {n} lots", nocap: "No daily limit" },
    ar: { baz: "أسواق اللاعبين", bazd: "أسواق لاعبين أخرى: التمر والعملات مقابل Pi والسيارات والروبوتات والبطاقات.", bz: { mkOpen: ["🏪", "البيع مقابل Pi"], garageOpen: ["🚗", "سوق السيارات"], robotsOpen: ["🤖", "سوق الروبوتات"], catOpen: ["🃏", "سوق البطاقات"] }, sub: "ازرع. ابنِ. العب. تاجر.", lots: "حصة", wk: "كل أسبوع يربح أفضل 10 لاعبين في الترتيب الأسبوعي وفي ترتيب كل لعبة عملة OSC أيضا: 50 ثم 30 ثم 20، وبعدها 5 لكل واحد.", sign: "سجّل الدخول بحساب Pi أولا", inv: "ادعُ أصدقاءك واربح OSC", invd: "شارك رابطك. عن كل صديق يلعب فعلا (في يومين مختلفين) تحصل على 10 OSC، لأول 30 صديقا. حتى 5 أصدقاء في اليوم.", invb: "شارك رابطي", invc: "تم نسخ الرابط", invn: "OSC وحدة داخل اللعبة وليست لها قيمة نقدية.", bo: "شراء OSC", bod: "OSC هي عملة السوق. اشترها بـ Pi ثم تداول بها التمر وعملات Kombat وJRY.", bon: "OSC وحدة داخل اللعبة: لا يمكن تحويلها إلى Pi ولا استرجاعها. الأسعار يحددها اللاعبون.", bop: "{o} OSC", boOk: "أُضيفت OSC إلى رصيدك", boFail: "لم تكتمل عملية الدفع", adm: "تحكم المالك", admOn: "السوق مفتوح", admOff: "السوق متوقف (لا أحد يستطيع وضع أوامر)", admStop: "إيقاف السوق", admGo: "إعادة فتح السوق", admAsk: "إيقاف كل الأوامر الآن؟ يبقى بإمكان اللاعبين رؤية الأسعار.", an: "تحليل السوق", anNote: "معلومات فقط وليست نصيحة. الأسعار يحددها اللاعبون.", tr: { up: "صاعد", dn: "هابط", flat: "مستقر" }, pr: { b: "المشترون أقوى", s: "البائعون أقوى", e: "متوازن" },
      l1: "الاتجاه خلال الساعات الأخيرة: {t}. اليوم {p}% مقارنة بسعر الافتتاح.", l2: "أفضل مشترٍ يدفع {b} OSC وأرخص بائع يطلب {a} OSC (الفارق {g}%).", l2n: "لا يوجد لاعب يبيع الآن: السعر يتحدد بحسب من يعرض أولا.", l3: "الأوامر المنتظرة: مطلوب {bq} حصة مقابل {aq} حصة معروضة، إذن {pr}.", l4: "آخر 24 ساعة: جرى تداول {v} حصة في {n} صفقة.",
      gt: "طريقة استخدام السوق", gs: ["احصل على OSC أولا: بِع جزءا من تمرك أو عملات Kombat أو نقاط JRY. لا أحد يحصل على OSC مجانا.", "اختر سلعة. الحصة الواحدة = 1,000 تمر أو 10,000 عملة Kombat أو 100 نقطة JRY.", "اختر «سعري أنا» واكتب السعر الذي تريده للحصة الواحدة ثم اضغط شراء أو بيع. يبقى أمرك في القائمة حتى يقبله لاعب آخر. البائع والمشتري يحددان أي سعر يريدانه.", "«السوق» يعني التنفيذ فورا بأفضل الأسعار المتاحة (ولا ينزلق أكثر من 20% عن آخر سعر).", "يمكنك إلغاء أي أمر منتظر في أي وقت فيعود إليك رصيدك من OSC أو سلعتك.", "العرض والطلب: كثرة المشترين ترفع السعر وكثرة البائعين تخفضه. روبوت الواحة 🤖 يشتري فقط. يُحرق 1% مما يتلقاه البائعون، ولا يمكن تحويل OSC إلى Pi أبدا."], osc: "رصيد OSC", port: "المحفظة", daily: "احصل على +25 OSC", goods: "تداول التمر وعملات Kombat وJRY", buy: "شراء", sell: "بيع", market: "سوق", limit: "سعري أنا", qty: "الكمية", price: "سعرك للحصة الواحدة (OSC): أنت تقرر، بلا حدود", est: "≈", fee: "رسوم 1% على المبيعات تُحرق", asks: "البائعون", bids: "المشترون", bot: "روبوت الواحة", tape: "آخر الصفقات", hold: "سلعي", orders: "أوامري المفتوحة", cancel: "إلغاء", empty: "لا شيء بعد", vol: "حجم 24 ساعة", learn: "تعلّم التداول", got: "فهمت (+5 OSC)", done: "تم ✓", foot: "OSC وحدة داخل اللعبة فقط.", signin: "سجّل الدخول بحساب Pi للتداول. يمكنك مشاهدة السوق كزائر.", halted: "السوق متوقف لحظات.", filled: "تم تنفيذ {n} بسعر {p} OSC", rests: "{n} في انتظار الطرف الآخر", nofill: "لا يوجد بائع أو مشترٍ بهذا السعر حاليا", cancelled: "تم إلغاء الأمر", dailyok: "أُضيف +25 OSC", lessonok: "+5 OSC، أحسنت!", first: "🎉 أول صفقة لك! مرحبا بك في السوق", now: "الآن", offline: "لا يوجد اتصال",
      err: { "mk.halted": "السوق متوقف لحظات.", "mk.young": "يمكن للحسابات الجديدة التداول بعد 30 دقيقة.", "mk.funds": "رصيد OSC غير كاف.", "mk.goods": "لا تملك كمية كافية من هذه السلعة.", "mk.cap": "بلغت حد الشراء اليومي لهذه السلعة.", "mk.floor": "لا يمكن تداول JRY بأقل من قيمتها داخل اللعبة.", "mk.youngJ": "يفتح تداول JRY بعد 24 ساعة من إنشاء الحساب.", "mk.fast": "أوامر كثيرة، تمهّل قليلا.", "mk.many": "لديك أوامر مفتوحة كثيرة.", "mk.noOrder": "الأمر غير موجود.", "mk.daily": "تم استلامها اليوم.", "mk.lesson": "تم هذا الدرس من قبل.", busy: "الخادم مشغول، حاول مرة أخرى.", session: "سجّل الدخول بحساب Pi أولا." },
      les: [["ما هو الاتجاه؟", "عندما تصنع الأسعار قمما أعلى وقيعانا أعلى يكون الاتجاه صاعدا (أخضر)، وعندما تنخفض القمم والقيعان يكون هابطا (أحمر). الاتجاه عادة وليس وعدا."], ["ما هي المخاطرة؟", "الأسعار قد تنخفض كما ترتفع. لا تضع كل رصيدك في سلعة واحدة، فقد تملك سلعة تواصل الهبوط."], ["لماذا التنويع؟", "احتفظ بثلاث سلع مختلفة أو أكثر. عندما تهبط إحداها قد ترتفع أخرى، فيقل أثر الحركة السيئة."]],
      g: { dates: "التمر", coins: "عملات Kombat", jry: "نقاط JRY" }, lot: "الحصة الواحدة = {n} {g}", bal: "لديك {n} {g}", cap: "حد الشراء اليومي: {n} حصة", nocap: "بلا حد يومي" },
    fr: { baz: "Bazars des joueurs", bazd: "Autres marchés de joueurs : dattes et pièces contre Pi, voitures, robots et cartes.", bz: { mkOpen: ["🏪", "Vendre contre Pi"], garageOpen: ["🚗", "Marché des voitures"], robotsOpen: ["🤖", "Marché des robots"], catOpen: ["🃏", "Marché des cartes"] }, sub: "Cultive. Construis. Joue. Échange.", lots: "lots", wk: "Chaque semaine, le top 10 du classement hebdomadaire et de chaque jeu gagne aussi des OSC : 50, 30, 20, puis 5 chacun.", sign: "Connecte-toi avec Pi d'abord", inv: "Invite tes amis, gagne des OSC", invd: "Partage ton lien. Pour chaque ami qui joue vraiment (2 jours différents) tu reçois 10 OSC, pour tes 30 premiers amis. Jusqu'à 5 amis par jour.", invb: "Partager mon lien", invc: "Lien copié", invn: "L'OSC est une unité du jeu sans valeur monétaire.", bo: "Acheter des OSC", bod: "L'OSC est la monnaie du marché. Achète-la avec des Pi, puis échange-la contre dattes, pièces Kombat et JRY.", bon: "L'OSC est une unité du jeu : elle ne se reconvertit pas en Pi et n'est pas remboursable. Les prix sont fixés par les joueurs.", bop: "{o} OSC", boOk: "OSC ajoutés à ton solde", boFail: "Le paiement n'a pas abouti", adm: "Contrôle du propriétaire", admOn: "Le marché est OUVERT", admOff: "Le marché est EN PAUSE (personne ne peut passer d'ordre)", admStop: "Mettre le marché en pause", admGo: "Rouvrir le marché", admAsk: "Mettre tous les ordres en pause ? Les joueurs voient encore les prix.", an: "Analyse du marché", anNote: "Information uniquement, pas un conseil. Les prix sont fixés par les joueurs.", tr: { up: "haussière", dn: "baissière", flat: "stable" }, pr: { b: "les acheteurs dominent", s: "les vendeurs dominent", e: "équilibré" },
      l1: "Tendance des dernières heures : {t}. Aujourd'hui {p} % par rapport à l'ouverture.", l2: "Le meilleur acheteur paie {b} OSC, le vendeur le moins cher demande {a} OSC (écart {g} %).", l2n: "Aucun joueur ne vend pour l'instant : le prix dépend de qui propose en premier.", l3: "Ordres en attente : {bq} lots demandés contre {aq} lots offerts, donc {pr}.", l4: "Dernières 24 h : {v} lots échangés en {n} transactions.",
      gt: "Comment utiliser le marché", gs: ["Commence par gagner des OSC : vends des dattes, des pièces Kombat ou des points JRY. Personne n'a d'OSC gratuit.", "Choisis un bien. 1 lot = 1 000 dattes, 10 000 pièces Kombat ou 100 points JRY.", "Choisis Mon prix, écris le prix voulu par lot, puis touche ACHETER ou VENDRE. Ton ordre attend dans la liste qu'un autre joueur l'accepte. Vendeurs et acheteurs fixent le prix qu'ils veulent.", "Marché = échanger tout de suite aux meilleurs prix disponibles (sans jamais glisser de plus de 20 % du dernier prix).", "Tu peux annuler un ordre en attente à tout moment : tes OSC ou tes biens reviennent.", "Offre et demande : plus d'acheteurs fait monter le prix, plus de vendeurs le fait baisser. Le 🤖 Bot de l'Oasis achète seulement. 1 % de ce que reçoivent les vendeurs est brûlé, et l'OSC ne se convertit jamais en Pi."], osc: "Solde OSC", port: "Portefeuille", daily: "Récupérer +25 OSC", goods: "Échange dattes, pièces Kombat et JRY", buy: "ACHETER", sell: "VENDRE", market: "Marché", limit: "Mon prix", qty: "Quantité", price: "Ton prix par lot (OSC) : tu décides, sans limite", est: "≈", fee: "1 % de frais sur les ventes, brûlés", asks: "Vendeurs", bids: "Acheteurs", bot: "Bot de l'Oasis", tape: "Dernières ventes", hold: "Mes biens", orders: "Mes ordres ouverts", cancel: "Annuler", empty: "Rien pour l'instant", vol: "Vol 24 h", learn: "Apprendre à trader", got: "Compris (+5 OSC)", done: "Fait ✓", foot: "L'OSC est une unité du jeu.", signin: "Connecte-toi avec Pi pour trader. Tu peux regarder le marché en visiteur.", halted: "Le marché est en pause un instant.", filled: "Exécuté : {n} à {p} OSC", rests: "{n} en attente dans le carnet", nofill: "Aucun vendeur ou acheteur à ce prix pour l'instant", cancelled: "Ordre annulé", dailyok: "+25 OSC ajoutés", lessonok: "+5 OSC, bravo !", first: "🎉 Ton premier échange ! Bienvenue sur le marché", now: "à l'instant", offline: "Hors ligne",
      err: { "mk.halted": "Le marché est en pause un instant.", "mk.young": "Les nouveaux comptes peuvent trader après 30 minutes.", "mk.funds": "Pas assez d'OSC.", "mk.goods": "Tu n'as pas assez de ce bien.", "mk.cap": "Limite d'achat quotidienne atteinte pour ce bien.", "mk.floor": "Le JRY ne peut pas s'échanger sous sa valeur dans le jeu.", "mk.youngJ": "Le trading de JRY s'ouvre 24 h après la création du compte.", "mk.fast": "Trop d'ordres, doucement.", "mk.many": "Tu as trop d'ordres ouverts.", "mk.noOrder": "Ordre introuvable.", "mk.daily": "Déjà récupéré aujourd'hui.", "mk.lesson": "Déjà fait.", busy: "Occupé, réessaie.", session: "Connecte-toi d'abord avec Pi." },
      les: [["C'est quoi une tendance ?", "Quand les prix font des sommets et des creux de plus en plus hauts, la tendance est haussière (vert). Sommets et creux plus bas : baissière (rouge). Une tendance est une habitude, pas une promesse."], ["C'est quoi le risque ?", "Les prix peuvent baisser comme monter. Ne mets jamais tous tes OSC dans un seul bien : il peut continuer à baisser."], ["Pourquoi diversifier ?", "Détiens 3 biens différents ou plus. Quand l'un baisse, un autre peut monter : un mauvais mouvement fait moins mal."]],
      g: { dates: "Dattes", coins: "Pièces Kombat", jry: "Points JRY" }, lot: "1 lot = {n} {g}", bal: "Tu as {n} {g}", cap: "Limite d'achat par jour : {n} lots", nocap: "Sans limite par jour" },
  };
  const PACKS = [{ id: "o1", price: 1, osc: 100 }, { id: "o5", price: 5, osc: 550 }, { id: "o10", price: 10, osc: 1200 }]; // the server checks the price again
  const E = { dates: "🌴", coins: "🪙", jry: "💠" };
  const L = () => T[(window.I18N && window.I18N.lang) || "en"] || T.en;
  const nm = (id) => E[id] + " " + L().g[id];
  const f2 = (c) => (c / 100).toFixed(2);
  const $ = (id) => document.getElementById(id);
  let S = null, sel = "dates", side = "b", type = "limit", active = false, timer = 0, busy = false, prev = {}, lessonsOpen = false;
  const signedIn = () => !!Pi.loggedIn;
  const toast = (m) => { try { window.OasisGame.toast(m); } catch (e) {} };

  function skeleton() {
    const t = L();
    root.innerHTML = `<div class="mk">
      <div class="mk-hero"><img src="market-hero.webp" alt="" width="640" height="282"><div class="mk-ic">📈</div><h2>Oasis Market</h2><p>${t.sub}</p><div class="mk-tick"><div id="mkTick"></div></div></div>
      <div class="mk-card mk-bal"><div><small>${t.osc}</small><b id="mkOsc">-</b></div><div><small>${t.port}</small><b id="mkPort">-</b></div><button class="btn small gold" id="mkDaily" type="button">${t.daily}</button></div>
      <p class="mk-note hidden" id="mkNote"></p>
      <div class="mk-card" id="mkBuyO"><h3>${t.bo}</h3><p class="mk-bazd">${t.bod}</p><div class="mk-packs">${PACKS.map((k) => `<button type="button" data-pk="${k.id}"><b>${k.osc}</b> OSC<small>${k.price} Pi</small></button>`).join("")}</div><small class="mk-lot">${t.bon}</small></div>
      <div class="mk-card" id="mkInv"><h3>🤝 ${t.inv}</h3><p class="mk-bazd">${t.invd}</p><button type="button" class="btn" id="mkInvB">${t.invb}</button><small class="mk-lot">${t.invn}</small></div>
      <div class="mk-card hidden" id="mkAdm"><h3>🛡️ ${t.adm}</h3><p id="mkAdmS"></p><button class="btn small" id="mkAdmB" type="button"></button></div>
      <div class="mk-card"><h3>${t.baz}</h3><p class="mk-bazd">${t.bazd}</p><div class="mk-baz">${Object.entries(t.bz).map(([id, v]) => `<button type="button" data-open="${id}"><i>${v[0]}</i>${v[1]}</button>`).join("")}</div></div>
      <div class="mk-card"><h3>${t.goods}</h3><div id="mkGoods" class="mk-goods"></div></div>
      <div class="mk-card"><div class="mk-row"><h3 id="mkName"></h3><b id="mkPrice" class="mk-px"></b></div><canvas id="mkChart" height="190"></canvas>
        <div class="mk-book"><div><b class="dn">${t.asks}</b><div id="mkAsks"></div></div><div><b class="up">${t.bids}</b><div id="mkBids"></div></div></div>
        <div class="mk-tape" id="mkTape"></div>
        <div class="mk-seg" id="mkType"><button data-t="limit" class="on" type="button">${t.limit}</button><button data-t="market" type="button">${t.market}</button></div>
        <label>${t.qty}</label><small class="mk-lot" id="mkLot"></small><div class="mk-qty"><button type="button" data-q="-1">−</button><input id="mkQty" type="number" inputmode="numeric" min="1" max="500" value="5"><button type="button" data-q="1">+</button></div>
        <div id="mkLimitBox"><label>${t.price}</label><input id="mkLimit" type="number" inputmode="decimal" step="0.01"></div>
        <div class="mk-est" id="mkEst"></div>
        <div class="mk-btns"><button class="mk-buy" id="mkBuy" type="button">${t.buy}</button><button class="mk-sell" id="mkSell" type="button">${t.sell}</button></div></div>
      <div class="mk-card"><h3>${t.an}</h3><div id="mkAn" class="mk-an"></div><small class="mk-lot">${t.anNote}</small></div>
      <div class="mk-card"><h3>${t.hold}</h3><div id="mkHold" class="mk-hold"></div><h3>${t.orders}</h3><div id="mkOrders"></div></div>
      <div class="mk-card"><details class="mk-guide" open><summary><h3>${t.gt}</h3></summary><ol>${t.gs.map((x) => `<li>${x}</li>`).join("")}</ol><p class="mk-lot">🏆 ${t.wk}</p></details></div>
      <div class="mk-card"><h3>${t.learn}</h3><div id="mkLearn"></div></div>
      <div class="mk-foot">${t.foot}</div></div>`;
    root.querySelector(".mk-baz").addEventListener("click", (e) => { const b = e.target.closest("[data-open]"); const t = b && document.getElementById(b.dataset.open); if (t) t.click(); });
    $("mkGoods").addEventListener("click", (e) => { const b = e.target.closest("[data-g]"); if (b) { sel = b.dataset.g; $("mkLimit").value = ""; load(); } });
    $("mkType").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; type = b.dataset.t; [...$("mkType").children].forEach((x) => x.classList.toggle("on", x === b)); $("mkLimitBox").classList.toggle("hidden", type !== "limit"); est(); });
    root.querySelector(".mk-qty").addEventListener("click", (e) => { const b = e.target.closest("[data-q]"); if (b) { $("mkQty").value = Math.max(1, Math.min(500, (+$("mkQty").value || 1) + (+b.dataset.q) * (+$("mkQty").value >= 20 ? 5 : 1))); est(); } });
    $("mkQty").addEventListener("input", est); $("mkLimit").addEventListener("input", est);
    $("mkBuy").addEventListener("click", () => order("b")); $("mkSell").addEventListener("click", () => order("s"));
    $("mkAdmB").addEventListener("click", async () => { if (busy || !S) return; const t = L(); if (!S.halted && !confirm(t.admAsk)) return; busy = true; try { await Pi.api("/api/market/admin", { halt: !S.halted }); } catch (e) { toast(errText(e)); } busy = false; load(); });
    $("mkBuyO").addEventListener("click", async (e) => { const b = e.target.closest("[data-pk]"); if (!b || busy) return; if (!signedIn()) return toast(L().sign); const k = PACKS.find((x) => x.id === b.dataset.pk); busy = true; try { await Pi.pay({ amount: k.price, memo: `Oasis Market: ${k.osc} OSC`, metadata: { type: "osc", pack: k.id } }); toast(L().boOk); if (window.Joy) Joy.sfx("coin"); } catch (er) { toast((er && er.message) || L().boFail); } busy = false; load(); });
    $("mkInvB").addEventListener("click", async () => { const G = window.OasisGame || {}; const link = G.refLink ? G.refLink() : ""; if (!link) return toast(L().sign); try { if (navigator.share) await navigator.share({ url: link, text: "Pi Oasis" }); else { await navigator.clipboard.writeText(link); toast(L().invc); } } catch (e) {} });
    $("mkDaily").addEventListener("click", () => act("/api/market/daily", {}, "dailyok"));
    $("mkOrders").addEventListener("click", (e) => { const b = e.target.closest("[data-c]"); if (b) act("/api/market/cancel", { id: +b.dataset.c }, "cancelled"); });
    $("mkLearn").addEventListener("click", (e) => { const b = e.target.closest("[data-l]"); if (b) act("/api/market/lesson", { n: +b.dataset.l }, "lessonok"); });
    window.addEventListener("resize", () => S && chart());
  }

  // the reply carries the fresh game state: the dates and Kombat coins at the top of the app change at once
  const applyState = (r) => { try { if (r && r.state && window.OasisGame) { window.OasisGame.S = r.state; if (r.account) window.OasisGame.setAccount(r.account); else window.OasisGame.render(); } } catch (e) {} };
  const errText = (e) => { const t = L(); return (e && e.code && t.err[e.code]) || (e && e.message) || t.err.busy; };
  async function act(path, body, okKey) {
    if (busy) return; busy = true;
    try { applyState(await Pi.api(path, body)); toast(L()[okKey]); if (window.Joy) Joy.sfx("coin"); } catch (e) { toast(errText(e)); }
    busy = false; load();
  }
  async function order(s) {
    const t = L();
    if (!signedIn()) return toast(t.err.session);
    if (busy) return;
    const qty = Math.floor(+$("mkQty").value), body = { key: "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 9), good: sel, side: s, type, qty };
    if (type === "limit") body.price = Math.round(+$("mkLimit").value * 100);
    busy = true;
    try {
      const r = await Pi.api("/api/market/order", body); applyState(r);
      if (r.filled) {
        let first = false; try { first = !localStorage.getItem("mk_first"); localStorage.setItem("mk_first", "1"); } catch (e) {}
        toast(first ? t.first : t.filled.replace("{n}", r.filled).replace("{p}", f2(r.avg)) + (r.rest ? " · " + t.rests.replace("{n}", r.rest) : ""));
        if (window.Joy) Joy.sfx("coin"); if (navigator.vibrate && !document.documentElement.classList.contains("rm")) navigator.vibrate(20);
      } else toast(r.rest ? t.rests.replace("{n}", r.rest) : t.nofill);
    } catch (e) { toast(errText(e)); }
    busy = false; load();
  }

  const cur = () => (S ? S.goods.find((g) => g.id === sel) : null);
  function est() {
    const g = cur(), q = Math.max(0, Math.floor(+$("mkQty").value) || 0); if (!g || !$("mkEst")) return;
    const px = type === "limit" ? Math.round(+$("mkLimit").value * 100) || g.mid : g.mid;
    $("mkEst").textContent = `${L().est} ${f2(px * q)} OSC · ${L().fee}`;
  }
  function render() {
    const t = L(), g = cur(); if (!g) return;
    const me = S.me;
    $("mkOsc").textContent = me ? f2(me.osc) : "-"; $("mkPort").textContent = me ? f2(me.portfolio) : "-";
    const dl = $("mkDaily"); dl.classList.toggle("hidden", !(me && me.canDaily && S.cfg.daily > 0 && !S.halted));
    const ow = !!(window.OasisGame && window.OasisGame.account && window.OasisGame.account.isAdmin); $("mkAdm").classList.toggle("hidden", !ow);
    if (ow) { $("mkAdmS").textContent = S.halted ? t.admOff : t.admOn; $("mkAdmB").textContent = S.halted ? t.admGo : t.admStop; }
    const note = $("mkNote"); const msg = !signedIn() ? t.signin : S.halted ? t.halted : ""; note.textContent = msg; note.classList.toggle("hidden", !msg);
    $("mkGoods").innerHTML = S.goods.map((x) => { const ch = ((x.last / x.ref) - 1) * 100;
      return `<button type="button" class="mk-good${x.id === sel ? " on" : ""}" data-g="${x.id}"><span>${nm(x.id)}<small>${t.vol} ${x.vol}</small></span><span class="mk-p" data-p="${x.id}"><b>${f2(x.last)}</b><i class="${ch >= 0 ? "up" : "dn"}">${ch >= 0 ? "▲ +" : "▼ "}${ch.toFixed(2)}%</i></span></button>`; }).join("");
    S.goods.forEach((x) => { const o = prev[x.id]; if (o != null && o !== x.last) { const el = root.querySelector(`[data-p="${x.id}"]`); if (el) { el.classList.add(x.last > o ? "fl-up" : "fl-dn"); setTimeout(() => el.classList.remove("fl-up", "fl-dn"), 900); } } prev[x.id] = x.last; });
    $("mkTick").innerHTML = [...S.goods, ...S.goods].map((x) => { const ch = ((x.last / x.ref) - 1) * 100; return `<span>${E[x.id]} ${f2(x.last)} <i class="${ch >= 0 ? "up" : "dn"}">${ch >= 0 ? "▲" : "▼"}${Math.abs(ch).toFixed(1)}%</i></span>`; }).join("");
    $("mkName").textContent = nm(sel); $("mkPrice").textContent = f2(g.last) + " OSC";
    const lv = (a, bot) => a.map((x) => `<div><span>${f2(x.price)}</span><em>× ${x.qty}</em></div>`).join("") + bot;
    const botA = g.asks.map((x) => `<div class="bot"><span>${f2(x.price)}</span><em>🤖 × ${x.qty}</em></div>`).join(""), botB = g.bids.map((x) => `<div class="bot"><span>${f2(x.price)}</span><em>🤖 × ${x.qty}</em></div>`).join("");
    $("mkAsks").innerHTML = lv(S.book.asks, "") + botA; $("mkBids").innerHTML = lv(S.book.bids, "") + botB;
    $("mkTape").innerHTML = S.tape.length ? `<small>${t.tape}</small> ` + S.tape.slice(0, 6).map((x) => `<span>${x.qty}× ${f2(x.price)}${x.bb || x.sb ? " 🤖" : ""}</span>`).join("") : "";
    if (!$("mkLimit").value) $("mkLimit").value = f2(g.mid);
    $("mkHold").innerHTML = me ? Object.keys(me.inv).map((k) => `<span>${nm(k)}: <b>${me.bal[k].toLocaleString("en-US")}</b> <small>(${me.inv[k]} ${t.lots})</small></span>`).join("") : t.empty;
    $("mkLot").textContent = t.lot.replace("{n}", S.cfg.lot[sel].toLocaleString("en-US")).replace("{g}", t.g[sel]) + " · " + (S.cfg.dayBuy[sel] ? t.cap.replace("{n}", S.cfg.dayBuy[sel]) : t.nocap);
    $("mkOrders").innerHTML = me && me.orders.length ? me.orders.map((o) => `<div class="mk-ord"><span>${o.side === "b" ? t.buy : t.sell} ${o.qty - o.filled}/${o.qty} ${nm(o.good)} @ ${f2(o.price)}</span><button type="button" data-c="${o.id}">${t.cancel}</button></div>`).join("") : t.empty;
    const lm = me ? me.lessons : 0;
    $("mkLearn").innerHTML = t.les.map((l, i) => `<div class="mk-les"><b>${l[0]}</b><p>${l[1]}</p>${(lm >> i) & 1 ? `<small>${t.done}</small>` : signedIn() ? `<button class="btn small" type="button" data-l="${i}">${t.got}</button>` : ""}</div>`).join("");
    analyse(g); est(); chart();
  }

  function analyse(g) {
    const t = L(), r = S.candles.filter((c) => !c.sim), cs = r.length >= 4 ? r : S.candles, n = cs.length, k = Math.max(1, Math.floor(Math.min(n, 12) / 2));
    const avg = (a) => a.reduce((x, c) => x + c.c, 0) / (a.length || 1), a1 = avg(cs.slice(n - k)), a0 = avg(cs.slice(n - 2 * k, n - k)), d = a0 ? (a1 / a0 - 1) * 100 : 0;
    const tr = d > 0.5 ? "up" : d < -0.5 ? "dn" : "flat", ch = ((g.last / g.ref) - 1) * 100;
    const bid = Math.max(S.book.bids.length ? S.book.bids[0].price : 0, g.bids.length ? g.bids[0].price : 0), ask = S.book.asks.length ? S.book.asks[0].price : 0;
    const bq = S.book.bids.reduce((x, o) => x + o.qty, 0), aq = S.book.asks.reduce((x, o) => x + o.qty, 0), pr = bq > aq * 1.3 ? "b" : aq > bq * 1.3 ? "s" : "e";
    const ln = [t.l1.replace("{t}", t.tr[tr]).replace("{p}", (ch >= 0 ? "+" : "") + ch.toFixed(2)),
      ask && bid ? t.l2.replace("{b}", f2(bid)).replace("{a}", f2(ask)).replace("{g}", (((ask - bid) / ask) * 100).toFixed(1)) : t.l2n,
      t.l3.replace("{bq}", bq).replace("{aq}", aq).replace("{pr}", t.pr[pr]), t.l4.replace("{v}", g.vol).replace("{n}", g.trades)];
    $("mkAn").innerHTML = ln.map((x) => `<p>${x}</p>`).join("");
  }

  function chart() {
    const cv = $("mkChart"); if (!cv || !S) return;
    const w = cv.clientWidth || 380, h = 190, dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = w * dpr; cv.height = h * dpr; const x = cv.getContext("2d"); x.scale(dpr, dpr); x.clearRect(0, 0, w, h);
    const cs = S.candles; if (!cs.length) return;
    let mn = Math.min(...cs.map((c) => c.l)), mx = Math.max(...cs.map((c) => c.h)); const pad = (mx - mn) * 0.12 || mx * 0.01; mn -= pad; mx += pad;
    const Y = (v) => 8 + (1 - (v - mn) / (mx - mn)) * (h - 22), cw = (w - 46) / cs.length;
    x.strokeStyle = "rgba(255,255,255,.08)"; x.fillStyle = "rgba(255,255,255,.45)"; x.font = "10px system-ui"; x.lineWidth = 1;
    for (let i = 0; i < 4; i++) { const v = mn + ((mx - mn) * i) / 3, y = Y(v); x.beginPath(); x.moveTo(0, y); x.lineTo(w - 40, y); x.stroke(); x.fillText(f2(v), w - 38, y + 3); }
    cs.forEach((c, i) => {
      const up = c.c >= c.o, cx = i * cw + cw / 2; x.globalAlpha = c.sim ? 0.55 : 1; x.strokeStyle = x.fillStyle = up ? "#2ee66b" : "#ff5a5a";
      x.beginPath(); x.moveTo(cx, Y(c.h)); x.lineTo(cx, Y(c.l)); x.stroke();
      const top = Y(Math.max(c.o, c.c)), bh = Math.max(1.5, Math.abs(Y(c.o) - Y(c.c))); x.fillRect(cx - cw * 0.3, top, cw * 0.6, bh);
    });
    x.globalAlpha = 1; const ly = Y(cs[cs.length - 1].c); x.setLineDash([4, 3]); x.strokeStyle = "#ffe27a"; x.beginPath(); x.moveTo(0, ly); x.lineTo(w - 40, ly); x.stroke(); x.setLineDash([]);
    x.fillStyle = "#ffe27a"; x.fillRect(w - 42, ly - 8, 42, 16); x.fillStyle = "#07131f"; x.font = "bold 10px system-ui"; x.fillText(f2(cs[cs.length - 1].c), w - 39, ly + 3);
  }

  async function load() {
    try { S = await Pi.api("/api/market/state?good=" + sel); if (!root.querySelector(".mk")) skeleton(); render(); }
    catch (e) { if (!S) root.innerHTML = `<div class="mk"><p class="mk-note">${L().offline}</p></div>`; }
  }
  function poll() { clearTimeout(timer); if (active && !document.hidden) load(); timer = setTimeout(poll, 6000); }
  function sync() { const on = root.classList.contains("active"); if (on && !active) { active = true; if (!root.querySelector(".mk")) skeleton(); poll(); } else if (!on && active) { active = false; clearTimeout(timer); } }
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ["class"] });
  document.addEventListener("visibilitychange", () => { if (active && !document.hidden) poll(); });
  document.addEventListener("langchange", () => { if (root.querySelector(".mk")) { skeleton(); if (S) render(); } });
  skeleton(); sync();
})();
