// Boot, input (mouse + keyboard), enemy activation pacing and the frame loop.
// ?seed=N fixes the battle RNG. ?shot=cover|brief|ability|victory stages a
// screenshot scene and sets window.__shotReady once painted.
import { ABILITIES, UPGRADES } from './config.js';
import { abilityPreview, forecastShot, hasLineOfSight, inRange, reachableTiles, threatTiles, unitAt } from './board.js';
import {
  activeUnit, beginActivation, canAttack, checkEnd, createCampaign, endActivation,
  living, moveUnit, resolveAttack, startMission, useAbility,
} from './game.js';
import { planActivation } from './ai.js';
import { draw, layoutButtons, pxToTile, VIEW_H, VIEW_W } from './render.js';
import { stageShot } from './shots.js';
import { isMuted, sfx, toggleMute } from './audio.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  canvas.style.width = `${Math.floor(VIEW_W * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW_H * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const params = new URLSearchParams(window.location.search);
const seed = Number.parseInt(params.get('seed') ?? '', 10);
let campaign = createCampaign(Number.isInteger(seed) ? seed : Math.floor(Math.random() * 1e9));
let state = startMission(campaign);

const ui = {
  hover: null, cursor: { x: 2, y: 4 }, ability: null, inspect: null, help: false,
  reachable: null, targets: [], path: null, forecast: null, forecastTarget: null,
  abilityPreview: [], threat: null, showThreat: true,
  buttons: [], upgradeChoices: [], muted: false,
};
let enemyTimer = 0;
let activationStarted = false;

function announce(msg) { status.textContent = msg; }

function refreshUi() {
  const active = activeUnit(state);
  ui.reachable = null;
  ui.targets = [];
  ui.path = null;
  ui.forecast = null;
  ui.forecastTarget = null;
  ui.abilityPreview = [];
  if (state.phase === 'won' && campaign.missionIndex < 2 && ui.upgradeChoices.length === 0) {
    const pool = [...UPGRADES];
    ui.upgradeChoices = [];
    for (let i = 0; i < 3; i += 1) {
      ui.upgradeChoices.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    }
  }
  if (state.phase === 'play' && active && active.side === 'player' && active.ap > 0) {
    if (ui.ability) {
      const ability = ABILITIES[ui.ability];
      if (ability.target === 'enemy') {
        ui.targets = living(state, 'enemy').filter((t) => inRange(active, t, ability.range)
          && (hasLineOfSight(state, active, t) || Math.abs(active.x - t.x) + Math.abs(active.y - t.y) <= 1));
      } else if (ability.target === 'ally') {
        ui.targets = living(state, 'player').filter((t) => inRange(active, t, ability.range));
      }
      const focusTile = ui.hover ?? ui.cursor;
      const target = focusTile ? unitAt(state, focusTile.x, focusTile.y) : null;
      if (target && ui.targets.includes(target)) {
        ui.abilityPreview = abilityPreview(state, active, ui.ability, target);
        ui.inspect = target;
      }
    } else {
      ui.reachable = reachableTiles(state, active);
      ui.targets = living(state, 'enemy').filter((t) => canAttack(state, active, t));
      const focusTile = ui.hover ?? ui.cursor;
      if (focusTile) {
        const node = ui.reachable.get(`${focusTile.x},${focusTile.y}`);
        if (node && node.path.length > 1) ui.path = node.path;
        const target = unitAt(state, focusTile.x, focusTile.y);
        if (target && canAttack(state, active, target)) {
          ui.forecast = forecastShot(state, active, target);
          ui.forecastTarget = target;
          ui.inspect = target;
        }
      }
    }
  }
  // Threat wash for the inspected enemy (toggle with T); computed last so
  // it follows inspect changes made by forecast/ability hover above.
  ui.threat = (ui.showThreat && state.phase === 'play' && ui.inspect?.side === 'enemy'
    && ui.inspect.hp > 0) ? threatTiles(state, ui.inspect) : null;
  ui.buttons = layoutButtons(state, ui);
  ui.muted = isMuted();
}

function afterAction(sound) {
  if (sound) sound();
  const end = checkEnd(state);
  if (end === 'won') { sfx.win(); announce('Victory. Choose an upgrade.'); }
  if (end === 'lost') { sfx.lose(); announce('Defeat.'); }
  const active = activeUnit(state);
  if (state.phase === 'play' && active && active.ap <= 0) advanceTurn();
  refreshUi();
}

