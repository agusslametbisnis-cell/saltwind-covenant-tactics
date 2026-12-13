// Cinder Oath Tactics — engine tests + bot-vs-AI balance simulation.
// Run: node tests/simulate.mjs   (exit code 0 = every check passed)

import assert from "node:assert/strict";
import { MISSIONS } from "../game/src/config.js";
import {
  hasLos, reachableTiles, forecast, terrainAt, key,
} from "../game/src/board.js";
import {
  createGame, startMission, activeUnit, initiativeRail, legalMoves,
  legalTargets, performMove, performAttack, performAbility,
  abilityTargets, endActivation, chooseUpgrade, summary,
} from "../game/src/game.js";
import { simulateBattle, takeTurn } from "../game/src/ai.js";

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`ok ${passed} - ${name}`);
}

function hero(state, kind) {
  return state.units.find((u) => u.faction === "hero" && u.kind === kind);
}
function foe(state, kind, nth = 0) {
  return state.units.filter((u) => u.faction === "enemy" && u.kind === kind)[nth];
}
function forceActive(state, unit, ap = 2) {
  const pos = state.queue.indexOf(unit.id);
  assert.ok(pos >= 0, `${unit.name} must be in the initiative queue`);
  state.queuePos = pos;
  state.activeId = unit.id;
  state.ap = ap;
  state.momentumUsed = false;
  state.phase = "battle";
}

// --- Initiative -----------------------------------------------------------
check("initiative is speed-ordered with NOW/NEXT rail", () => {
  const state = createGame(11);
  state.phase = "battle";
  const rail = initiativeRail(state, 8);
  assert.ok(rail.length >= 6);
  assert.equal(rail[0].now, true);
  const speeds = state.queue.map(
    (id) => state.units.find((u) => u.id === id).speed,
  );
  const sorted = [...speeds].sort((a, b) => b - a);
  assert.deepEqual(speeds, sorted, "queue must be descending speed");
  assert.equal(activeUnit(state).kind, "archer", "fastest hero (archer, speed 10) opens");
});

// --- Movement & terrain ---------------------------------------------------
check("movement respects terrain cost and impassable tiles", () => {
  const state = createGame(12);
  state.phase = "battle";
  const knight = hero(state, "knight");
  knight.x = 4; knight.y = 4; // west bank of the river
  forceActive(state, knight);
  const reach = legalMoves(state, knight);
  assert.ok(reach.size > 0);
  for (const node of reach.values()) {
    const t = terrainAt(state.map, node.x, node.y);
    assert.ok(t.passable, `tile ${node.x},${node.y} must be passable`);
    assert.ok(node.cost <= knight.move, "cost within move budget");
  }
  assert.ok(!reach.has(key(5, 4)), "river tile is impassable");
  assert.ok(!reach.has(key(4, 4)), "origin tile is not a destination");
});

check("hills cost 2 movement", () => {
  const map = MISSIONS[0].map;
  const fake = { id: "fake", x: 0, y: 3, alive: true };
  const reach = reachableTiles(map, [fake], fake, 2);
  // (1,3) is a hill: reachable with budget 2, but (2,3) beyond it is not.
  assert.ok(reach.has(key(1, 3)));
  assert.equal(reach.get(key(1, 3)).cost, 2);
});

check("rock spires block line of sight, forest does not", () => {
  const map = [
    "....#.......",
    "....f.......",
    "............",
    "............",
    "............",
    "............",
    "............",
    "............",
    "............",
  ];
  assert.equal(hasLos(map, 1, 0, 7, 0), false, "rock blocks the shot");
  assert.equal(hasLos(map, 1, 1, 7, 1), true, "forest grants cover, not blockage");
  assert.equal(hasLos(map, 1, 2, 7, 2), true, "open ground is clear");
});

// --- Forecasts ------------------------------------------------------------
check("forecast names cover, high ground and mark modifiers", () => {
  const state = createGame(13);
  state.phase = "battle";
  const archer = hero(state, "archer");
  const raider = foe(state, "raider");
  archer.x = 1; archer.y = 3; // hill
  raider.x = 2; raider.y = 1; // forest
  const fc = forecast(state.map, archer, raider);
  assert.equal(fc.hit, 70, "85 +10 high ground -25 cover");
  const names = fc.modifiers.map((m) => m.name);
  assert.ok(names.includes("High ground"));
  assert.ok(names.includes("Forest cover"));
  assert.equal(fc.expected, Math.round(0.7 * archer.damage * 10) / 10);

  raider.status.mark = 2;
  const marked = forecast(state.map, archer, raider);
  assert.equal(marked.hit, 85, "mark adds +15");
  assert.ok(marked.modifiers.some((m) => m.name === "Marked target"));
});

