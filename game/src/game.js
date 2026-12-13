// Cinder Oath Tactics — battle engine.
// Owns state transitions only: activations, actions, status, objectives,
// upgrades. Rendering, input and enemy decision-making live elsewhere.

import { HERO_CLASSES, ENEMY_TYPES, MISSIONS, UPGRADES } from "./config.js";
import {
  terrainAt, reachableTiles, canTarget, forecast, missReason,
  manhattan, hasLos, adjacentTiles, unitAt,
} from "./board.js";

let nextUnitId = 1;

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s |= 0; s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function freshStatus() {
  return { poison: 0, stun: 0, mark: 0, taunt: 0 };
}

function makeHero(classId, x, y) {
  const c = HERO_CLASSES[classId];
  return {
    id: `u${nextUnitId++}`, faction: "hero", kind: classId,
    name: c.heroName, title: c.name, glyph: c.glyph, color: c.color,
    x, y, maxHp: c.hp, hp: c.hp, damage: c.damage, move: c.move,
    speed: c.speed, rangeMin: c.rangeMin, rangeMax: c.rangeMax,
    weapon: c.weapon, ability: c.ability, blurb: c.blurb,
    alive: true, shield: 0, cooldown: 0,
    damageBonus: 0, accuracyBonus: 0, status: freshStatus(),
  };
}

function makeEnemy(typeId, x, y, index) {
  const c = ENEMY_TYPES[typeId];
  const label = typeId === "boss" || typeId === "crystal"
    ? c.name : `${c.name} ${index + 1}`;
  return {
    id: `u${nextUnitId++}`, faction: "enemy", kind: typeId,
    name: label, title: c.name, glyph: c.glyph, color: c.color,
    x, y, maxHp: c.hp, hp: c.hp, damage: c.damage, move: c.move,
    speed: c.speed, rangeMin: c.rangeMin, rangeMax: c.rangeMax,
    weapon: c.weapon, ability: null, blurb: c.blurb,
    alive: true, shield: 0, cooldown: 0,
    damageBonus: 0, accuracyBonus: 0, status: freshStatus(),
  };
}

export function createGame(seed = 20261213) {
  const state = {
    seed, rng: makeRng(seed),
    phase: "brief", // brief | battle | upgrade | victory | defeat
    missionIndex: 0, mission: null, map: null,
    heroes: Object.keys(HERO_CLASSES).map((id, i) => makeHero(id, i, 0)),
    units: [], queue: [], queuePos: 0, round: 1,
    activeId: null, ap: 0, momentumUsed: false,
    log: [], banner: null, fx: [],
    upgradesTaken: [],
    stats: { shots: 0, hits: 0, kills: 0, heals: 0, rounds: 0, missionsWon: 0 },
  };
  startMission(state, 0, { fullHeal: true });
  state.phase = "brief";
  return state;
}

export function startMission(state, missionIndex, opts = {}) {
  const mission = MISSIONS[missionIndex];
  state.missionIndex = missionIndex;
  state.mission = mission;
  state.map = mission.map;
  state.phase = "battle";
  state.round = 1;
  state.fx = [];
  state.banner = null;

  const counters = {};
  const enemies = mission.enemies.map(([type, x, y]) => {
    counters[type] = (counters[type] || 0) + 1;
    return makeEnemy(type, x, y, counters[type] - 1);
  });

  state.heroes.forEach((hero, i) => {
    const [x, y] = mission.heroSpawns[i];
    hero.x = x; hero.y = y;
    hero.alive = true;
    hero.shield = 0;
    hero.cooldown = 0;
    hero.status = freshStatus();
    hero.hp = opts.fullHeal
      ? hero.maxHp
      : Math.min(hero.maxHp, Math.max(hero.hp, Math.ceil(hero.maxHp * 0.8)));
  });

  state.units = [...state.heroes, ...enemies];
  buildQueue(state);
  log(state, `— ${mission.name} —`);
  log(state, `Objective: ${mission.objective}`);
  beginActivation(state);
  return state;
}

export function log(state, text, kind = "info") {
  state.log.push({ text, kind, round: state.round });
  if (state.log.length > 220) state.log.splice(0, state.log.length - 220);
}

export function buildQueue(state) {
  state.queue = state.units
    .filter((u) => u.alive && u.kind !== "crystal")
    .sort((a, b) => (b.speed - a.speed) || (a.faction === b.faction ? 0 : a.faction === "hero" ? -1 : 1))
    .map((u) => u.id);
  state.queuePos = 0;
}

export function unitById(state, id) {
  return state.units.find((u) => u.id === id) || null;
}

