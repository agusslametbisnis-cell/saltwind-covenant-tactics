// Headless checks: board math, abilities, initiative, momentum, previews,
// threat tiles, and full AI battles. Run: node tests/simulate.mjs
import assert from 'node:assert';
import { abilityPreview, forecastShot, hasLineOfSight, reachableTiles, threatTiles } from '../game/src/board.js';
import {
  activeUnit, beginActivation, checkEnd, createCampaign, endActivation,
  living, moveUnit, objectiveFraction, resolveAttack, startMission, useAbility,
} from '../game/src/game.js';
import { planActivation } from '../game/src/ai.js';

function fresh(mission = 0, seed = 42) {
  const campaign = createCampaign(seed);
  campaign.missionIndex = mission;
  // Mission 3 in a real campaign carries two squad upgrades.
  if (mission === 2) campaign.bonus = { hp: 5, dmg: 1, move: 0, acc: 6 };
  const state = startMission(campaign);
  state.phase = 'play';
  return state;
}

// Initiative: skirmisher (speed 10) first, brute (3) last in mission 1.
{
  const state = fresh();
  const names = state.order.map((id) => state.units.find((u) => u.id === id).title);
  assert.equal(names[0], 'Skirmisher');
  assert.equal(names[names.length - 1], 'Hull Brute');
  console.log('initiative order:', names.join(' > '));
}

// Movement respects terrain cost and blockers.
{
  const state = fresh();
  const pell = state.units.find((u) => u.name === 'Pell');
  const reach = reachableTiles(state, pell);
  assert.ok(reach.size > 10, 'skirmisher has a real move range');
  for (const node of reach.values()) {
    assert.notEqual(state.map[node.y][node.x], 'w', 'never enters water');
    assert.notEqual(state.map[node.y][node.x], 'r', 'never enters ruin');
  }
  console.log('reachable tiles for Pell:', reach.size);
}

// Line of sight: ruin blocks, open ground does not.
{
  const state = fresh();
  assert.equal(hasLineOfSight(state, { x: 5, y: 1 }, { x: 9, y: 1 }), false, 'ruin at 7,1 blocks');
  assert.equal(hasLineOfSight(state, { x: 2, y: 4 }, { x: 6, y: 4 }), true, 'open lane');
  console.log('line of sight ok');
}

// Forecast: forest cover lowers hit chance and is named; kills flagged.
{
  const state = fresh();
  const tomas = state.units.find((u) => u.name === 'Tomas');
  const raider = state.units.find((u) => u.cls === 'raider');
  tomas.x = 4; tomas.y = 4;
  raider.x = 7; raider.y = 4;
  const open = forecastShot(state, tomas, raider);
  raider.x = 2; raider.y = 5; // pine copse
  tomas.x = 2; tomas.y = 3;
  const covered = forecastShot(state, tomas, raider);
  assert.ok(covered.hit < open.hit, 'cover reduces hit chance');
  assert.ok(covered.notes.some((n) => n.includes('cover')), 'forecast names the cover');
  raider.hp = 3;
  const lethal = forecastShot(state, tomas, raider);
  assert.equal(lethal.kills, true, 'forecast flags a killing shot');
  assert.ok(lethal.expected > 0, 'forecast reports expected damage');
  console.log(`forecast open ${open.hit}%/${open.dmg} vs forest ${covered.hit}%/${covered.dmg} (${covered.notes.join('; ')})`);
}

// Abilities: chain lightning arcs, preview matches, mend, momentum on kill.
{
  const state = fresh(1);
  const ilya = state.units.find((u) => u.name === 'Ilya');
  const captain = state.units.find((u) => u.cls === 'captain');
  ilya.x = 6; ilya.y = 4; ilya.ap = 2;
  captain.x = 8; captain.y = 4;
  const preview = abilityPreview(state, ilya, 'chain', captain);
  assert.ok(preview.length >= 2, 'chain preview shows arc targets');
  assert.equal(preview[0].unit, captain);
  const before = living(state, 'enemy').reduce((s, u) => s + u.hp, 0);
  assert.ok(useAbility(state, ilya, 'chain', captain));
  const after = living(state, 'enemy').reduce((s, u) => s + u.hp, 0);
  assert.ok(before - after >= 5, 'chain dealt damage');
  console.log('chain lightning total dmg:', before - after, 'preview targets:', preview.length);

  const wren = state.units.find((u) => u.name === 'Sister Wren');
  const mara = state.units.find((u) => u.name === 'Mara');
  mara.hp = 10; wren.ap = 2; wren.x = mara.x + 1; wren.y = mara.y;
  assert.ok(useAbility(state, wren, 'mend', mara));
  assert.equal(mara.hp, 23);
  console.log('mend ok');
}

