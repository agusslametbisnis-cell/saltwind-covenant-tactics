// Core rules: initiative turn order, 2 AP per activation, attacks, abilities,
// status effects (venom, mark, stun, ward shield, overwatch), momentum on a
// killing blow (+1 AP once per activation) and win checks.
// No DOM here — main.js drives it, ai.js plans enemy activations through it.
import { ABILITIES, CLASSES, MISSIONS, SQUAD } from './config.js';
import { dist, forecastShot, hasLineOfSight, inRange, reachableTiles, terrainAt, unitAt } from './board.js';

let nextId = 1;

export function makeUnit(cls, name, side, x, y, bonus = {}) {
  const c = CLASSES[cls];
  return {
    id: nextId++, cls, name, side, x, y,
    title: c.title, hp: c.hp + (bonus.hp ?? 0), maxHp: c.hp + (bonus.hp ?? 0),
    move: c.move + (bonus.move ?? 0), range: c.range, dmg: c.dmg, acc: c.acc,
    armour: c.armour, speed: c.speed, abilities: [...c.abilities],
    ap: 0, shield: 0, marked: 0, venom: 0, stunned: false, overwatch: false,
    dmgBonus: 0, cooldowns: {}, done: false, dx: x, dy: y, flash: 0,
    momentumUsed: false,
  };
}

export function createCampaign(seed = 1) {
  return {
    seed, rngState: seed >>> 0 || 1, missionIndex: 0,
    bonus: { hp: 0, dmg: 0, move: 0, acc: 0 },
    squadHp: null, // carried between missions (healed 50% of missing on victory)
  };
}

// Small deterministic RNG so a seed always plays the same battle.
export function roll(state) {
  state.rngState = (state.rngState * 1664525 + 1013904223) >>> 0;
  return state.rngState / 4294967296;
}

export function startMission(campaign) {
  const mission = MISSIONS[campaign.missionIndex];
  const units = [];
  SQUAD.forEach((member, i) => {
    const [x, y] = mission.deploy[i];
    const u = makeUnit(member.cls, member.name, 'player', x, y, campaign.bonus);
    if (campaign.squadHp && campaign.squadHp[member.cls] != null) {
      u.hp = Math.max(1, Math.min(u.maxHp, campaign.squadHp[member.cls]));
    }
    units.push(u);
  });
  for (const e of mission.enemies) units.push(makeUnit(e.cls, e.name, 'enemy', e.x, e.y));
  const state = {
    campaign, mission, rngState: (campaign.seed + campaign.missionIndex * 7919) >>> 0 || 1, map: mission.map, units,
    round: 1, order: [], turnIndex: 0, phase: 'brief', // brief|play|won|lost
    log: [`${mission.name}. ${mission.objective}`],
    floats: [], particles: [], shake: 0, kills: 0,
    bonus: campaign.bonus,
  };
  beginRound(state);
  return state;
}

export function living(state, side) {
  return state.units.filter((u) => u.hp > 0 && (side == null || u.side === side));
}

export function activeUnit(state) {
  const id = state.order[state.turnIndex];
  return state.units.find((u) => u.id === id && u.hp > 0) ?? null;
}

// Initiative: fastest first; ties go to the player squad, then roster order.
export function beginRound(state) {
  state.order = living(state)
    .filter((u) => u.cls !== 'crystal')
    .sort((a, b) => b.speed - a.speed || (a.side === b.side ? a.id - b.id : a.side === 'player' ? -1 : 1))
    .map((u) => u.id);
  state.turnIndex = 0;
  for (const u of state.units) { u.done = false; u.overwatch = false; }
}

function log(state, text) {
  state.log.push(text);
  if (state.log.length > 40) state.log.shift();
}

export function addFloat(state, x, y, text, colour) {
  state.floats.push({ x, y, text, colour, t: 0 });
}

export function burst(state, x, y, colour, n = 14) {
  for (let i = 0; i < n; i += 1) {
    const a = roll(state) * Math.PI * 2;
    const sp = 0.6 + roll(state) * 2.2;
    state.particles.push({
      x: x + 0.5, y: y + 0.5, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.8,
      t: 0, life: 0.45 + roll(state) * 0.4, colour,
    });
  }
}

