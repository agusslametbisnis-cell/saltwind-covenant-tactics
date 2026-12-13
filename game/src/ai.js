// Enemy AI: for each activation it scores every reachable tile paired with
// every shot from that tile — expected damage, kill bonus, cover, high ground,
// focus on wounded/medics, avoiding overwatch lanes — then executes the best
// plan through the real rules.
import { coverValue, dist, forecastShot, hasLineOfSight, inRange, reachableTiles } from './board.js';
import { living, moveUnit, resolveAttack, useAbility } from './game.js';

function targetValue(state, attacker, target, fromTile) {
  const ghost = { ...attacker, x: fromTile.x, y: fromTile.y };
  if (!inRange(ghost, target) || !hasLineOfSight(state, ghost, target)) return null;
  const f = forecastShot(state, ghost, target);
  let score = f.expected * 2.2;
  if (f.kills) score += 26; // secure the kill (and the momentum AP)
  else if (f.critKills) score += 9;
  else if (target.hp <= target.maxHp * 0.35) score += 7; // finish the wounded
  if (target.cls === 'medic') score += 6; // shoot the healer
  if (target.cls === 'stormcaller' || target.cls === 'longbow') score += 3;
  if (target.marked > 0) score += 4;
  return { score, forecast: f };
}

function tileSafety(state, unit, tile) {
  let score = coverValue(state, tile.x, tile.y) * 0.22;
  // Prefer not to end beside several enemies who can flank next round.
  const adjacentFoes = living(state, 'player').filter((p) => dist(p, tile) === 1).length;
  score -= adjacentFoes * (unit.cls === 'brute' || unit.cls === 'captain' ? 1 : 4);
  // Ending inside an overwatch lane invites a free reaction shot.
  for (const watcher of living(state, 'player')) {
    if (!watcher.overwatch) continue;
    const ghost = { ...watcher };
    if (inRange(ghost, tile) && hasLineOfSight(state, ghost, tile)) score -= 6;
  }
  // Melee units want to close; shooters want standoff distance.
  const nearest = Math.min(...living(state, 'player').map((p) => dist(p, tile)), 99);
  if (unit.range[1] === 1) score -= nearest * 1.6;
  else score -= Math.abs(nearest - 3) * 1.1;
  return score;
}

// Plan one full activation (up to 2 AP, plus momentum). Returns a short
// description for tests.
export function planActivation(state, unit) {
  const actions = [];
  let guard = 0;
  while (unit.ap > 0 && unit.hp > 0 && guard < 5) {
    guard += 1;
    // Captain rallies early while the crew is healthy.
    if (unit.cls === 'captain' && state.round <= 2 && unit.abilities.includes('rally')
      && (unit.cooldowns.rally ?? 0) === 0 && living(state, 'enemy').length >= 4) {
      if (useAbility(state, unit, 'rally')) { actions.push('rally'); continue; }
    }
    // Hexer marks the most dangerous unmarked player in reach.
    if (unit.cls === 'hexer' && (unit.cooldowns.hex ?? 0) === 0) {
      const prey = living(state, 'player')
        .filter((p) => p.marked === 0 && dist(unit, p) <= 3 && hasLineOfSight(state, unit, p))
        .sort((a, b) => b.dmg - a.dmg)[0];
      if (prey && useAbility(state, unit, 'hex', prey)) { actions.push('hex'); continue; }
    }
    // Crossbow marks a healthy target it cannot finish, setting up the crew.
    if (unit.cls === 'crossbow' && (unit.cooldowns.mark ?? 0) === 0 && unit.ap === 2) {
      const prey = living(state, 'player')
        .filter((p) => p.marked === 0 && p.hp > 14 && dist(unit, p) <= 5 && hasLineOfSight(state, unit, p))
        .sort((a, b) => b.hp - a.hp)[0];
      if (prey && useAbility(state, unit, 'mark', prey)) { actions.push('mark'); continue; }
    }

    const reach = [...reachableTiles(state, unit).values()];
    const canMove = unit.ap >= 1;
    let best = null;
    for (const tile of reach) {
      const moveCost = (tile.x === unit.x && tile.y === unit.y) ? 0 : 1;
      if (moveCost > unit.ap) continue;
      const safety = tileSafety(state, unit, tile);
      // Option A: move (or stay) then shoot — needs AP for both.
      if (unit.ap - moveCost >= 1) {
        for (const target of living(state, 'player')) {
          const v = targetValue(state, unit, target, tile);
          if (!v) continue;
          const total = v.score + safety - moveCost * 0.5;
          if (!best || total > best.total) best = { total, tile, target, moveCost };
        }
      }
      // Option B: just reposition toward the fight.
      if (canMove && moveCost === 1) {
        const total = safety - 2;
        if (!best || total > best.total) best = { total, tile, target: null, moveCost };
      }
    }
    if (!best) break;
    if (best.moveCost === 1 && (best.tile.x !== unit.x || best.tile.y !== unit.y)) {
      if (!moveUnit(state, unit, best.tile)) break;
      actions.push('move');
      if (unit.hp === 0) break; // overwatch got them
    }
    if (best.target && unit.ap >= 1 && best.target.hp > 0) {
      // Brute/captain sometimes bash instead of a plain hit when it can stun.
      const bashReady = unit.abilities.includes('shieldBash')
        && (unit.cooldowns.shieldBash ?? 0) === 0 && dist(unit, best.target) === 1;
      // Raiders open with venom on a healthy target beside them.
      const venomReady = unit.abilities.includes('venom')
        && (unit.cooldowns.venom ?? 0) === 0 && dist(unit, best.target) === 1
        && best.target.venom === 0 && best.target.hp > 12;
      if (bashReady && best.target.hp > 9 && useAbility(state, unit, 'shieldBash', best.target)) {
        actions.push('shieldBash');
      } else if (venomReady && useAbility(state, unit, 'venom', best.target)) {
        actions.push('venom');
      } else {
        resolveAttack(state, unit, best.target);
        actions.push('attack');
      }
    } else if (best.moveCost === 0) {
      break; // nothing useful: hold position
    }
    if (actions.length && actions[actions.length - 1] === 'move' && !best.target && unit.ap === 0) break;
  }
  return actions;
}
