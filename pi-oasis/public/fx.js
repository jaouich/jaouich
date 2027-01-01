// Sound and haptics switch for the whole app: a small speaker button next to the theme button (uses Joy's sound switch).
(function () {
  if (!window.Joy) return;
  const tools = document.querySelector(".hero-tools"); if (!tools || document.getElementById("fxBtn")) return;
  const t = (k) => { try { return window.I18N.t(k); } catch (e) { return ""; } };
  const b = document.createElement("button"); b.id = "fxBtn"; b.type = "button"; b.className = "help-btn theme-btn";
  const paint = () => { const on = window.Joy ? window.Joy.soundOn() : true; b.textContent = on ? "🔊" : "🔇"; b.setAttribute("aria-label", t(on ? "jy.soundOn" : "jy.soundOff")); b.title = b.getAttribute("aria-label"); };
  b.addEventListener("click", () => { if (!window.Joy) return; window.Joy.toggle(); paint(); window.Joy.sfx("tap"); });
  document.addEventListener("langchange", paint);
  paint();
  try { if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) navigator.serviceWorker.register("sw.js").catch(() => {}); } catch (e) {}
  // extra voices and phone vibration on top of Joy's sounds (all off with the sound switch and with "reduce motion")
  const J = window.Joy, base = J && J.sfx; let ctx = null;
  const quiet = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("rm"); } catch (e) { return false; } };
  const VIB = { tap: 6, coin: [10, 30, 10], royal: [20, 40, 20, 40, 60], win: [15, 40, 15, 40, 40], error: [40, 40, 40], jump: 12, level: [20, 40, 20, 40, 20, 40, 80] };
  const tone = (f, at, dur, type, vol) => { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === "suspended") ctx.resume(); const o = ctx.createOscillator(), g = ctx.createGain(), t0 = ctx.currentTime + at; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); o.connect(g); g.connect(ctx.destination); o.start(t0); o.stop(t0 + dur + 0.02); };
  const NEW = {
    jump() { tone(330, 0, 0.12, "sine", 0.09); tone(660, 0.05, 0.12, "sine", 0.07); },
    error() { tone(220, 0, 0.14, "sawtooth", 0.06); tone(165, 0.12, 0.2, "sawtooth", 0.06); },
    win() { [523, 659, 784].forEach((f, i) => tone(f, i * 0.09, 0.3, "triangle", 0.09)); tone(1047, 0.3, 0.5, "sine", 0.08); },
    level() { [392, 494, 587, 784, 988, 1175].forEach((f, i) => { tone(f, i * 0.08, 0.35, "triangle", 0.08); tone(f * 2, i * 0.08, 0.2, "sine", 0.025); }); },
  };
  const play = (k) => { if (!J || !J.soundOn()) return; try { if (NEW[k]) NEW[k](); else base(k); if (VIB[k] && !quiet() && navigator.vibrate) navigator.vibrate(VIB[k]); } catch (e) {} };
  J.sfx = play; // everything that already calls Joy.sfx now gets vibration too
  document.addEventListener("pointerdown", (e) => { const b = e.target.closest && e.target.closest("button, .btn, [data-tab], .hub-tile, .hub-big, .seed, .tile"); if (b && !b.disabled && !b.closest("#shop, #tiers, .pass-card, .tabs, #dailyBtn")) play("tap"); }, true);
  // reward celebration: when a toast announces a win (🎉 level up / prize, 👑 VIP, 🐪 rare camel) a card pops with canvas confetti
  const toastEl = document.getElementById("toast");
  if (toastEl && window.MutationObserver) {
    let last = 0;
    new MutationObserver(() => {
      const tx = toastEl.textContent || ""; if (!toastEl.classList.contains("show") || !/^(🎉|👑|🐪|🏆)/.test(tx.trim()) || Date.now() - last < 1500) return; last = Date.now();
      const card = document.createElement("div"); card.className = "cel-card"; card.setAttribute("role", "status");
      const big = tx.trim().match(/^\S+/)[0]; card.innerHTML = '<div class="cel-e">' + big + '</div><div class="cel-t"></div>'; card.lastChild.textContent = tx.trim().slice(big.length).trim();
      document.body.appendChild(card); setTimeout(() => card.classList.add("out"), 2300); setTimeout(() => card.remove(), 2800);
      if (quiet()) return;
      const cv = document.createElement("canvas"), W = cv.width = innerWidth, H = cv.height = innerHeight; cv.className = "cel-cv"; document.body.appendChild(cv);
      const g = cv.getContext("2d"), C = ["#ffd23f", "#34d399", "#60a5fa", "#f472b6", "#fb923c", "#fff"], P = Array.from({ length: 90 }, () => ({ x: W / 2, y: H * .42, vx: (Math.random() - .5) * 13, vy: -Math.random() * 13 - 3, r: 3 + Math.random() * 4, c: C[(Math.random() * C.length) | 0], a: Math.random() * 6, va: (Math.random() - .5) * .4 }));
      let t0 = performance.now(); const step = (t) => { const e = t - t0; g.clearRect(0, 0, W, H); for (const q of P) { q.vy += .35; q.x += q.vx; q.y += q.vy; q.a += q.va; g.save(); g.translate(q.x, q.y); g.rotate(q.a); g.globalAlpha = Math.max(0, 1 - e / 2400); g.fillStyle = q.c; g.fillRect(-q.r, -q.r / 2, q.r * 2, q.r); g.restore(); } if (e < 2400) requestAnimationFrame(step); else cv.remove(); }; requestAnimationFrame(step);
    }).observe(toastEl, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  }
  // "Install the app": the home-screen icon opens Pi Oasis and hands over to Pi Browser (see the head script of index.html)
  (function () {
    const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone, pib = /PiBrowser/i.test(navigator.userAgent);
    if (standalone || pib) return;
    let dp = null; addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); dp = e; });
    const T = (k) => { try { return window.I18N.t(k); } catch (e) { return ""; } };
    window.__ins = async () => { if (dp) { const q = dp; dp = null; q.prompt(); try { const r = await q.userChoice; return r.outcome === "accepted" ? T("ins.done") : ""; } catch (e) { return ""; } } return T(/iPhone|iPad|iPod/i.test(navigator.userAgent) ? "ins.ios" : "ins.and"); };
    const mk = () => {
      if (document.getElementById("insBtn")) return;
      const host = document.querySelector("#piGate .pg-card"); if (!host) return;
      const b = document.createElement("button"); b.id = "insBtn"; b.type = "button"; b.className = "btn small ins-btn"; b.textContent = T("ins.btn");
      const note = document.createElement("p"); note.className = "hint ins-note"; note.hidden = true;
      b.addEventListener("click", async () => { if (dp) { dp.prompt(); try { const r = await dp.userChoice; if (r.outcome === "accepted") { note.textContent = T("ins.done"); note.hidden = false; } } catch (e) {} dp = null; } else { note.textContent = T(/iPhone|iPad|iPod/i.test(navigator.userAgent) ? "ins.ios" : "ins.and"); note.hidden = false; } });
      const open = host.querySelector(".pg-open"); (open ? open.parentNode : host).insertBefore(b, open ? open.nextSibling : null); b.after(note);
    };
    let n = 0; const iv = setInterval(() => { mk(); if (document.getElementById("insBtn") || ++n > 40) clearInterval(iv); }, 500);
    new MutationObserver(mk).observe(document.body, { childList: true });
  })();
  // ambient oasis music: soft desert wind and a slow oud-like melody made in code (off by default, own switch 🎵, stops when the app is hidden)
  (function () {
    const tools = document.querySelector(".hero-tools"); if (!tools || document.getElementById("ambBtn")) return;
    const T = (k) => { try { return window.I18N.t(k); } catch (e) { return ""; } };
    let on = false, ac = null, master = null, timer = 0, wind = null;
    const SC = [293.66, 329.63, 349.23, 440, 466.16, 587.33, 659.25]; // D minor-ish pentatonic-like scale
    const start = () => {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === "suspended") ac.resume();
      master = ac.createGain(); master.gain.value = 0.0001; master.gain.exponentialRampToValueAtTime(0.55, ac.currentTime + 2.5); master.connect(ac.destination);
      const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = buf.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = l * 6; }
      wind = ac.createBufferSource(); wind.buffer = buf; wind.loop = true;
      const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 500; const wg = ac.createGain(); wg.gain.value = 0.16;
      const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 0.08; lg.gain.value = 0.07; lfo.connect(lg); lg.connect(wg.gain); lfo.start();
      wind.connect(lp); lp.connect(wg); wg.connect(master); wind.start();
      let i = 3;
      const note = () => {
        if (!on) return; const t0 = ac.currentTime + 0.05; i = Math.max(0, Math.min(SC.length - 1, i + ((Math.random() * 5) | 0) - 2));
        const o = ac.createOscillator(), g = ac.createGain(); o.type = "triangle"; o.frequency.value = SC[i]; g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.08, t0 + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.8);
        o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + 1.9);
        if (Math.random() < 0.3) { const o2 = ac.createOscillator(), g2 = ac.createGain(); o2.type = "sine"; o2.frequency.value = SC[i] / 2; g2.gain.setValueAtTime(0.0001, t0); g2.gain.exponentialRampToValueAtTime(0.05, t0 + 0.02); g2.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.4); o2.connect(g2); g2.connect(master); o2.start(t0); o2.stop(t0 + 2.5); }
        timer = setTimeout(note, 1500 + Math.random() * 2600);
      }; note();
    };
    const stop = () => { clearTimeout(timer); if (master) { const m = master, w = wind; m.gain.cancelScheduledValues(ac.currentTime); m.gain.setValueAtTime(m.gain.value, ac.currentTime); m.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.8); setTimeout(() => { try { w.stop(); m.disconnect(); } catch (e) {} }, 900); master = null; } };
    const b = document.createElement("button"); b.id = "ambBtn"; b.type = "button"; b.className = "help-btn theme-btn";
    const paint = () => { b.textContent = on ? "🎵" : "🎶"; b.style.opacity = on ? 1 : .6; b.setAttribute("aria-pressed", on); b.setAttribute("aria-label", T(on ? "amb.on" : "amb.off")); b.title = b.getAttribute("aria-label"); };
    const set = (v) => { if (v === on) return; on = v; try { localStorage.setItem("oasis_amb", v ? "1" : "0"); } catch (e) {} if (on) start(); else stop(); paint(); };
    b.addEventListener("click", () => set(!on));
    document.addEventListener("visibilitychange", () => { if (document.hidden && on) { stop(); on = false; paint(); try { localStorage.setItem("oasis_amb", "0"); } catch (e) {} } });
    paint(); window.__amb = { get on() { return on; }, set };
  })();
  // Settings sheet: one ⚙️ button in the header opens a bottom sheet with sound, music, text size, reduce motion, language, install and guide
  (function () {
    const tools = document.querySelector(".hero-tools"); if (!tools || document.getElementById("setBtn")) return;
    const SET = {
      en: { title: "Settings", sound: "Sound and vibration", music: "Oasis music", motion: "Reduce motion", large: "Larger text", guide: "Open the guide", close: "Close" },
      ar: { title: "الإعدادات", sound: "الصوت والاهتزاز", music: "موسيقى الواحة", motion: "تقليل الحركة", large: "نص أكبر", guide: "افتح الدليل", close: "إغلاق" },
      fr: { title: "Réglages", sound: "Son et vibration", music: "Musique de l'oasis", motion: "Réduire les animations", large: "Texte plus grand", guide: "Ouvrir le guide", close: "Fermer" } };
    const T = (k) => { if (/^set\./.test(k)) { const l = (window.I18N && window.I18N.lang) || "en"; return (SET[l] || SET.en)[k.slice(4)]; } try { return window.I18N.t(k); } catch (e) { return ""; } }, de = document.documentElement, ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} };
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const b = document.createElement("button"); b.id = "setBtn"; b.type = "button"; b.className = "help-btn theme-btn"; b.textContent = "⚙️";
    const lab = () => { b.setAttribute("aria-label", T("set.title")); b.title = T("set.title"); }; lab(); document.addEventListener("langchange", lab);
    tools.insertBefore(b, tools.firstChild);
    const row = (id, label, on) => `<label class="set-row"><span>${esc(label)}</span><input type="checkbox" id="${id}" class="set-sw"${on ? " checked" : ""}><i class="set-knob"></i></label>`;
    b.addEventListener("click", () => {
      if (document.getElementById("setSheet")) return;
      const sh = document.createElement("div"); sh.className = "sheet"; sh.id = "setSheet"; sh.setAttribute("role", "dialog"); sh.setAttribute("aria-modal", "true");
      const l = window.I18N ? window.I18N.lang : "en";
      sh.innerHTML = `<div class="sheet-bg"></div><div class="sheet-card"><div class="grab"></div><h3>⚙️ ${esc(T("set.title"))}</h3>`
        + row("setSnd", "🔊 " + T("set.sound"), window.Joy ? Joy.soundOn() : true)
        + row("setAmb", "🎶 " + T("set.music"), !!(window.__amb && window.__amb.on))
        + row("setRm", "🐢 " + T("set.motion"), de.classList.contains("rm"))
        + row("setFs", "🔠 " + T("set.large"), de.getAttribute("data-fs") === "l")
        + `<div class="set-langs">${[["ar", "العربية"], ["en", "English"], ["fr", "Français"]].map(([k, n]) => `<button type="button" class="btn small${k === l ? " gold" : ""}" data-sl="${k}">${n}</button>`).join("")}</div>`
        + (window.__ins ? `<button type="button" class="btn small set-act" id="setIns">📲 ${esc(T("ins.btn").replace(/^📲\s*/, ""))}</button><p class="hint set-note" id="setNote" hidden></p>` : "")
        + `<button type="button" class="btn small set-act" id="setGuide">❓ ${esc(T("set.guide"))}</button><button type="button" class="btn set-act" id="setClose">${esc(T("set.close"))}</button></div>`;
      document.body.appendChild(sh);
      const close = () => sh.remove(), q = (id) => sh.querySelector("#" + id);
      sh.querySelector(".sheet-bg").addEventListener("click", close); q("setClose").addEventListener("click", close);
      q("setSnd").addEventListener("change", (e) => { if (window.Joy && Joy.soundOn() !== e.target.checked) { Joy.toggle(); Joy.sfx("tap"); } });
      q("setAmb").addEventListener("change", (e) => { if (window.__amb) window.__amb.set(e.target.checked); });
      q("setRm").addEventListener("change", (e) => { de.classList.toggle("rm", e.target.checked); ls("oasis_rm", e.target.checked ? "1" : "0"); });
      q("setFs").addEventListener("change", (e) => { if (e.target.checked) de.setAttribute("data-fs", "l"); else de.removeAttribute("data-fs"); ls("oasis_fs", e.target.checked ? "l" : "n"); });
      sh.querySelectorAll("[data-sl]").forEach((x) => x.addEventListener("click", () => { const s = document.getElementById("langSelect"); if (s) { s.value = x.dataset.sl; s.dispatchEvent(new Event("change", { bubbles: true })); } close(); }));
      if (q("setIns")) q("setIns").addEventListener("click", async () => { const m = await window.__ins(); const n = q("setNote"); if (m) { n.textContent = m; n.hidden = false; } });
      q("setGuide").addEventListener("click", () => { close(); const h = document.getElementById("helpBtn"); if (h) h.click(); });
    });
  })();
  // connection banner (offline / back online) and "new version available" prompt (compares the page's version stamp with the live one)
  (function () {
    const M = {
      en: { off: "You are offline. Your game will sync when the connection is back.", on: "Back online ✅", upd: "A new version is ready.", ref: "Refresh" },
      ar: { off: "لا يوجد اتصال. ستتم مزامنة لعبتك عند عودة الاتصال.", on: "عاد الاتصال ✅", upd: "يتوفر إصدار جديد.", ref: "تحديث" },
      fr: { off: "Hors ligne. Ta partie se synchronisera au retour de la connexion.", on: "De nouveau en ligne ✅", upd: "Une nouvelle version est prête.", ref: "Actualiser" } };
    const m = (k) => ((M[(window.I18N && window.I18N.lang) || "en"] || M.en)[k]);
    let pill = null, tm = 0;
    const show = (txt, keep) => { if (!pill) { pill = document.createElement("div"); pill.className = "net-pill"; pill.setAttribute("role", "status"); document.body.appendChild(pill); } pill.textContent = txt; pill.classList.add("show"); pill.classList.toggle("bad", !!keep); clearTimeout(tm); if (!keep) tm = setTimeout(() => pill.classList.remove("show"), 2500); };
    addEventListener("offline", () => show(m("off"), true));
    addEventListener("online", () => show(m("on"), false));
    if (navigator.onLine === false) show(m("off"), true);
    let shown = false;
    const check = async () => {
      if (shown || document.hidden || navigator.onLine === false) return;
      try {
        const r = await fetch(location.pathname, { cache: "no-store", headers: { accept: "text/html" } }); if (!r.ok) return;
        const mm = (await r.text()).match(/window\.__V="([0-9a-f]+)"/); if (!mm || !window.__V || mm[1] === window.__V) return;
        shown = true; const bar = document.createElement("div"); bar.className = "upd-bar"; bar.setAttribute("role", "status");
        const sp = document.createElement("span"); sp.textContent = m("upd"); const bt = document.createElement("button"); bt.type = "button"; bt.className = "btn small gold"; bt.textContent = m("ref"); bt.addEventListener("click", () => location.reload());
        bar.append(sp, bt); document.body.appendChild(bar);
      } catch (e) {}
    };
    setTimeout(check, 60000); setInterval(check, 300000); document.addEventListener("visibilitychange", () => { if (!document.hidden) setTimeout(check, 1500); });
    window.__fxCheck = check;
  })();
  // "Welcome back": after 30+ minutes away, a card shows how many dates the balance gained (read from the saved balance, nothing is promised)
  (function () {
    const W = {
      en: { t: "Welcome back!", d: "+{n} 🪙 while you were away", c: "Collect", x: "Close" },
      ar: { t: "أهلاً بعودتك!", d: "+{n} 🪙 أثناء غيابك", c: "اجمع", x: "إغلاق" },
      fr: { t: "Content de te revoir !", d: "+{n} 🪙 pendant ton absence", c: "Récolter", x: "Fermer" } };
    const w = (k) => ((W[(window.I18N && window.I18N.lang) || "en"] || W.en)[k]);
    const G = () => window.OasisGame, bal = () => { try { const v = Number(G().S.dates); return isFinite(v) ? v : null; } catch (e) { return null; } };
    const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} };
    const save = () => { const d = bal(); if (d !== null && !document.getElementById("piGate")) ls("oasis_seen", JSON.stringify({ t: Date.now(), d })); };
    document.addEventListener("visibilitychange", () => { if (document.hidden) save(); }); addEventListener("pagehide", save);
    let tries = 0;
    const go = () => {
      if (document.getElementById("piGate") || document.getElementById("tour") || document.getElementById("setSheet")) { if (++tries < 12) setTimeout(go, 2000); return; }
      const d = bal(); if (d === null || d <= 0) { if (++tries < 12) setTimeout(go, 1500); return; }
      let seen = null; try { seen = JSON.parse(ls("oasis_seen") || "null"); } catch (e) {}
      const shownAt = Number(ls("oasis_wb") || 0);
      if (seen && Date.now() - seen.t >= 30 * 60000 && d - seen.d > 0 && Date.now() - shownAt > 6 * 3600000) {
        ls("oasis_wb", String(Date.now())); const n = Math.round(d - seen.d);
        const card = document.createElement("div"); card.className = "cel-card wb"; card.setAttribute("role", "status");
        card.innerHTML = '<div class="cel-e">🌴</div><div class="cel-t"></div><div class="wb-sub"></div><button type="button" class="btn small wb-go"></button><button type="button" class="wb-x"></button>';
        card.querySelector(".cel-t").textContent = w("t"); card.querySelector(".wb-sub").textContent = w("d").replace("{n}", n.toLocaleString());
        card.querySelector(".wb-go").textContent = w("c"); card.querySelector(".wb-x").textContent = w("x");
        const close = () => { card.classList.add("out"); setTimeout(() => card.remove(), 500); };
        card.querySelector(".wb-go").addEventListener("click", () => { close(); const f = document.querySelector('[data-tab="farm"]'); if (f) f.click(); }); card.querySelector(".wb-x").addEventListener("click", close);
        document.body.appendChild(card); if (window.Joy) Joy.sfx("coin"); setTimeout(close, 9000);
      }
      save();
    };
    setTimeout(go, 1500); window.__fxWelcome = go;
  })();
  // new chat message alert: every answer of the chat list (already polled by chat.js) can pop a banner for private messages; tapping it opens the chat
  (function () {
    if (!window.PiBridge || !window.PiBridge.chatRooms) return;
    const W = { en: { n: "New message from", o: "Open" }, ar: { n: "رسالة جديدة من", o: "افتح" }, fr: { n: "Nouveau message de", o: "Ouvrir" } };
    const w = (k) => ((W[(window.I18N && window.I18N.lang) || "en"] || W.en)[k]);
    const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} };
    const PB = window.PiBridge, base = PB.chatRooms; let lastAt = 0, title0 = document.title;
    const seenMap = () => { try { return JSON.parse(ls("oasis_chat_seen") || "{}"); } catch (e) { return {}; } };
    const banner = (r) => {
      document.querySelectorAll(".chat-ban").forEach((x) => x.remove());
      const el = document.createElement("button"); el.type = "button"; el.className = "chat-ban"; el.setAttribute("role", "status");
      const a = document.createElement("b"); a.textContent = "💬 " + w("n") + " " + r.user; const s = document.createElement("span"); s.textContent = String((r.last && r.last.text) || "").slice(0, 80);
      el.append(a, s); document.body.appendChild(el);
      const close = () => { el.classList.add("out"); setTimeout(() => el.remove(), 400); };
      el.addEventListener("click", () => { close(); if (window.OasisChat) window.OasisChat.open(r.user); }); setTimeout(close, 8000);
      if (window.Joy) Joy.sfx("tap");
    };
    const after = (res) => {
      try {
        if (!res || !res.rooms) return res; const m = seenMap(); const first = !ls("oasis_chat_seen"); let pend = null;
        for (const r of res.rooms) { if (r.user && r.unread > 0 && r.last && r.last.id > (m[r.room] || 0)) { const chatEl = document.getElementById("chat"), chatOpen = chatEl && !chatEl.classList.contains("hidden"); if (!first && !document.hidden && !chatOpen) pend = pend || r; m[r.room] = r.last.id; } }
        ls("oasis_chat_seen", JSON.stringify(m)); if (pend) banner(pend);
        document.title = res.unread > 0 ? "(" + res.unread + ") " + title0.replace(/^\(\d+\)\s*/, "") : title0.replace(/^\(\d+\)\s*/, "");
      } catch (e) {}
      return res;
    };
    PB.chatRooms = async () => { lastAt = Date.now(); return after(await base()); };
    // coming back to the app: check once (at most once a minute) so a waiting message shows at once
    document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - lastAt > 60000 && window.OasisGame && window.OasisGame.account) PB.chatRooms().catch(() => {}); });
  })();
  // Oasis Market tab label in the player's language (kept here, not in the first-load language files)
  (function () {
    const N = { en: "Market", ar: "السوق", fr: "Marché" };
    const set = () => { const el = document.querySelector("#marketTab span"); if (el) el.textContent = N[(window.I18N && window.I18N.lang) || "en"] || N.en; };
    set(); document.addEventListener("langchange", set);
  })();
  window.Fx = { play };
})();