// Momentum: a killing blow by the active unit refunds 1 AP, once per
// activation — finishing a wounded foe can turn into a reposition or a
// second shot, so target order inside an activation matters.
function grantMomentum(state, killer, victim) {
  // Momentum is a covenant trait: only the player's squad rides a kill.
  if (!killer || killer.side !== 'player' || killer.hp <= 0 || killer.momentumUsed) return;
  if (activeUnit(state) !== killer || victim.cls === 'crystal') return;
  killer.momentumUsed = true;
  killer.ap += 1;
  addFloat(state, killer.x, killer.y, 'MOMENTUM +1 AP', '#ffe082');
  log(state, `${killer.name} rides the momentum (+1 AP).`);
}

// Damage through ward shield first. Returns actual HP lost.
// `killer` (optional) is credited for momentum when the target falls.
export function dealDamage(state, target, amount, sourceName, killer = null) {
  let left = amount;
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, left);
    target.shield -= absorbed;
    left -= absorbed;
    if (absorbed > 0) addFloat(state, target.x, target.y, `ward −${absorbed}`, '#9fd8e8');
  }
  const wasAlive = target.hp > 0;
  target.hp = Math.max(0, target.hp - left);
  target.flash = 0.25;
  if (left > 0) addFloat(state, target.x, target.y, `−${left}`, '#ffd166');
  burst(state, target.x, target.y, target.side === 'player' ? '#7fd4c1' : '#ff9a7a', left > 0 ? 12 : 4);
  if (wasAlive && target.hp === 0) {
    log(state, `${target.name} (${target.title}) is down${sourceName ? ` — ${sourceName}` : ''}.`);
    burst(state, target.x, target.y, '#ffffff', 26);
    if (target.side === 'enemy' && target.cls !== 'crystal') state.kills += 1;
    if (killer && killer.side !== target.side) grantMomentum(state, killer, target);
  }
  return left;
}

export function healUnit(state, target, amount) {
  const healed = Math.min(target.maxHp - target.hp, amount);
  target.hp += healed;
  addFloat(state, target.x, target.y, `+${healed} HP`, '#8be28b');
  burst(state, target.x, target.y, '#8be28b', 10);
  return healed;
}

// Start-of-activation upkeep: venom ticks, cooldowns fall, AP refreshes.
// Returns false when the unit cannot act (stunned / dead from venom).
export function beginActivation(state, unit) {
  unit.ap = 2;
  unit.momentumUsed = false;
  for (const k of Object.keys(unit.cooldowns)) {
    if (unit.cooldowns[k] > 0) unit.cooldowns[k] -= 1;
  }
  if (unit.marked > 0) unit.marked -= 1;
  if (unit.venom > 0) {
    unit.venom -= 1;
    log(state, `Venom bites ${unit.name} for 3.`);
    dealDamage(state, unit, 3, 'venom');
    if (unit.hp === 0) return false;
  }
  if (unit.stunned) {
    unit.stunned = false;
    log(state, `${unit.name} is stunned and loses the activation.`);
    addFloat(state, unit.x, unit.y, 'STUNNED', '#c9a7ff');
    return false;
  }
  return true;
}

// Move along a reachable path; opposing overwatchers get one reaction shot.
export function moveUnit(state, unit, dest) {
  const reach = reachableTiles(state, unit);
  const node = reach.get(`${dest.x},${dest.y}`);
  if (!node || (dest.x === unit.x && dest.y === unit.y)) return false;
  unit.x = dest.x;
  unit.y = dest.y;
  unit.ap -= 1;
  log(state, `${unit.name} moves to ${terrainAt(state, dest.x, dest.y).name.toLowerCase()}.`);
  for (const watcher of living(state)) {
    if (watcher.side === unit.side || !watcher.overwatch || unit.hp === 0) continue;
    if (inRange(watcher, unit) && hasLineOfSight(state, watcher, unit)) {
      watcher.overwatch = false;
      log(state, `${watcher.name}'s overwatch fires!`);
      resolveAttack(state, watcher, unit, { reaction: true });
    }
  }
  return true;
}

export function canAttack(state, attacker, target) {
  return attacker.hp > 0 && target.hp > 0 && attacker.side !== target.side
    && inRange(attacker, target) && hasLineOfSight(state, attacker, target);
}

