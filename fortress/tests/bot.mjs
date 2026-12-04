// A greedy player used by the tests: builds towers beside the road, upgrades them, calls the waves. Returns the action log.
import { B } from "../public/battle.js";
export function play(map, { mods, endless = false, waves = 20, stopHp = 0, towers = ["archer", "cannon", "frost", "tesla", "mortar"] } = {}) {
  const s = B.newGame(map, endless, mods), M = B.MAPS[map], log = [];
  const cells = [];
  for (let x = 0; x < B.W; x++) for (let y = 0; y < B.H; y++) {
    if (M.key.has(x + "," + y)) continue;
    let near = 0; for (const [px, py] of M.path) if ((px - x) ** 2 + (py - y) ** 2 <= 4) near++;
    cells.push({ x, y, near });
  }
  cells.sort((a, b) => b.near - a.near);
  const doit = (a) => { const bad = B.act(s, a); if (!bad) log.push([s.tick, a]); return !bad; };
  let ti = 0;
  const spend = () => {
    for (let guard = 0; guard < 40; guard++) {
      const free = cells.find((c) => !s.towers.some((t) => t.x === c.x && t.y === c.y));
      const kind = towers[ti % towers.length];
      if (free && s.towers.length < B.MAX_TOWERS && s.gold >= B.TOWER[kind].cost && s.towers.length < 6 + s.wave) { doit({ a: "place", x: free.x, y: free.y, k: kind }); ti++; continue; }
      const up = s.towers.filter((t) => t.lvl < 3).sort((a, b) => a.lvl - b.lvl)[0];
      if (up && s.gold >= B.TOWER[up.kind].up[up.lvl - 1]) { doit({ a: "up", x: up.x, y: up.y }); continue; }
      break;
    }
  };
  for (let w = 0; w < waves && !s.over; w++) {
    spend();
    if (!doit({ a: "wave" })) break;
    while (!s.over && !(s.cleared && !s.queue.length && !s.enemies.length)) { B.step(s); if (s.tick % 20 === 0) spend(); }
  }
  return { log, g: s };
}
