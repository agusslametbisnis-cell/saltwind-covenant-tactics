// Deterministic screenshot staging (?shot=cover|brief|ability|victory).
// Each mode arranges a real battle state through the same engine the
// player uses, so screenshots show genuine UI, forecasts and terrain.

import { startMission, log } from "./game.js";

function setActive(state, unit, ap = 2) {
  const pos = state.queue.indexOf(unit.id);
  if (pos >= 0) state.queuePos = pos;
  state.activeId = unit.id;
  state.ap = ap;
  state.momentumUsed = false;
}

function hero(state, kind) {
  return state.units.find((u) => u.faction === "hero" && u.kind === kind);
}

function enemy(state, kind, nth = 0) {
  return state.units.filter((u) => u.faction === "enemy" && u.kind === kind)[nth];
}

export function applyShot(state, mode) {
  if (mode === "brief") {
    state.phase = "brief";
    return { overlay: "brief" };
  }

  if (mode === "cover") {
    // Archer on the hill shooting a raider standing in forest cover:
    // the forecast names High ground +10 and Forest cover -25.
    state.log.length = 0;
    startMission(state, 0, { fullHeal: true });
    const archer = hero(state, "archer");
    const raider = enemy(state, "raider", 0);
    archer.x = 1; archer.y = 3; // hill tile
    raider.x = 2; raider.y = 1; // forest tile, distance 3 from the archer
    const medic = hero(state, "medic");
    medic.x = 0; medic.y = 4;
    const knight = hero(state, "knight");
    knight.x = 3; knight.y = 5;
    setActive(state, archer);
    state.banner = {
      title: "FOREST COVER −25%",
      text: "Tamsin shoots from high ground (+10%), but the raider's forest cover cuts the shot to 70%.",
    };
    log(state, "Forecast preview: cover and high ground are named before you commit.", "momentum");
    return { overlay: null, cursor: { x: raider.x, y: raider.y }, forecastTargetId: raider.id, mode: "attack" };
  }

  if (mode === "ability") {
    // Mage mid chain-lightning: two raiders clustered, arc drawn,
    // ability forecast open with the Arc charge modifier named.
    state.log.length = 0;
    startMission(state, 1, { fullHeal: true });
    const mage = hero(state, "mage");
    const raiderA = enemy(state, "raider", 0);
    const raiderB = enemy(state, "raider", 1);
    const boss = enemy(state, "boss");
    mage.x = 4; mage.y = 4;
    raiderA.x = 6; raiderA.y = 4;
    raiderB.x = 7; raiderB.y = 5;
    boss.x = 9; boss.y = 4;
    raiderA.hp = 13;
    raiderB.status.mark = 2;
    const knight = hero(state, "knight");
    knight.x = 4; knight.y = 6;
    const tank = hero(state, "tank");
    tank.x = 5; tank.y = 6;
    tank.shield = 12;
    tank.status.taunt = 2;
    // Mid-round-2 staging: faster units have already acted and traded blows.
    state.round = 2;
    hero(state, "archer").hp = 22;
    hero(state, "medic").hp = 24;
    knight.hp = 30;
    setActive(state, mage);
    state.fx = [
      { type: "chain", from: [mage.x, mage.y], to: [raiderA.x, raiderA.y], hit: true },
      { type: "chain", from: [raiderA.x, raiderA.y], to: [raiderB.x, raiderB.y], hit: true },
    ];
    state.banner = {
      title: "CHAIN LIGHTNING",
      text: "Ivo's bolt arcs from the first raider to the nearest enemy within 2 tiles for 60% damage.",
    };
    log(state, "Ivo channels Chain Lightning — the arc is forecast before it fires.", "momentum");
    return { overlay: null, cursor: { x: raiderA.x, y: raiderA.y }, forecastTargetId: raiderA.id, mode: "ability" };
  }

  if (mode === "victory") {
    state.log.length = 0;
    startMission(state, 2, { fullHeal: true });
    state.units.forEach((u) => {
      if (u.faction === "enemy") { u.alive = false; u.hp = 0; }
    });
    state.stats = { shots: 41, hits: 33, kills: 19, heals: 28, rounds: 14, missionsWon: 3 };
    state.upgradesTaken = ["edge", "vigor"];
    state.phase = "victory";
    log(state, "Both crystals shattered, the warband routed. The ford is free.", "momentum");
    return { overlay: "victory" };
  }

  return { overlay: null };
}
