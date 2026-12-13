// Board geometry: terrain, line of sight, movement reach, forecasts.
// Pure functions over a mission map + unit list; no DOM, no state mutation
// except where a function name says so. Shared by engine, AI and tests.

import { BOARD_W, BOARD_H, TERRAIN } from "./config.js";

export const key = (x, y) => `${x},${y}`;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

export function terrainChar(map, x, y) {
  if (!inBounds(x, y)) return "#";
  return map[y][x] || ".";
}

export function terrainAt(map, x, y) {
  return TERRAIN[terrainChar(map, x, y)] || TERRAIN["."];
}

export function unitAt(units, x, y) {
  return units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

// Bresenham line between tile centres, endpoints excluded.
export function lineTiles(ax, ay, bx, by) {
  const tiles = [];
  let x = ax;
  let y = ay;
  const dx = Math.abs(bx - ax);
  const dy = -Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1;
  const sy = ay < by ? 1 : -1;
  let err = dx + dy;
  for (let guard = 0; guard < 64; guard += 1) {
    if (x === bx && y === by) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
    if (!(x === bx && y === by)) tiles.push([x, y]);
  }
  return tiles;
}

export function hasLos(map, ax, ay, bx, by) {
  if (manhattan(ax, ay, bx, by) <= 1) return true;
  return lineTiles(ax, ay, bx, by).every(
    ([x, y]) => !terrainAt(map, x, y).blocksLos,
  );
}

// Dijkstra over terrain costs. Occupied tiles block passage and landing;
// the mover's own tile is the free origin. Returns Map key -> {x,y,cost,from}.
export function reachableTiles(map, units, mover, budget) {
  const blocked = new Set(
    units.filter((u) => u.alive && u.id !== mover.id).map((u) => key(u.x, u.y)),
  );
  const best = new Map();
  const start = { x: mover.x, y: mover.y, cost: 0, from: null };
  best.set(key(mover.x, mover.y), start);
  const frontier = [start];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny) || blocked.has(key(nx, ny))) continue;
      const t = terrainAt(map, nx, ny);
      if (!t.passable) continue;
      const cost = cur.cost + t.moveCost;
      if (cost > budget) continue;
      const k = key(nx, ny);
      if (!best.has(k) || best.get(k).cost > cost) {
        const node = { x: nx, y: ny, cost, from: key(cur.x, cur.y) };
        best.set(k, node);
        frontier.push(node);
      }
    }
  }
  best.delete(key(mover.x, mover.y));
  return best;
}

export function pathTo(reach, mover, x, y) {
  const path = [];
  let k = key(x, y);
  const origin = key(mover.x, mover.y);
  while (k && k !== origin) {
    const node = reach.get(k);
    if (!node) return null;
    path.unshift([node.x, node.y]);
    k = node.from;
  }
  return path;
}

export function inWeaponRange(attacker, defender) {
  const d = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  return d >= attacker.rangeMin && d <= attacker.rangeMax;
}

export function canTarget(map, attacker, defender) {
  if (!attacker.alive || !defender.alive) return false;
  if (attacker.faction === defender.faction) return false;
  if (!inWeaponRange(attacker, defender)) return false;
  if (attacker.rangeMax > 1 && !hasLos(map, attacker.x, attacker.y, defender.x, defender.y)) {
    return false;
  }
  return true;
}

// The forecast is the contract with the player: every modifier is named,
// expected damage is shown, and a lethal-on-hit shot gets a KILLS badge.
export function forecast(map, attacker, defender, opts = {}) {
  const modifiers = [{ name: "Base accuracy", value: 85 }];
  let hit = 85 + (attacker.accuracyBonus || 0);
  if (attacker.accuracyBonus) {
    modifiers.push({ name: "Hawk Focus", value: attacker.accuracyBonus });
  }
  const atkTerrain = terrainAt(map, attacker.x, attacker.y);
  const defTerrain = terrainAt(map, defender.x, defender.y);
  if (atkTerrain.high) {
    hit += 10;
    modifiers.push({ name: "High ground", value: 10 });
  }
  if (defTerrain.cover && !opts.ignoreCover) {
    hit -= defTerrain.cover;
    modifiers.push({ name: "Forest cover", value: -defTerrain.cover });
  }
  if (opts.ignoreCover && defTerrain.cover) {
    modifiers.push({ name: "Piercing (cover ignored)", value: 0 });
  }
  if (defender.status && defender.status.mark > 0) {
    hit += 15;
    modifiers.push({ name: "Marked target", value: 15 });
  }
  if (opts.hitBonus) {
    hit += opts.hitBonus;
    modifiers.push({ name: opts.hitBonusName || "Ability bonus", value: opts.hitBonus });
  }
  hit = Math.max(5, Math.min(100, hit));

  let damage = Math.round((attacker.damage + (attacker.damageBonus || 0)) * (opts.damageScale || 1));
  damage = Math.max(1, damage);
  const shield = defender.shield || 0;
  const hpDamage = Math.max(0, damage - shield);
  const expected = Math.round(((hit / 100) * hpDamage) * 10) / 10;
  const kills = hpDamage >= defender.hp;
  return {
    hit,
    damage,
    shieldAbsorbed: Math.min(shield, damage),
    hpDamage,
    expected,
    kills,
    modifiers,
    distance: manhattan(attacker.x, attacker.y, defender.x, defender.y),
    los: hasLos(map, attacker.x, attacker.y, defender.x, defender.y),
    inRange: inWeaponRange(attacker, defender),
  };
}

// Why did that shot miss? Name the biggest negative modifier, honestly.
export function missReason(fc) {
  const negatives = fc.modifiers.filter((m) => m.value < 0);
  if (negatives.length) {
    const worst = negatives.sort((a, b) => a.value - b.value)[0];
    return `${worst.name} (${worst.value}%) turned the shot aside`;
  }
  return "the target twisted away at the last instant";
}

export function adjacentTiles(x, y) {
  return [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dx, dy]) => [x + dx, y + dy])
    .filter(([nx, ny]) => inBounds(nx, ny));
}