function advanceTurn() {
  ui.ability = null;
  ui.inspect = null;
  endActivation(state);
  activationStarted = false;
  enemyTimer = 0;
  if (checkEnd(state)) { refreshUi(); return; }
  beginCurrent();
}

function beginCurrent() {
  const active = activeUnit(state);
  if (!active || state.phase !== 'play') { refreshUi(); return; }
  if (!activationStarted) {
    activationStarted = true;
    const canAct = beginActivation(state, active);
    announce(`${active.name}, ${active.title}, ${active.side === 'player' ? 'your move' : 'enemy move'}.`);
    if (!canAct || active.hp === 0) {
      if (checkEnd(state)) { refreshUi(); return; }
      advanceTurn();
      return;
    }
  }
  refreshUi();
}

function playerClickTile(tile) {
  const active = activeUnit(state);
  if (state.phase !== 'play' || !active || active.side !== 'player') return;
  const target = unitAt(state, tile.x, tile.y);
  if (ui.ability) {
    const ability = ABILITIES[ui.ability];
    if (ability.target === 'self') return;
    if (target && ui.targets.includes(target)) {
      const id = ui.ability;
      ui.ability = null;
      if (useAbility(state, active, id, target)) {
        afterAction(id === 'mend' || id === 'ward' ? sfx.heal : sfx.ability);
      }
    } else {
      ui.ability = null;
      refreshUi();
    }
    return;
  }
  if (target && target.side === 'enemy' && canAttack(state, active, target)) {
    const result = resolveAttack(state, active, target);
    afterAction(result.hit ? sfx.hit : sfx.miss);
    return;
  }
  if (target) { ui.inspect = target; sfx.select(); refreshUi(); return; }
  if (ui.reachable?.has(`${tile.x},${tile.y}`) && active.ap >= 1) {
    if (moveUnit(state, active, tile)) afterAction(sfx.move);
  }
}

function chooseAbility(id) {
  const active = activeUnit(state);
  if (state.phase !== 'play' || !active || active.side !== 'player') return;
  const ability = ABILITIES[id];
  if (!ability || active.ap < 1 || (active.cooldowns[id] ?? 0) > 0) return;
  if (ability.target === 'self') {
    ui.ability = null;
    if (useAbility(state, active, id)) afterAction(sfx.ability);
    return;
  }
  ui.ability = ui.ability === id ? null : id;
  sfx.select();
  refreshUi();
}

function pressButton(button) {
  if (!button || button.disabled) return;
  if (button.id === 'begin') {
    state.phase = 'play';
    activationStarted = false;
    beginCurrent();
    sfx.select();
  } else if (button.id === 'wait') {
    advanceTurn();
  } else if (button.id === 'overwatch') {
    const active = activeUnit(state);
    if (active && active.ap >= 1) {
      active.ap -= 1;
      active.overwatch = true;
      state.log.push(`${active.name} sets overwatch.`);
      afterAction(sfx.select);
    }
  } else if (button.id.startsWith('ability:')) {
    chooseAbility(button.id.slice('ability:'.length));
  } else if (button.id.startsWith('upgrade:')) {
    const id = button.id.slice('upgrade:'.length);
    if (id === 'vitality') campaign.bonus.hp += 5;
    if (id === 'edge') campaign.bonus.dmg += 1;
    if (id === 'boots') campaign.bonus.move += 1;
    if (id === 'focus') campaign.bonus.acc += 6;
    campaign.missionIndex += 1;
    ui.upgradeChoices = [];
    state = startMission(campaign);
    activationStarted = false;
    announce(state.mission.name);
    refreshUi();
    sfx.win();
  } else if (button.id === 'retry') {
    if (state.phase === 'won') campaign = createCampaign(campaign.seed);
    state = startMission(campaign);
    ui.upgradeChoices = [];
    activationStarted = false;
    refreshUi();
  }
}

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (VIEW_W / rect.width),
    y: (event.clientY - rect.top) * (VIEW_H / rect.height),
  };
}

