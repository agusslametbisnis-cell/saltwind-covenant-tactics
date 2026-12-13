// Screenshot scenes (?shot=cover|brief|ability|victory). Each stages a real
// battle state through the same rules objects the game uses — units moved,
// damaged, marked and mid-activation — so the frame is the game itself.
import { createCampaign, startMission } from './game.js';

function place(state, name, x, y, hp) {
  const unit = state.units.find((u) => u.name === name && u.hp > 0)
    ?? state.units.filter((u) => u.name === name)[0];
  if (!unit) return null;
  unit.x = x; unit.y = y; unit.dx = x; unit.dy = y;
  if (hp != null) unit.hp = hp;
  return unit;
}

function setActive(state, name) {
  const unit = state.units.find((u) => u.name === name);
  const idx = state.order.indexOf(unit.id);
  if (idx >= 0) state.turnIndex = idx;
  unit.ap = 2;
  unit.done = false;
  return unit;
}

export function stageShot(name) {
  const campaign = createCampaign(7);
  if (name === 'ability') campaign.missionIndex = 1;
  const state = startMission(campaign);
  const ui = { ability: null, hover: null, inspect: null, help: false };

  if (name === 'brief') {
    state.phase = 'brief';
    return { state, ui };
  }
  state.phase = 'play';
  state.round = name === 'ability' ? 3 : 2;

  if (name === 'victory') {
    state.phase = 'won';
    state.kills = 5;
    state.round = 6;
    for (const e of state.units.filter((u) => u.side === 'enemy')) e.hp = 0;
    place(state, 'Mara', 6, 4, 24);
    place(state, 'Pell', 7, 3, 18);
    place(state, 'Sister Wren', 5, 5, 21);
    place(state, 'Tomas', 5, 3, 15);
    place(state, 'Ilya', 4, 4, 18);
    state.log.push('Victory! The covenant holds the road.');
    return { state, ui };
  }

  if (name === 'ability') {
    // Mission 2: Ilya lines up Chain Lightning on Vess and her crew; the
    // preview arcs and per-target damage show before she commits.
    place(state, 'Pell', 5, 4, 16);
    place(state, 'Sister Wren', 4, 6, 21);
    place(state, 'Tomas', 4, 2, 14);
    place(state, 'Ilya', 6, 4, 18);
    place(state, 'Mara', 6, 5, 26);
    place(state, 'Captain Vess', 8, 4, 24);
    const brute = state.units.find((u) => u.cls === 'brute');
    brute.x = 8; brute.y = 5; brute.dx = 8; brute.dy = 5; brute.hp = 29;
    const raiders = state.units.filter((u) => u.cls === 'raider');
    raiders[0].x = 8; raiders[0].y = 3; raiders[0].dx = 8; raiders[0].dy = 3;
    raiders[1].x = 9; raiders[1].y = 5; raiders[1].dx = 9; raiders[1].dy = 5; raiders[1].hp = 12;
    const captain = state.units.find((u) => u.cls === 'captain');
    captain.marked = 2;
    captain.shield = 4;
    setActive(state, 'Ilya');
    ui.ability = 'chain';
    ui.hover = { x: 8, y: 4 };
    state.log.push('Tomas marks Captain Vess.', 'Vess rallies her crew (+2 dmg, ward).',
      'Ilya raises her staff — lightning will arc through the cluster.');
    return { state, ui };
  }

  // Cover: mid-battle on the salt road, Tomas forecasting a killing shot at
  // the marked crossbow, Mara guarding the bridge on overwatch.
  place(state, 'Pell', 7, 4, 19);
  place(state, 'Sister Wren', 3, 5, 24);
  place(state, 'Tomas', 4, 4, 21);
  place(state, 'Ilya', 4, 3, 16);
  place(state, 'Mara', 7, 5, 31);
  const mara = state.units.find((u) => u.name === 'Mara');
  mara.shield = 6;
  mara.overwatch = true;
  const raiders = state.units.filter((u) => u.cls === 'raider');
  raiders[0].x = 7; raiders[0].y = 3; raiders[0].dx = 7; raiders[0].dy = 3; raiders[0].hp = 13;
  raiders[1].x = 8; raiders[1].y = 5; raiders[1].dx = 8; raiders[1].dy = 5; raiders[1].hp = 20;
  raiders[1].venom = 1;
  const crossbow = state.units.find((u) => u.cls === 'crossbow');
  crossbow.x = 8; crossbow.y = 4; crossbow.dx = 8; crossbow.dy = 4; crossbow.hp = 10;
  crossbow.marked = 2;
  const brute = state.units.find((u) => u.cls === 'brute');
  brute.x = 7; brute.y = 6; brute.dx = 7; brute.dy = 6; brute.hp = 30;
  const hexer = state.units.find((u) => u.cls === 'hexer');
  hexer.x = 9; hexer.y = 6; hexer.dx = 9; hexer.dy = 6;
  setActive(state, 'Tomas');
  ui.hover = { x: 8, y: 4 };
  state.log.push('Pell stabs venom into a raider.', 'Mara guards the bridge (overwatch).',
    'Tomas marks the Reef Crossbow.', 'Forecast ready: marked target, open ground — a hit kills.');
  return { state, ui };
}
