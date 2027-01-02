// Loads the big screens only when a player first opens them (the first tap loads the file, then the tap is repeated).
// Startup downloads and parses much less code; every screen works exactly as before once loaded.
(function () {
  const V = window.__V ? "?v=" + window.__V : "";
  // button id -> script files (in order)
  const MAP = {
    ownerOpen: ["owner"], marketTab: ["market"], garageOpen: ["garage"], boardOpen: ["board"], supportOpen: ["support"], competeOpen: ["compete"], refRaceOpen: ["compete"],
    castleOpen: ["castle-logic", "castle"], robotsOpen: ["robots-logic", "joy", "robots", "economy"], guideOpen: ["joy", "guide"], derbyOpen: ["anim-kit", "derby"], jamOpen: ["jam-logic", "jam"], expressOpen: ["express-logic", "express-art", "express"], ofarmOpen: ["ofarm-logic", "express-art", "ofarm"], rallyOpen: ["rally-logic", "anim-kit", "rally"], evOpen: ["events"], magOpen: ["mag"], mergeOpen: ["anim-kit", "merge"], courtOpen: ["court"], vipcOpen: ["vipc"], payOpen: ["pay"],
  };
  // "NEW" pills on the hub buttons disappear once the player has opened that screen
  try { document.querySelectorAll(".hub-new[data-new]").forEach((x) => { if (localStorage.getItem("oasis_seen_" + x.dataset.new)) x.remove(); }); } catch (e) {}
  const done = {}, busy = {};
  addEventListener("load", () => setTimeout(() => one("notice").catch(() => {}), 3000)); // entry notice, after the first paint
  function one(name) {
    if (done[name]) return Promise.resolve();
    return (busy[name] ||= new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = name + ".js" + V;
      s.onload = () => { done[name] = true; res(); };
      s.onerror = () => { delete busy[name]; rej(new Error("load " + name)); };
      document.head.appendChild(s);
    }));
  }
  async function all(list) { for (const n of list) await one(n); }
  const sel = Object.keys(MAP).map((k) => "#" + k).join(",");
  document.addEventListener("click", (e) => {
    const b = e.target && e.target.closest ? e.target.closest(sel) : null;
    if (!b) return;
    const list = MAP[b.id];
    if (list.every((n) => done[n])) return; // already loaded: the normal handlers run
    e.stopImmediatePropagation(); e.preventDefault();
    if (b.__lazyBusy) return; b.__lazyBusy = true;
    all(list).then(() => { b.__lazyBusy = false; b.click(); }).catch(() => {
      b.__lazyBusy = false;
      try { window.OasisGame && window.OasisGame.toast && window.OasisGame.toast(window.I18N.t("t.offline") || "Offline"); } catch (x) {}
    });
  }, true);
  window.JLazy = { load: (name) => all(Array.isArray(name) ? name : [name]) };
})();