canvas.addEventListener('mousemove', (event) => {
  const pos = canvasPos(event);
  ui.hover = pxToTile(pos.x, pos.y);
  if (ui.hover) {
    ui.cursor = ui.hover;
    const unit = unitAt(state, ui.hover.x, ui.hover.y);
    if (unit && !(ui.forecastTarget && unit !== ui.forecastTarget)) ui.inspect = unit;
  }
  refreshUi();
});
canvas.addEventListener('click', (event) => {
  const pos = canvasPos(event);
  if (ui.help) { ui.help = false; return; }
  const button = ui.buttons.find((b) => pos.x >= b.x && pos.x <= b.x + b.w
    && pos.y >= b.y && pos.y <= b.y + b.h);
  if (button) { pressButton(button); return; }
  const tile = pxToTile(pos.x, pos.y);
  if (tile) playerClickTile(tile);
});

window.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (k === 'h') { ui.help = !ui.help; return; }
  if (k === 'm') { ui.muted = toggleMute(); refreshUi(); return; }
  if (k === 't') { ui.showThreat = !ui.showThreat; refreshUi(); return; }
  if (ui.help) { ui.help = false; return; }
  if (k === 'r' && (state.phase === 'lost' || state.phase === 'won' || state.phase === 'play')) {
    pressButton({ id: 'retry', disabled: false });
    return;
  }
  if (state.phase === 'brief' && (k === 'enter' || k === ' ')) {
    pressButton(ui.buttons.find((b) => b.id === 'begin'));
    return;
  }
  if (state.phase !== 'play') return;
  const active = activeUnit(state);
  if (k === 'escape') { ui.ability = null; refreshUi(); return; }
  if (k === ' ' && active?.side === 'player') { event.preventDefault(); advanceTurn(); return; }
  if ((k === '1' || k === '2') && active?.side === 'player') {
    const id = active.abilities[Number(k) - 1];
    if (id) chooseAbility(id);
    return;
  }
  const moves = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
  if (moves[k]) {
    event.preventDefault();
    ui.cursor = {
      x: Math.max(0, Math.min(11, ui.cursor.x + moves[k][0])),
      y: Math.max(0, Math.min(8, ui.cursor.y + moves[k][1])),
    };
    ui.hover = ui.cursor;
    const unit = unitAt(state, ui.cursor.x, ui.cursor.y);
    if (unit) ui.inspect = unit;
    refreshUi();
    return;
  }
  if (k === 'enter') playerClickTile(ui.cursor);
});

// Enemy pacing: one activation every ~0.9 s so the player can follow it.
function stepEnemy(dt) {
  const active = activeUnit(state);
  if (state.phase !== 'play' || !active || active.side !== 'enemy') return;
  enemyTimer += dt;
  if (enemyTimer < 0.85) return;
  enemyTimer = 0;
  const before = living(state, 'player').reduce((sum, u) => sum + u.hp, 0);
  planActivation(state, active);
  const after = living(state, 'player').reduce((sum, u) => sum + u.hp, 0);
  if (after < before) sfx.hit(); else sfx.move();
  if (checkEnd(state)) { refreshUi(); return; }
  advanceTurn();
}

function tickFx(dt) {
  for (const unit of state.units) {
    unit.dx += (unit.x - unit.dx) * Math.min(1, dt * 7);
    unit.dy += (unit.y - unit.dy) * Math.min(1, dt * 7);
    if (Math.abs(unit.x - unit.dx) < 0.01) unit.dx = unit.x;
    if (Math.abs(unit.y - unit.dy) < 0.01) unit.dy = unit.y;
    unit.flash = Math.max(0, unit.flash - dt);
  }
  state.shake = Math.max(0, state.shake - dt);
  for (const f of state.floats) f.t += dt;
  state.floats = state.floats.filter((f) => f.t < 1.15);
  for (const p of state.particles) {
    p.t += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 3.2 * dt;
  }
  state.particles = state.particles.filter((p) => p.t < p.life);
}

const shot = params.get('shot');
if (shot) {
  const staged = stageShot(shot);
  state = staged.state;
  campaign = state.campaign;
  Object.assign(ui, staged.ui);
  if (shot === 'victory') {
    ui.upgradeChoices = [UPGRADES[0], UPGRADES[1], UPGRADES[2]];
  }
  activationStarted = true;
  refreshUi();
  // refreshUi clears forecast unless hover is set; staged hover already is.
  let painted = 0;
  const paint = () => {
    draw(ctx, state, ui, 1.25);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
} else {
  refreshUi();
  let last = performance.now();
  const frame = (now) => {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    stepEnemy(dt);
    tickFx(dt);
    draw(ctx, state, ui, now / 1000);
  };
  requestAnimationFrame(frame);
}
