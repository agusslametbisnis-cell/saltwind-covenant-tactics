// Decision-making for enemies and for the hero bot used in simulation.
// Both sides score the same things a human weighs: lethal shots first,
// then expected damage, cover, high ground, and distance to the fight.

import { terrainAt, manhattan, forecast, canTarget } from "./board.js";
import {
  activeUnit, legalMoves, legalTargets, performMove, performAttack,
  performAbility, abilityTargets, endActivation, log,
} from "./game.js";

function targetScore(state, attacker, defender, opts = {}) {
  const fc = forecast(state.map, attacker, defender, opts);
  let score = fc.expected * 10;
  if (fc.kills) score += 500 + fc.hit;
  if (defender.kind === "medic") score += 18; // kill the healer
  if (defender.kind === "mage" || defender.kind === "archer") score += 8;
  if (defender.status.taunt > 0 && attacker.faction === "enemy") score += 120;
  score += (1 - defender.hp / defender.maxHp) * 25;
  return { score, fc };
}

function bestTargetFrom(state, attacker, targets) {
  let best = null;
  for (const target of targets) {
    const { score, fc } = targetScore(state, attacker, target);
    if (!best || score > best.score) best = { target, score, fc };
  }
  return best;
}

// Score a destination tile: can I shoot from there, am I covered,
// am I closer to my prey, am I standing next to a brute like a fool?
function tileScore(state, unit, x, y, prey) {
  const ghost = { ...unit, x, y };
  let score = 0;
  const t = terrainAt(state.map, x, y);
  if (t.cover) score += 22;
  if (t.high) score += 16;
  const foes = state.units.filter((u) => u.alive && u.faction !== unit.faction);
  const shootable = foes.filter((f) => canTarget(state.map, ghost, f));
  if (shootable.length) {
    const best = bestTargetFrom(state, ghost, shootable);
    score += 90 + best.score;
  }
  if (prey) score -= manhattan(x, y, prey.x, prey.y) * 9;
  if (unit.rangeMin >= 2) {
    const nearest = Math.min(...foes.map((f) => manhattan(x, y, f.x, f.y)));
    if (nearest <= 1) score -= 60; // archers hate company
    if (nearest >= 2 && nearest <= 4) score += 12;
  }
  // Never be the second hero crowding Warlord Vex: his slam hits everyone.
  const boss = foes.find((f) => f.kind === "boss");
  if (boss && unit.faction === "hero" && manhattan(x, y, boss.x, boss.y) === 1) {
    const othersAdjacent = state.units.filter(
      (u) => u.alive && u.faction === "hero" && u.id !== unit.id
        && manhattan(u.x, u.y, boss.x, boss.y) === 1,
    ).length;
    if (othersAdjacent >= 1) score -= 85;
  }
  // Fragile heroes keep a step back from brutes.
  if (unit.faction === "hero" && unit.maxHp <= 30) {
    const bruteNear = foes.some(
      (f) => f.kind === "brute" && manhattan(x, y, f.x, f.y) === 1,
    );
    if (bruteNear) score -= 35;
  }
  return score;
}

function pickPrey(state, unit) {
  const foes = state.units.filter((u) => u.alive && u.faction !== unit.faction);
  if (!foes.length) return null;
  const taunter = foes.find((f) => f.status.taunt > 0);
  if (taunter && unit.faction === "enemy") return taunter;
  return foes
    .map((f) => ({
      f,
      score: manhattan(unit.x, unit.y, f.x, f.y) * 6
        + f.hp * 0.4
        - (f.kind === "medic" ? 14 : 0)
        - (f.kind === "crystal" ? 10 : 0),
    }))
    .sort((a, b) => a.score - b.score)[0].f;
}

