// Sound and haptics switch for the whole app: a small speaker button next to the theme button (uses Joy's sound switch).
(function () {
  if (!window.Joy) return;
  const tools = document.querySelector(".hero-tools"); if (!tools || document.getElementById("fxBtn")) return;
  const t = (k) => { try { return window.I18N.t(k); } catch (e) { return ""; } };
  const b = document.createElement("button"); b.id = "fxBtn"; b.type = "button"; b.className = "help-btn theme-btn";
  const paint = () => { const on = window.Joy ? window.Joy.soundOn() : true; b.textContent = on ? "🔊" : "🔇"; b.setAttribute("aria-label", t(on ? "jy.soundOn" : "jy.soundOff")); b.title = b.getAttribute("aria-label"); };
  b.addEventListener("click", () => { if (!window.Joy) return; window.Joy.toggle(); paint(); window.Joy.sfx("tap"); });
  document.addEventListener("langchange", paint);
  tools.insertBefore(b, tools.firstChild); paint();
  try { if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) navigator.serviceWorker.register("sw.js").catch(() => {}); } catch (e) {}
  // extra voices and phone vibration on top of Joy's sounds (all off with the sound switch and with "reduce motion")
  const J = window.Joy, base = J && J.sfx; let ctx = null;
  const quiet = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } };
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
  window.Fx = { play };
})();
