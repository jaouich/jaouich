// 🎉 Joy: a small confetti burst and a soft chime when something good happens. Respects "reduce motion" and has a sound switch.
(function () {
  const COLORS = ["#ffd23f", "#34d399", "#60a5fa", "#f472b6", "#fb923c"];
  const quiet = () => { try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } };
  const soundOn = () => { try { return localStorage.getItem("oasis_sound") !== "0"; } catch (e) { return true; } };
  let ctx = null;
  function chime(kind) {
    if (!soundOn()) return;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      const notes = kind === "big" ? [523, 659, 784, 1047] : [659, 880];
      notes.forEach((f, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sine"; o.frequency.value = f; const t0 = ctx.currentTime + i * 0.11; g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.12, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.28); o.connect(g); g.connect(ctx.destination); o.start(t0); o.stop(t0 + 0.3); });
    } catch (e) {}
  }
  // tiny synth voices for the shop: soft tap, coin "cha-ching", and a royal fanfare (all off when the sound switch is off)
  function tone(f, at, dur, type, vol) {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator(), g = ctx.createGain(), t0 = ctx.currentTime + at;
    o.type = type || "sine"; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.1, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(ctx.destination); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function sfx(kind) {
    if (!soundOn()) return;
    try {
      if (ctx && ctx.state === "suspended") ctx.resume();
      if (kind === "tap") { tone(520, 0, 0.07, "triangle", 0.07); tone(780, 0.03, 0.08, "triangle", 0.05); }
      else if (kind === "coin") { tone(988, 0, 0.09, "square", 0.05); tone(1319, 0.09, 0.4, "square", 0.05); tone(1976, 0.12, 0.3, "sine", 0.05); }
      else if (kind === "royal") { [392, 523, 659, 784, 1047].forEach((f, i) => { tone(f, i * 0.1, 0.45, "triangle", 0.09); tone(f * 2, i * 0.1, 0.3, "sine", 0.03); }); }
    } catch (e) {}
  }
  // a rain of coins / gems that falls from the top of the screen
  function rain(list) {
    if (quiet()) return;
    const set = list || ["🪙", "✨", "🪙", "💎"];
    for (let i = 0; i < 26; i++) {
      const el = document.createElement("div");
      el.className = "coin-rain"; el.textContent = set[i % set.length];
      el.style.cssText = "left:" + (Math.random() * 100) + "vw;animation-delay:" + (Math.random() * 0.5) + "s;animation-duration:" + (1.1 + Math.random() * 0.9) + "s;font-size:" + (16 + Math.random() * 16) + "px";
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 2200);
    }
  }
  // tapping any shop button gives a soft click and a small press ripple
  document.addEventListener("pointerdown", (e) => {
    const b = e.target.closest && e.target.closest("#shop [data-pack], #tiers [data-buy], .pass-card .btn, .tabs [data-tab], #dailyBtn, #quickStart, #shareRank, .seed, .tile");
    if (!b || b.disabled) return;
    sfx("tap");
  }, true);
  function burst(kind) {
    chime(kind);
    if (quiet()) return;
    const c = document.createElement("canvas"); c.className = "joy-canvas"; c.width = innerWidth; c.height = innerHeight;
    c.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999";
    document.body.appendChild(c);
    const g = c.getContext("2d"), n = kind === "big" ? 120 : 60;
    const ps = Array.from({ length: n }, () => ({ x: c.width / 2, y: c.height * 0.4, vx: (Math.random() - 0.5) * 12, vy: -Math.random() * 12 - 3, r: 3 + Math.random() * 4, col: COLORS[(Math.random() * COLORS.length) | 0], a: 1 }));
    let f = 0;
    (function step() {
      g.clearRect(0, 0, c.width, c.height);
      ps.forEach((p) => { p.x += p.vx; p.y += p.vy; p.vy += 0.35; p.a -= 0.012; g.globalAlpha = Math.max(0, p.a); g.fillStyle = p.col; g.fillRect(p.x, p.y, p.r, p.r * 1.6); });
      if (++f < 90) requestAnimationFrame(step); else c.remove();
    })();
  }
  // a cheerful line from Jerry, picked by day so it does not change on every redraw
  function say(kind) { const t = window.I18N.t, d = Math.floor(Date.now() / 86400000); return "🦊 " + t("jy." + kind + "." + (d % 3)); }
  // numbers marked data-count count up from their last shown value (data-ck keeps it between redraws)
  const last = {};
  function countUp(root) {
    const calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    (root || document).querySelectorAll("[data-count]").forEach((el) => {
      const to = Number(el.dataset.count) || 0, k = el.dataset.ck || "", from = k in last ? last[k] : to;
      if (k) last[k] = to;
      const fmt = (n) => Math.round(n).toLocaleString("en-US");
      if (calm || from === to) { el.textContent = fmt(to); return; }
      const t0 = performance.now();
      const step = (now) => { const p = Math.min(1, (now - t0) / 600); el.textContent = fmt(from + (to - from) * (1 - Math.pow(1 - p, 3))); if (p < 1 && el.isConnected) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  }
  window.Joy = { burst, sfx, rain, say, countUp, soundOn, toggle: () => { try { localStorage.setItem("oasis_sound", soundOn() ? "0" : "1"); } catch (e) {} return soundOn(); } };
})();