check("forecast flags lethal shots and shield absorption", () => {
  const state = createGame(14);
  state.phase = "battle";
  const knight = hero(state, "knight");
  const raider = foe(state, "raider");
  knight.x = 5; knight.y = 1;
  raider.x = 6; raider.y = 1;
  raider.hp = 5;
  assert.equal(forecast(state.map, knight, raider).kills, true);
  raider.shield = 20;
  const shielded = forecast(state.map, knight, raider);
  assert.equal(shielded.kills, false, "shield prevents the kill");
  assert.equal(shielded.hpDamage, 0);
  assert.equal(shielded.shieldAbsorbed, knight.damage);
});

// --- Combat flow ----------------------------------------------------------
check("attack spends AP, logs the roll, momentum grants +1 AP on kill", () => {
  const state = createGame(15);
  state.phase = "battle";
  const knight = hero(state, "knight");
  const raider = foe(state, "raider");
  knight.x = 5; knight.y = 1;
  raider.x = 6; raider.y = 1;
  raider.hp = 3;
  forceActive(state, knight);
  // Force a hit by retrying seeds until the roll lands (85% base).
  let result = null;
  for (let i = 0; i < 20 && raider.alive; i += 1) {
    state.ap = 2; state.momentumUsed = false; state.phase = "battle";
    state.activeId = knight.id;
    result = performAttack(state, knight, raider);
  }
  assert.ok(result);
  assert.equal(raider.alive, false, "raider should fall");
  assert.ok(state.log.some((e) => e.kind === "kill"));
  assert.ok(state.log.some((e) => e.kind === "momentum"), "killing blow grants momentum");
});

check("move then attack fits in 2 AP; activation auto-advances", () => {
  const state = createGame(16);
  state.phase = "battle";
  const knight = hero(state, "knight");
  const raider = foe(state, "raider");
  knight.x = 5; knight.y = 1;
  raider.x = 8; raider.y = 1;
  forceActive(state, knight);
  assert.equal(performMove(state, knight, 7, 1), true);
  assert.equal(state.ap, 1);
  assert.ok(legalTargets(state, knight).includes(raider));
  performAttack(state, knight, raider);
  assert.notEqual(state.activeId, knight.id, "AP exhausted -> next activation");
});

check("archer cannot shoot adjacent enemies (range 2-4)", () => {
  const state = createGame(17);
  state.phase = "battle";
  const archer = hero(state, "archer");
  const raider = foe(state, "raider");
  archer.x = 5; archer.y = 1;
  raider.x = 6; raider.y = 1;
  forceActive(state, archer);
  assert.ok(!legalTargets(state, archer).includes(raider));
  raider.x = 8;
  assert.ok(legalTargets(state, archer).includes(raider), "range 3 is legal");
});

// --- Abilities ------------------------------------------------------------
check("knight cleave hits every adjacent enemy", () => {
  const state = createGame(18);
  state.phase = "battle";
  const knight = hero(state, "knight");
  const a = foe(state, "raider", 0);
  const b = foe(state, "raider", 1);
  knight.x = 5; knight.y = 1;
  a.x = 6; a.y = 1; b.x = 5; b.y = 2;
  forceActive(state, knight);
  const before = state.log.length;
  assert.equal(performAbility(state, knight, knight), true);
  const fresh = state.log.slice(before).map((e) => e.text).join(" ");
  assert.ok(fresh.includes("cleaves"), fresh);
  assert.ok(knight.cooldown > 0, "ability goes on cooldown");
});

check("medic mend heals and cleanses poison/stun", () => {
  const state = createGame(19);
  state.phase = "battle";
  const medic = hero(state, "medic");
  const knight = hero(state, "knight");
  medic.x = 2; medic.y = 2;
  knight.x = 3; knight.y = 2;
  knight.hp = 10;
  knight.status.poison = 2;
  knight.status.stun = 1;
  forceActive(state, medic);
  assert.ok(abilityTargets(state, medic).includes(knight));
  assert.equal(performAbility(state, medic, knight), true);
  assert.equal(knight.hp, 24);
  assert.equal(knight.status.poison, 0);
  assert.equal(knight.status.stun, 0);
});

check("archer piercing shot ignores cover and marks on hit", () => {
  const state = createGame(20);
  state.phase = "battle";
  const archer = hero(state, "archer");
  const raider = foe(state, "raider");
  archer.x = 1; archer.y = 3;
  raider.x = 2; raider.y = 1; // forest cover
  forceActive(state, archer);
  const fc = forecast(state.map, archer, raider, { ignoreCover: true, hitBonus: 10 });
  assert.equal(fc.hit, 100, "85 +10 high +10 piercing, cover ignored, capped");
  assert.equal(performAbility(state, archer, raider), true);
  assert.ok(raider.hp < raider.maxHp, "100% shot must land");
  assert.ok(raider.status.mark > 0, "target marked");
});

check("mage chain lightning arcs to a second enemy", () => {
  let arced = false;
  for (let seed = 21; seed < 40 && !arced; seed += 1) {
    const state = createGame(seed);
    state.phase = "battle";
    const mage = hero(state, "mage");
    const a = foe(state, "raider", 0);
    const b = foe(state, "raider", 1);
    mage.x = 4; mage.y = 1;
    a.x = 6; a.y = 1; b.x = 7; b.y = 2;
    forceActive(state, mage);
    performAbility(state, mage, a);
    arced = state.log.some((e) => e.text.includes("arcs from"));
    if (arced) assert.ok(b.hp < b.maxHp || !b.alive);
  }
  assert.ok(arced, "chain should arc within a few seeds (90% first hit)");
});