// One basic attack. opts: {reaction, free} — reaction/free attacks cost no AP.
export function resolveAttack(state, attacker, target, opts = {}) {
  if (!opts.reaction && !opts.free) attacker.ap -= 1;
  const f = forecastShot(state, attacker, target);
  const rollHit = roll(state) * 100;
  if (rollHit >= f.hit) {
    const why = f.notes.length ? ` (${f.notes.join('; ')})` : '';
    log(state, `${attacker.name} misses ${target.name} — ${f.hit}% shot${why}.`);
    addFloat(state, target.x, target.y, 'MISS', '#cfd8dc');
    return { hit: false, dmg: 0 };
  }
  const crit = roll(state) * 100 < f.crit;
  const dmg = crit ? f.critDmg : f.dmg;
  log(state, `${attacker.name} hits ${target.name} for ${dmg}${crit ? ' — CRITICAL!' : ''}.`);
  if (crit) state.shake = Math.max(state.shake, 0.18);
  dealDamage(state, target, dmg, attacker.name, attacker);
  return { hit: true, dmg, crit };
}

function shove(state, unit, fromX, fromY, tiles, shover = null) {
  let { x, y } = unit;
  const dx = Math.sign(unit.x - fromX);
  const dy = Math.sign(unit.y - fromY);
  if (dx === 0 && dy === 0) return;
  // Shove along the dominant axis.
  const stepX = Math.abs(unit.x - fromX) >= Math.abs(unit.y - fromY) ? dx : 0;
  const stepY = stepX === 0 ? dy : 0;
  for (let i = 0; i < tiles; i += 1) {
    const nx = x + stepX;
    const ny = y + stepY;
    const blocked = nx < 0 || ny < 0 || nx >= 12 || ny >= 9
      || !terrainAt(state, nx, ny).passable || unitAt(state, nx, ny);
    if (blocked) {
      log(state, `${unit.name} slams into an obstacle (+3 dmg).`);
      dealDamage(state, unit, 3, 'the shove', shover);
      break;
    }
    x = nx; y = ny;
  }
  unit.x = x; unit.y = y;
}

// Use an ability. Target may be a unit or null for self abilities.
export function useAbility(state, unit, abilityId, target = null) {
  const ability = ABILITIES[abilityId];
  if (!ability || unit.ap < 1 || (unit.cooldowns[abilityId] ?? 0) > 0) return false;
  if (ability.target !== 'self') {
    if (!target || target.hp === 0) return false;
    if (!inRange(unit, target, ability.range)) return false;
    if (ability.target === 'enemy' && target.side === unit.side) return false;
    if (ability.target === 'ally' && target.side !== unit.side) return false;
    if (!hasLineOfSight(state, unit, target) && dist(unit, target) > 1) return false;
  }
  unit.ap -= 1;
  unit.cooldowns[abilityId] = ability.cooldown + 1; // ticks down at own activation start
  log(state, `${unit.name} uses ${ability.name}.`);
  switch (abilityId) {
    case 'shieldBash': {
      dealDamage(state, target, Math.max(1, 5 - target.armour), unit.name, unit);
      if (target.hp > 0) {
        shove(state, target, unit.x, unit.y, 1, unit);
        if (target.hp > 0 && roll(state) < 0.55) {
          target.stunned = true;
          addFloat(state, target.x, target.y, 'STUNNED', '#c9a7ff');
        }
      }
      break;
    }
    case 'guard':
      unit.shield += 6;
      unit.overwatch = true;
      addFloat(state, unit.x, unit.y, 'GUARDING', '#9fd8e8');
      break;
    case 'volley': {
      const victims = living(state, target.side).filter((u) => dist(u, target) <= 1);
      for (const v of victims) dealDamage(state, v, Math.max(1, 6 - v.armour), unit.name, unit);
      state.shake = Math.max(state.shake, 0.12);
      break;
    }
    case 'mark':
    case 'hex':
      target.marked = 2;
      addFloat(state, target.x, target.y, 'MARKED', '#ffb347');
      break;
    case 'chain': {
      dealDamage(state, target, Math.max(1, 7 - target.armour), unit.name, unit);
      const struck = new Set([target.id]);
      let from = target;
      for (const dmg of [5, 3]) {
        const next = living(state, target.side)
          .filter((u) => !struck.has(u.id) && dist(u, from) <= 2)
          .sort((a, b) => dist(a, from) - dist(b, from))[0];
        if (!next) break;
        struck.add(next.id);
        log(state, `Lightning arcs to ${next.name}.`);
        dealDamage(state, next, Math.max(1, dmg - next.armour), unit.name, unit);
        from = next;
      }
      state.shake = Math.max(state.shake, 0.15);
      break;
    }
    case 'gale':
      dealDamage(state, target, Math.max(1, 3 - target.armour), unit.name, unit);
      if (target.hp > 0) shove(state, target, unit.x, unit.y, 2, unit);
      break;
    case 'mend':
      healUnit(state, target, 13);
      break;
    case 'ward':
      target.venom = 0;
      target.stunned = false;
      target.shield += 8;
      addFloat(state, target.x, target.y, 'WARD +8', '#9fd8e8');
      break;
    case 'dash':
      unit.ap += 1; // net: the dash itself was free, this buys the extra move
      addFloat(state, unit.x, unit.y, 'DASH', '#ffe082');
      break;
    case 'venom':
      dealDamage(state, target, Math.max(1, 4 - target.armour), unit.name, unit);
      if (target.hp > 0) {
        target.venom = 2;
        addFloat(state, target.x, target.y, 'VENOM', '#b2ff59');
      }
      break;
    case 'rally':
      for (const ally of living(state, unit.side)) {
        ally.dmgBonus += 2;
        ally.shield += 4;
      }
      addFloat(state, unit.x, unit.y, 'RALLY!', '#ffb347');
      break;
    default:
      return false;
  }
  return true;
}