function tryAbility(state, unit) {
  if (!unit.ability || unit.cooldown > 0 || state.ap < 1) return false;
  const id = unit.ability.id;
  const targets = abilityTargets(state, unit);
  if (!targets.length) return false;

  if (id === "mend") {
    const hurt = targets
      .filter((a) => a.hp <= a.maxHp - 8 || a.status.poison > 0 || a.status.stun > 0)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (hurt) return performAbility(state, unit, hurt);
    return false;
  }
  if (id === "cleave") {
    const adjacent = state.units.filter(
      (u) => u.alive && u.faction === "enemy" && manhattan(u.x, u.y, unit.x, unit.y) === 1,
    );
    if (adjacent.length >= 2) return performAbility(state, unit, unit);
    return false;
  }
  if (id === "bulwark") {
    const nearFoes = state.units.filter(
      (u) => u.alive && u.faction === "enemy" && manhattan(u.x, u.y, unit.x, unit.y) <= 3,
    ).length;
    if (nearFoes >= 2 && unit.shield < 6) return performAbility(state, unit, unit);
    return false;
  }
  if (id === "piercing") {
    const covered = targets.filter((t) => terrainAt(state.map, t.x, t.y).cover > 0);
    const pool = covered.length ? covered : targets;
    const best = bestTargetFrom(state, unit, pool);
    if (best && (covered.length || best.fc.kills)) {
      return performAbility(state, unit, best.target);
    }
    return false;
  }
  if (id === "chain") {
    const clustered = targets.filter((t) => state.units.some(
      (u) => u.alive && u.faction === "enemy" && u.id !== t.id
        && manhattan(u.x, u.y, t.x, t.y) <= 2,
    ));
    const pool = clustered.length ? clustered : targets;
    const best = bestTargetFrom(state, unit, pool);
    if (best && (clustered.length || best.fc.kills)) {
      return performAbility(state, unit, best.target);
    }
    return false;
  }
  return false;
}

// One full activation for whoever is active. Used by the UI for enemies
// (stepped with delays there) and by the simulator for both sides.
export function takeTurn(state, opts = {}) {
  const unit = activeUnit(state);
  if (!unit || state.phase !== "battle") return false;
  if (unit.kind === "crystal") { endActivation(state); return true; }

  let guard = 0;
  while (state.phase === "battle" && activeUnit(state)?.id === unit.id && state.ap > 0) {
    guard += 1;
    if (guard > 8) break;

    if (tryAbility(state, unit)) continue;

    const targets = legalTargets(state, unit);
    const best = targets.length ? bestTargetFrom(state, unit, targets) : null;

    // Shoot now if the shot is good, or if this is our last AP.
    if (best && (best.fc.hit >= 60 || best.fc.kills || state.ap === 1)) {
      performAttack(state, unit, best.target);
      continue;
    }

    // Otherwise reposition toward prey / cover / a firing line.
    const prey = pickPrey(state, unit);
    const reach = legalMoves(state, unit);
    if (!reach.size) {
      if (best) { performAttack(state, unit, best.target); continue; }
      break;
    }
    let bestTile = null;
    for (const node of reach.values()) {
      const score = tileScore(state, unit, node.x, node.y, prey);
      if (!bestTile || score > bestTile.score) bestTile = { ...node, score };
    }
    const stayScore = tileScore(state, unit, unit.x, unit.y, prey);
    if (bestTile && bestTile.score > stayScore + 2) {
      performMove(state, unit, bestTile.x, bestTile.y);
      continue;
    }
    if (best) { performAttack(state, unit, best.target); continue; }
    if (bestTile && prey && manhattan(bestTile.x, bestTile.y, prey.x, prey.y)
      < manhattan(unit.x, unit.y, prey.x, prey.y)) {
      performMove(state, unit, bestTile.x, bestTile.y);
      continue;
    }
    break;
  }

  if (state.phase === "battle" && activeUnit(state)?.id === unit.id) {
    if (!opts.quiet) log(state, `${unit.name} ends the activation.`);
    endActivation(state);
  }
  return true;
}

// Full bot-vs-AI battle for balance tests. Returns when the mission
// resolves or the activation cap is hit (a stalemate is a bug signal).
export function simulateBattle(state, maxActivations = 400) {
  let activations = 0;
  while (state.phase === "battle" && activations < maxActivations) {
    takeTurn(state, { quiet: true });
    activations += 1;
  }
  return {
    phase: state.phase,
    activations,
    rounds: state.round,
    heroesAlive: state.units.filter((u) => u.faction === "hero" && u.alive).length,
    enemiesAlive: state.units.filter((u) => u.faction === "enemy" && u.alive).length,
  };
}