// Momentum: active unit's killing blow refunds 1 AP, once per activation.
{
  const state = fresh();
  const pell = state.units.find((u) => u.name === 'Pell');
  const raider = state.units.find((u) => u.cls === 'raider');
  state.turnIndex = state.order.indexOf(pell.id);
  beginActivation(state, pell);
  pell.x = 7; pell.y = 3;
  raider.x = 8; raider.y = 3; raider.hp = 1; raider.armour = 0;
  // Force a hit by retrying seeds until the 90% shot lands.
  let landed = false;
  for (let i = 0; i < 20 && !landed; i += 1) {
    raider.hp = 1;
    const apBefore = pell.ap;
    const result = resolveAttack(state, pell, raider);
    if (result.hit) {
      landed = true;
      assert.equal(raider.hp, 0, 'raider down');
      assert.equal(pell.ap, apBefore, 'attack cost refunded by momentum');
    } else {
      pell.ap = 2;
    }
  }
  assert.ok(landed, 'killing blow landed within retries');
  console.log('momentum +1 AP on kill ok');
}

// Threat tiles: an enemy threatens tiles in move+range, not the far corner.
{
  const state = fresh();
  const crossbow = state.units.find((u) => u.cls === 'crossbow');
  const threat = threatTiles(state, crossbow);
  assert.ok(threat.size > 20, 'crossbow threatens a real area');
  assert.ok(!threat.has('0,8'), 'far corner is safe');
  console.log('crossbow threat tiles:', threat.size);
  assert.ok(objectiveFraction(state) >= 0 && objectiveFraction(state) <= 1);
}

// Full battles: greedy player bot vs enemy AI, all 3 missions, several seeds.
// The bot reuses the same rules: heal when hurt, attack best forecast,
// otherwise advance into cover toward the nearest enemy.
function playerBot(state, unit) {
  let guard = 0;
  while (unit.ap > 0 && unit.hp > 0 && guard < 6) {
    guard += 1;
    if (unit.cls === 'medic' && (unit.cooldowns.mend ?? 0) === 0) {
      const hurt = living(state, 'player')
        .filter((u) => u.hp < u.maxHp - 6 && Math.abs(u.x - unit.x) + Math.abs(u.y - unit.y) <= 3)
        .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (hurt && useAbility(state, unit, 'mend', hurt)) continue;
    }
    if (unit.cls === 'stormcaller' && (unit.cooldowns.chain ?? 0) === 0) {
      const target = living(state, 'enemy')
        .find((e) => Math.abs(e.x - unit.x) + Math.abs(e.y - unit.y) <= 3);
      if (target && useAbility(state, unit, 'chain', target)) continue;
    }
    const targets = living(state, 'enemy')
      .filter((e) => {
        const d = Math.abs(e.x - unit.x) + Math.abs(e.y - unit.y);
        return d >= unit.range[0] && d <= unit.range[1] && hasLineOfSight(state, unit, e);
      })
      .sort((a, b) => {
        const value = (t) => forecastShot(state, unit, t).expected
          + (t.cls === 'captain' || t.cls === 'crystal' ? 900 : 0) + (t.hp <= 9 ? 300 : 0);
        return value(b) - value(a);
      });
    if (targets.length && unit.ap >= 1 && (unit.ap === 1 || targets[0].hp <= 12 || unit.range[1] > 1)) {
      resolveAttack(state, unit, targets[0]);
      continue;
    }
    // Advance: reachable tile minimising distance to nearest enemy.
    const reach = [...reachableTiles(state, unit).values()]
      .filter((n) => !(n.x === unit.x && n.y === unit.y));
    if (!reach.length) break;
    const foes = living(state, 'enemy');
    reach.sort((a, b) => {
      const da = Math.min(...foes.map((f) => Math.abs(f.x - a.x) + Math.abs(f.y - a.y)));
      const db = Math.min(...foes.map((f) => Math.abs(f.x - b.x) + Math.abs(f.y - b.y)));
      return da - db;
    });
    const dest = reach[0];
    const curDist = Math.min(...foes.map((f) => Math.abs(f.x - unit.x) + Math.abs(f.y - unit.y)));
    const destDist = Math.min(...foes.map((f) => Math.abs(f.x - dest.x) + Math.abs(f.y - dest.y)));
    if (destDist >= curDist && targets.length) {
      resolveAttack(state, unit, targets[0]);
      continue;
    }
    if (!moveUnit(state, unit, dest)) break;
  }
}

for (let mission = 0; mission < 3; mission += 1) {
  for (const seed of [1, 7, 42, 99]) {
    const state = fresh(mission, seed * 1000 + mission);
    let steps = 0;
    while (!checkEnd(state) && steps < 600) {
      steps += 1;
      const unit = activeUnit(state);
      if (!unit) { endActivation(state); continue; }
      const canAct = beginActivation(state, unit);
      if (canAct && unit.hp > 0) {
        if (unit.side === 'player') playerBot(state, unit);
        else planActivation(state, unit);
      }
      if (checkEnd(state)) break;
      endActivation(state);
    }
    assert.ok(state.phase === 'won' || state.phase === 'lost',
      `mission ${mission + 1} seed ${seed} ended (${state.phase})`);
    console.log(`mission ${mission + 1} seed ${seed}: ${state.phase} in round ${state.round}, `
      + `squad standing ${living(state, 'player').length}/5, kills ${state.kills}`);
  }
}
console.log('ALL CHECKS PASSED');