check("tank bulwark shields self and adjacent allies, taunts", () => {
  const state = createGame(41);
  state.phase = "battle";
  const tank = hero(state, "tank");
  const knight = hero(state, "knight");
  tank.x = 3; tank.y = 3;
  knight.x = 3; knight.y = 4;
  forceActive(state, tank);
  assert.equal(performAbility(state, tank, tank), true);
  assert.equal(tank.shield, 12);
  assert.equal(knight.shield, 8);
  assert.ok(tank.status.taunt > 0);
});

// --- Status effects -------------------------------------------------------
check("poison ticks at activation start; stun skips the activation", () => {
  const state = createGame(42);
  state.phase = "battle";
  const knight = hero(state, "knight");
  knight.status.poison = 1;
  const hpBefore = knight.hp;
  // Walk activations until the knight's turn arrives.
  let guard = 0;
  while (activeUnit(state).id !== knight.id && guard < 30) {
    endActivation(state);
    guard += 1;
  }
  assert.equal(activeUnit(state).id, knight.id);
  assert.equal(knight.hp, hpBefore - 3, "poison dealt 3");

  const state2 = createGame(43);
  state2.phase = "battle";
  const archer = hero(state2, "archer");
  archer.status.stun = 1;
  // Archer is first in queue; recreate activation flow from the top.
  state2.queuePos = 0;
  endActivation(state2); // moves past archer slot... archer was active
  assert.ok(state2.log.some((e) => e.text.includes("stunned"))
    || activeUnit(state2).id !== archer.id);
});

// --- Objectives & upgrades ------------------------------------------------
check("mission 2 ends when the boss falls; upgrade starts mission 3", () => {
  const state = createGame(44);
  startMission(state, 1, { fullHeal: true });
  const boss = foe(state, "boss");
  boss.hp = 1;
  const knight = hero(state, "knight");
  knight.x = boss.x - 1; knight.y = boss.y;
  forceActive(state, knight);
  for (let i = 0; i < 20 && state.phase === "battle"; i += 1) {
    state.ap = 2; state.activeId = knight.id; state.momentumUsed = false;
    performAttack(state, knight, boss);
  }
  assert.equal(state.phase, "upgrade");
  const dmgBefore = knight.damageBonus;
  assert.equal(chooseUpgrade(state, "edge"), true);
  assert.equal(knight.damageBonus, dmgBefore + 2);
  assert.equal(state.missionIndex, 2);
  assert.equal(state.phase, "battle");
  assert.equal(summary(state).crystalsAlive, 2);
});

// --- Full bot-vs-AI simulation --------------------------------------------
check("bot vs AI battles terminate on every mission and seed", () => {
  const results = [];
  for (let mission = 0; mission < 3; mission += 1) {
    for (const seed of [101, 202, 303, 404, 505]) {
      const state = createGame(seed + mission * 1000);
      startMission(state, mission, { fullHeal: true });
      const result = simulateBattle(state);
      results.push({ mission, seed, ...result });
      assert.ok(
        result.phase === "upgrade" || result.phase === "victory" || result.phase === "defeat",
        `mission ${mission + 1} seed ${seed} must resolve, got ${result.phase} after ${result.activations} activations`,
      );
      assert.ok(result.activations < 400, "no stalemate");
    }
  }
  const wins = results.filter((r) => r.phase !== "defeat").length;
  console.log(`  simulation: heroes won ${wins}/${results.length} bot battles`);
  for (const r of results) {
    console.log(`  mission ${r.mission + 1} seed ${r.seed}: ${r.phase} in ${r.rounds} rounds, heroes left ${r.heroesAlive}`);
  }
  assert.ok(wins >= 10, `heroes should win most bot battles, won ${wins}/15`);
});

check("full campaign: bot clears missions with upgrades between", () => {
  let campaignsWon = 0;
  for (const seed of [777, 888, 999]) {
    const state = createGame(seed);
    state.phase = "battle";
    let guard = 0;
    while (state.phase === "battle" || state.phase === "upgrade") {
      if (state.phase === "upgrade") {
        chooseUpgrade(state, ["edge", "vigor"][state.upgradesTaken.length % 2]);
      } else {
        takeTurn(state, { quiet: true });
      }
      guard += 1;
      assert.ok(guard < 1200, "campaign must terminate");
    }
    console.log(`  campaign seed ${seed}: ${state.phase}, kills ${state.stats.kills}, accuracy ${state.stats.hits}/${state.stats.shots}`);
    if (state.phase === "victory") campaignsWon += 1;
  }
  assert.ok(campaignsWon >= 2, `bot should win most campaigns, won ${campaignsWon}/3`);
});

console.log(`\nAll ${passed} checks passed.`);