// Advance to the next living unit in initiative order; new round when exhausted.
export function endActivation(state) {
  const current = activeUnit(state);
  if (current) { current.done = true; current.ap = 0; }
  do {
    state.turnIndex += 1;
    if (state.turnIndex >= state.order.length) {
      state.round += 1;
      beginRound(state);
      log(state, `— Round ${state.round} —`);
      break;
    }
  } while (!activeUnit(state));
  return activeUnit(state);
}

export function checkEnd(state) {
  if (state.phase === 'won' || state.phase === 'lost') return state.phase;
  const players = living(state, 'player');
  const enemies = living(state, 'enemy').filter((u) => u.cls !== 'crystal');
  const crystals = living(state, 'enemy').filter((u) => u.cls === 'crystal');
  if (players.length === 0) {
    state.phase = 'lost';
    log(state, 'The covenant has fallen. The salt road belongs to the raiders.');
    return 'lost';
  }
  const win = state.mission.win;
  const won = (win === 'rout' && enemies.length === 0)
    || (win === 'captain' && !enemies.some((u) => u.cls === 'captain'))
    || (win === 'crystals' && crystals.length === 0 && enemies.length === 0);
  if (won) {
    state.phase = 'won';
    log(state, 'Victory! The covenant holds the road.');
    // Carry squad HP forward, healing half of what is missing.
    state.campaign.squadHp = {};
    for (const u of state.units.filter((s) => s.side === 'player')) {
      const healed = u.hp === 0 ? Math.ceil(u.maxHp * 0.4)
        : u.hp + Math.ceil((u.maxHp - u.hp) / 2);
      state.campaign.squadHp[u.cls] = healed;
    }
    return 'won';
  }
  return null;
}

export function objectiveProgress(state) {
  const enemies = living(state, 'enemy').filter((u) => u.cls !== 'crystal');
  const crystals = living(state, 'enemy').filter((u) => u.cls === 'crystal');
  if (state.mission.win === 'captain') {
    const cap = state.units.find((u) => u.cls === 'captain');
    return `Captain Vess: ${Math.max(0, cap.hp)}/${cap.maxHp} HP · crew left ${enemies.length - (cap.hp > 0 ? 1 : 0)}`;
  }
  if (state.mission.win === 'crystals') {
    return `Ward crystals standing: ${crystals.length}/2 · raiders left ${enemies.length}`;
  }
  return `Raiders left: ${enemies.length} · squad standing ${living(state, 'player').length}/5`;
}

// 0..1 progress toward the mission objective, for the header progress bar.
export function objectiveFraction(state) {
  const totalEnemies = state.units.filter((u) => u.side === 'enemy' && u.cls !== 'crystal').length;
  const enemies = living(state, 'enemy').filter((u) => u.cls !== 'crystal');
  if (state.mission.win === 'captain') {
    const cap = state.units.find((u) => u.cls === 'captain');
    return Math.min(1, Math.max(0, 1 - Math.max(0, cap.hp) / cap.maxHp));
  }
  if (state.mission.win === 'crystals') {
    const crystals = living(state, 'enemy').filter((u) => u.cls === 'crystal');
    const crystalPart = (2 - crystals.length) / 2;
    const routPart = totalEnemies ? (totalEnemies - enemies.length) / totalEnemies : 1;
    return Math.min(1, crystalPart * 0.6 + routPart * 0.4);
  }
  return totalEnemies ? (totalEnemies - enemies.length) / totalEnemies : 1;
}