export function activeUnit(state) {
  return unitById(state, state.activeId);
}

// NOW + NEXT rail: living queued units from the current position, wrapping.
export function initiativeRail(state, count = 8) {
  const rail = [];
  const seen = new Set();
  for (let step = 0; step < state.queue.length * 2 && rail.length < count; step += 1) {
    const id = state.queue[(state.queuePos + step) % state.queue.length];
    const unit = unitById(state, id);
    if (!unit || !unit.alive) continue;
    if (seen.has(id)) break; // one entry per unit; next round repeats the order
    seen.add(id);
    rail.push({ unit, now: step === 0, nextRound: state.queuePos + step >= state.queue.length });
  }
  return rail;
}

function beginActivation(state) {
  // Skip the dead; wrap into a new round when the queue is exhausted.
  for (let guard = 0; guard < 200; guard += 1) {
    if (state.phase !== "battle") return;
    if (state.queuePos >= state.queue.length) {
      state.round += 1;
      state.stats.rounds = Math.max(state.stats.rounds, state.round);
      buildQueue(state);
      log(state, `— Round ${state.round} —`, "round");
    }
    const unit = unitById(state, state.queue[state.queuePos]);
    if (!unit || !unit.alive) { state.queuePos += 1; continue; }

    state.activeId = unit.id;
    state.ap = 2;
    state.momentumUsed = false;
    if (unit.cooldown > 0) unit.cooldown -= 1;

    if (unit.status.poison > 0) {
      unit.status.poison -= 1;
      applyDamage(state, unit, 3, "Poison", null, { ignoreShield: true });
      log(state, `${unit.name} suffers 3 poison damage.`, "status");
      if (!unit.alive) { state.queuePos += 1; continue; }
    }
    if (unit.status.stun > 0) {
      unit.status.stun -= 1;
      log(state, `${unit.name} is stunned and loses the activation.`, "status");
      state.queuePos += 1;
      continue;
    }
    if (unit.status.mark > 0) unit.status.mark -= 1;
    if (unit.status.taunt > 0) unit.status.taunt -= 1;
    return;
  }
}

export function endActivation(state) {
  if (state.phase !== "battle") return;
  state.queuePos += 1;
  state.fx = [];
  beginActivation(state);
}

export function legalMoves(state, unit) {
  if (!unit || !unit.alive || state.ap < 1) return new Map();
  return reachableTiles(state.map, state.units, unit, unit.move);
}

export function legalTargets(state, unit) {
  return state.units.filter((u) => canTarget(state.map, unit, u));
}

export function performMove(state, unit, x, y) {
  if (state.phase !== "battle" || unit.id !== state.activeId || state.ap < 1) return false;
  const reach = legalMoves(state, unit);
  if (!reach.has(`${x},${y}`)) return false;
  unit.x = x; unit.y = y;
  state.ap -= 1;
  const t = terrainAt(state.map, x, y);
  log(state, `${unit.name} moves to ${t.name.toLowerCase()} (${x + 1},${y + 1}).`);
  maybeAutoEnd(state);
  return true;
}

function applyDamage(state, target, amount, source, attacker, opts = {}) {
  let remaining = amount;
  if (!opts.ignoreShield && target.shield > 0) {
    const absorbed = Math.min(target.shield, remaining);
    target.shield -= absorbed;
    remaining -= absorbed;
    if (absorbed > 0) log(state, `${target.name}'s shield absorbs ${absorbed}.`, "status");
  }
  target.hp -= remaining;
  if (target.hp <= 0 && target.alive) {
    target.hp = 0;
    target.alive = false;
    log(state, `${target.name} falls to ${source}!`, "kill");
    if (attacker && attacker.faction === "hero") state.stats.kills += 1;
    grantMomentum(state, attacker);
    checkObjective(state);
  }
  return remaining;
}

function grantMomentum(state, attacker) {
  if (!attacker || attacker.id !== state.activeId) return;
  if (state.momentumUsed || state.phase !== "battle") return;
  state.momentumUsed = true;
  state.ap += 1;
  state.banner = { title: "MOMENTUM +1 AP", text: `${attacker.name}'s killing blow earns another action.` };
  log(state, `Momentum! ${attacker.name} gains +1 AP for the killing blow.`, "momentum");
}

