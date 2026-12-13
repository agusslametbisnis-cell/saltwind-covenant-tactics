// Board geometry: terrain lookup, Dijkstra movement, line of sight, shot
// forecasts, ability previews and enemy threat tiles.
// Pure functions over the game state — no DOM, so tests can drive them in Node.
import { COLS, ROWS, TERRAIN } from './config.js';

export const key = (x, y) => `${x},${y}`;
export const inside = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function terrainAt(state, x, y) {
  return TERRAIN[state.map[y][x]] ?? TERRAIN['.'];
}

export function unitAt(state, x, y) {
  return state.units.find((u) => u.hp > 0 && u.x === x && u.y === y) ?? null;
}

// Dijkstra over terrain costs. Occupied tiles block passage and landing.
// Returns Map key -> {x, y, cost, path:[{x,y}...]} including the start tile at cost 0.
export function reachableTiles(state, unit, budget = unit.move) {
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  const best = new Map([[key(unit.x, unit.y), start]]);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (best.get(key(cur.x, cur.y)).cost < cur.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx;
      const y = cur.y + dy;
      if (!inside(x, y)) continue;
      const t = terrainAt(state, x, y);
      if (!t.passable) continue;
      const occupant = unitAt(state, x, y);
      if (occupant && occupant.id !== unit.id) continue;
      const cost = cur.cost + t.cost;
      if (cost > budget) continue;
      const prev = best.get(key(x, y));
      if (prev && prev.cost <= cost) continue;
      const node = { x, y, cost, path: [...cur.path, { x, y }] };
      best.set(key(x, y), node);
      queue.push(node);
    }
  }
  return best;
}

// Bresenham line; ruin tiles between the endpoints block the shot.
export function hasLineOfSight(state, a, b) {
  let x = a.x;
  let y = a.y;
  const dx = Math.abs(b.x - a.x);
  const dy = -Math.abs(b.y - a.y);
  const sx = a.x < b.x ? 1 : -1;
  const sy = a.y < b.y ? 1 : -1;
  let err = dx + dy;
  for (let guard = 0; guard < 64; guard += 1) {
    if (x === b.x && y === b.y) return true;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
    if ((x !== b.x || y !== b.y) && terrainAt(state, x, y).blocks) return false;
  }
  return true;
}

export function inRange(unit, target, range = unit.range) {
  const d = dist(unit, target);
  return d >= range[0] && d <= range[1];
}

// Full forecast for a basic attack, with every modifier named so the UI can
// tell the player exactly why a shot might miss. Also reports expected
// damage and whether a hit (or only a crit) would finish the target.
export function forecastShot(state, attacker, target) {
  const notes = [];
  let hit = attacker.acc + (state.bonus?.acc ?? 0) * (attacker.side === 'player' ? 1 : 0);
  const cover = terrainAt(state, target.x, target.y).cover;
  if (cover > 0) { hit -= cover; notes.push(`${terrainAt(state, target.x, target.y).name} cover −${cover}%`); }
  if (terrainAt(state, attacker.x, attacker.y).high && !terrainAt(state, target.x, target.y).high) {
    hit += 10; notes.push('High ground +10%');
  }
  if (terrainAt(state, target.x, target.y).high && !terrainAt(state, attacker.x, attacker.y).high) {
    hit -= 10; notes.push('Target on high ground −10%');
  }
  if (target.marked > 0) { hit += 20; notes.push('Marked +20%'); }
  // Flank: an ally of the attacker stands beside the target.
  const flanked = state.units.some((u) => u.hp > 0 && u.side === attacker.side
    && u.id !== attacker.id && dist(u, target) === 1);
  let dmg = attacker.dmg + attacker.dmgBonus + (attacker.side === 'player' ? (state.bonus?.dmg ?? 0) : 0);
  if (flanked && dist(attacker, target) === 1) { hit += 10; dmg += 2; notes.push('Flanking ally +10%, +2 dmg'); }
  if (target.marked > 0) dmg += 2;
  dmg = Math.max(1, dmg - target.armour);
  if (target.armour > 0) notes.push(`Armour −${target.armour} dmg`);
  hit = Math.max(5, Math.min(98, hit));
  const critDmg = Math.ceil(dmg * 1.5);
  const effectiveHp = target.hp + target.shield;
  return {
    hit, dmg, critDmg, crit: 10, notes, flanked,
    expected: Math.round((hit / 100) * (0.9 * dmg + 0.1 * critDmg) * 10) / 10,
    kills: dmg >= effectiveHp,
    critKills: critDmg >= effectiveHp,
  };
}

export function coverValue(state, x, y) {
  return terrainAt(state, x, y).cover + (terrainAt(state, x, y).high ? 10 : 0);
}

// Preview where an ability would land, so the renderer can draw arc lines
// (chain lightning) or splash tiles (volley) before the player commits.
// Returns [{unit, dmg}] in resolution order, mirroring game.useAbility.
export function abilityPreview(state, unit, abilityId, target) {
  if (!target) return [];
  const foes = state.units.filter((u) => u.hp > 0 && u.side === target.side);
  if (abilityId === 'chain') {
    const out = [{ unit: target, dmg: Math.max(1, 7 - target.armour) }];
    let from = target;
    for (const dmg of [5, 3]) {
      const next = foes
        .filter((u) => u.id !== from.id && !out.some((o) => o.unit.id === u.id) && dist(u, from) <= 2)
        .sort((a, b) => dist(a, from) - dist(b, from))[0];
      if (!next) break;
      out.push({ unit: next, dmg: Math.max(1, dmg - next.armour) });
      from = next;
    }
    return out;
  }
  if (abilityId === 'volley') {
    return foes.filter((u) => dist(u, target) <= 1)
      .map((u) => ({ unit: u, dmg: Math.max(1, 6 - u.armour) }));
  }
  if (abilityId === 'shieldBash') return [{ unit: target, dmg: Math.max(1, 5 - target.armour) }];
  if (abilityId === 'gale') return [{ unit: target, dmg: Math.max(1, 3 - target.armour) }];
  if (abilityId === 'venom') return [{ unit: target, dmg: Math.max(1, 4 - target.armour) }];
  return [{ unit: target, dmg: 0 }];
}

// Tiles an enemy could attack next activation: every reachable tile paired
// with its weapon range, sight permitting. Shown as a faint danger wash
// when the player inspects that enemy, so positioning reads at a glance.
export function threatTiles(state, enemy) {
  const tiles = new Set();
  if (enemy.cls === 'crystal' || enemy.hp <= 0) return tiles;
  for (const node of reachableTiles(state, enemy).values()) {
    const ghost = { x: node.x, y: node.y };
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        const d = Math.abs(x - node.x) + Math.abs(y - node.y);
        if (d < enemy.range[0] || d > enemy.range[1]) continue;
        if (hasLineOfSight(state, ghost, { x, y })) tiles.add(key(x, y));
      }
    }
  }
  return tiles;
}
