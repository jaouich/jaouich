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
  window.Joy = { burst, say, soundOn, toggle: () => { try { localStorage.setItem("oasis_sound", soundOn() ? "0" : "1"); } catch (e) {} return soundOn(); } };
})();