function resolveShot(state, attacker, defender, opts = {}) {
  const fc = forecast(state.map, attacker, defender, opts);
  const roll = Math.floor(state.rng() * 100) + 1;
  const hit = roll <= fc.hit;
  if (attacker.faction === "hero") {
    state.stats.shots += 1;
    if (hit) state.stats.hits += 1;
  }
  const label = opts.label || attacker.weapon;
  if (hit) {
    log(state, `${attacker.name} hits ${defender.name} with ${label} for ${fc.damage} (${fc.hit}% forecast, rolled ${roll}).`, "hit");
    applyDamage(state, defender, fc.damage, label, attacker);
    if (defender.alive && opts.onHit) opts.onHit(defender);
  } else {
    log(state, `${attacker.name} misses ${defender.name} with ${label} (${fc.hit}% forecast, rolled ${roll}) — ${missReason(fc)}.`, "miss");
  }
  state.fx = [{ type: "shot", from: [attacker.x, attacker.y], to: [defender.x, defender.y], hit }];
  return { hit, fc, roll };
}

export function performAttack(state, attacker, defender) {
  if (state.phase !== "battle" || attacker.id !== state.activeId || state.ap < 1) return null;
  if (!canTarget(state.map, attacker, defender)) return null;

  // Warlord slam: crowd him with 2+ adjacent heroes and everyone pays.
  if (attacker.kind === "boss") {
    const adjacentHeroes = state.units.filter(
      (u) => u.alive && u.faction === "hero" && manhattan(u.x, u.y, attacker.x, attacker.y) === 1,
    );
    if (adjacentHeroes.length >= 2) {
      state.ap -= 1;
      log(state, `${attacker.name} slams the ground — every adjacent hero is struck!`, "hit");
      state.fx = adjacentHeroes.map((h) => ({ type: "shot", from: [attacker.x, attacker.y], to: [h.x, h.y], hit: true }));
      adjacentHeroes.forEach((h) => resolveShot(state, attacker, h, { label: "Ground Slam", damageScale: 0.8 }));
      maybeAutoEnd(state);
      return { slam: true };
    }
  }

  state.ap -= 1;
  const onHit = (target) => {
    if (attacker.kind === "hexer") {
      target.status.poison = Math.max(target.status.poison, 2);
      log(state, `${target.name} is poisoned.`, "status");
    }
    if (attacker.kind === "brute" && state.rng() < 0.35) {
      target.status.stun = Math.max(target.status.stun, 1);
      log(state, `${target.name} is stunned by the blow!`, "status");
    }
  };
  const result = resolveShot(state, attacker, defender, { onHit });
  maybeAutoEnd(state);
  return result;
}

export function abilityTargets(state, unit) {
  if (!unit.ability || unit.cooldown > 0) return [];
  const id = unit.ability.id;
  if (id === "mend") {
    return state.units.filter(
      (u) => u.alive && u.faction === "hero" && manhattan(u.x, u.y, unit.x, unit.y) <= 3,
    );
  }
  if (id === "cleave" || id === "bulwark") return [unit];
  if (id === "piercing") return legalTargets(state, unit);
  if (id === "chain") {
    return state.units.filter(
      (u) => u.alive && u.faction === "enemy"
        && manhattan(u.x, u.y, unit.x, unit.y) <= 3
        && hasLos(state.map, unit.x, unit.y, u.x, u.y),
    );
  }
  return [];
}

export function performAbility(state, unit, target) {
  if (state.phase !== "battle" || unit.id !== state.activeId || state.ap < 1) return false;
  if (!unit.ability || unit.cooldown > 0) return false;
  const id = unit.ability.id;
  const valid = abilityTargets(state, unit);
  if (target && !valid.includes(target)) return false;

  state.ap -= 1;
  unit.cooldown = unit.ability.cooldown + 1; // ticks down at activation start

  if (id === "cleave") {
    const foes = adjacentTiles(unit.x, unit.y)
      .map(([x, y]) => unitAt(state.units, x, y))
      .filter((u) => u && u.faction === "enemy");
    if (!foes.length) { state.ap += 1; unit.cooldown = 0; return false; }
    log(state, `${unit.name} cleaves ${foes.map((f) => f.name).join(", ")}!`, "hit");
    foes.forEach((foe) => resolveShot(state, unit, foe, { label: "Cleave", damageScale: 0.75 }));
  } else if (id === "mend") {
    const ally = target || valid.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    const healed = Math.min(14, ally.maxHp - ally.hp);
    ally.hp += healed;
    ally.status.poison = 0;
    ally.status.stun = 0;
    state.stats.heals += healed;
    log(state, `${unit.name} mends ${ally.name} for ${healed} and cleanses status.`, "heal");
    state.fx = [{ type: "heal", from: [unit.x, unit.y], to: [ally.x, ally.y], hit: true }];
  } else if (id === "piercing") {
    const result = resolveShot(state, unit, target, {
      label: "Piercing Shot", ignoreCover: true, hitBonus: 10, hitBonusName: "Piercing Shot",
      onHit: (t) => { t.status.mark = Math.max(t.status.mark, 2); log(state, `${t.name} is marked.`, "status"); },
    });
    if (!result.hit) log(state, "The piercing arrow still whistles past.", "miss");
  } else if (id === "chain") {
    const first = resolveShot(state, unit, target, { label: "Chain Lightning", hitBonus: 5, hitBonusName: "Arc charge" });
    const others = state.units.filter(
      (u) => u.alive && u.faction === "enemy" && u.id !== target.id
        && manhattan(u.x, u.y, target.x, target.y) <= 2,
    ).sort((a, b) => manhattan(a.x, a.y, target.x, target.y) - manhattan(b.x, b.y, target.x, target.y));
    if (first.hit && others.length) {
      const arc = others[0];
      log(state, `Lightning arcs from ${target.name} to ${arc.name}!`, "hit");
      resolveShot(state, unit, arc, { label: "Chain arc", damageScale: 0.6, hitBonus: 20, hitBonusName: "Chain arc" });
      state.fx.push({ type: "chain", from: [target.x, target.y], to: [arc.x, arc.y], hit: true });
    }
  } else if (id === "bulwark") {
    unit.shield += 12;
    unit.status.taunt = 2;
    const allies = adjacentTiles(unit.x, unit.y)
      .map(([x, y]) => unitAt(state.units, x, y))
      .filter((u) => u && u.faction === "hero");
    allies.forEach((a) => { a.shield += 8; });
    log(state, `${unit.name} raises Bulwark: +12 shield, adjacent allies +8, enemies taunted.`, "status");
    state.fx = [{ type: "shield", from: [unit.x, unit.y], to: [unit.x, unit.y], hit: true }];
  }

  maybeAutoEnd(state);
  return true;
}

function maybeAutoEnd(state) {
  if (state.phase === "battle" && state.ap <= 0) endActivation(state);
}

export function checkObjective(state) {
  if (state.phase !== "battle") return;
  const heroesAlive = state.units.some((u) => u.alive && u.faction === "hero");
  if (!heroesAlive) {
    state.phase = "defeat";
    log(state, "The oath-band has fallen.", "kill");
    return;
  }
  const enemies = state.units.filter((u) => u.faction === "enemy");
  const type = state.mission.objectiveType;
  let won = false;
  if (type === "rout") won = enemies.every((u) => !u.alive);
  if (type === "boss") won = enemies.filter((u) => u.kind === "boss").every((u) => !u.alive);
  if (type === "crystals") {
    const crystalsDown = enemies.filter((u) => u.kind === "crystal").every((u) => !u.alive);
    won = crystalsDown && enemies.every((u) => !u.alive);
    if (crystalsDown && !won) log(state, "Both crystals are shattered — rout the rest!", "momentum");
  }
  if (!won) return;
  state.stats.missionsWon += 1;
  log(state, `${state.mission.name} complete!`, "momentum");
  if (state.missionIndex >= MISSIONS.length - 1) {
    state.phase = "victory";
  } else {
    state.phase = "upgrade";
  }
}

export function chooseUpgrade(state, upgradeId) {
  if (state.phase !== "upgrade") return false;
  const upgrade = UPGRADES.find((u) => u.id === upgradeId);
  if (!upgrade) return false;
  state.upgradesTaken.push(upgradeId);
  state.heroes.forEach((hero) => {
    if (upgradeId === "vigor") { hero.maxHp += 6; hero.hp = Math.min(hero.maxHp, hero.hp + 12); }
    if (upgradeId === "edge") hero.damageBonus += 2;
    if (upgradeId === "stride") hero.move += 1;
    if (upgradeId === "focus") hero.accuracyBonus += 8;
  });
  log(state, `Oath upgrade chosen: ${upgrade.name}.`, "momentum");
  startMission(state, state.missionIndex + 1);
  return true;
}

export function summary(state) {
  const heroes = state.units.filter((u) => u.faction === "hero");
  const enemies = state.units.filter((u) => u.faction === "enemy");
  return {
    phase: state.phase,
    mission: state.mission ? state.mission.name : null,
    round: state.round,
    heroesAlive: heroes.filter((u) => u.alive).length,
    enemiesAlive: enemies.filter((u) => u.alive).length,
    crystalsAlive: enemies.filter((u) => u.kind === "crystal" && u.alive).length,
    stats: { ...state.stats },
    upgradesTaken: [...state.upgradesTaken],
  };
}
