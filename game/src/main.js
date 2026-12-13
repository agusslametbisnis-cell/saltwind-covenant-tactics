// Browser wiring: input (mouse + keyboard), enemy-turn pacing, overlays,
// forecast preview and screenshot staging. All rules live in game.js.

import { RULES_TEXT, UPGRADES } from "./config.js";
import { forecast, unitAt, key } from "./board.js";
import {
  createGame, activeUnit, unitById, legalMoves, legalTargets,
  abilityTargets, performMove, performAttack, performAbility,
  endActivation, chooseUpgrade, summary,
} from "./game.js";
import { takeTurn } from "./ai.js";
import {
  drawBoard, initiativeHtml, unitHtml, forecastHtml, logHtml, TILE, esc,
} from "./render.js";
import { sfx, toggleMute, isMuted } from "./audio.js";
import { applyShot } from "./shots.js";

const $ = (id) => document.getElementById(id);
const canvas = $("board");

let state = createGame();
const ui = {
  mode: "attack", // attack | ability
  cursor: { x: 1, y: 1 },
  hover: null,
  selectedId: null,
  forecastTargetId: null,
  reach: null,
  targets: [],
};
let enemyTimer = null;
let fastForward = false;
let bannerTimer = null;

const shotMode = new URLSearchParams(location.search).get("shot");
let shotOverlay = null;
if (shotMode) {
  const staged = applyShot(state, shotMode);
  shotOverlay = staged.overlay;
  if (staged.cursor) ui.cursor = staged.cursor;
  if (staged.forecastTargetId) ui.forecastTargetId = staged.forecastTargetId;
  if (staged.mode) ui.mode = staged.mode;
  ui.selectedId = state.activeId;
}

function isHeroTurn() {
  const unit = activeUnit(state);
  return state.phase === "battle" && unit && unit.faction === "hero";
}

function refreshHighlights() {
  const unit = activeUnit(state);
  ui.reach = null;
  ui.targets = [];
  if (!unit || state.phase !== "battle" || unit.faction !== "hero") return;
  ui.reach = legalMoves(state, unit);
  ui.targets = ui.mode === "ability" ? abilityTargets(state, unit) : legalTargets(state, unit);
}

function currentForecast() {
  const unit = activeUnit(state);
  if (!unit || unit.faction !== "hero" || state.phase !== "battle") return null;
  const focus = ui.hover || ui.cursor;
  let target = focus ? unitAt(state.units, focus.x, focus.y) : null;
  if (!target && ui.forecastTargetId) target = unitById(state, ui.forecastTargetId);
  if (!target || target.faction !== "enemy") return null;
  if (ui.mode === "ability" && unit.ability) {
    if (unit.ability.id === "piercing") {
      return { attacker: unit, target, label: "Piercing Shot",
        fc: forecast(state.map, unit, target, { ignoreCover: true, hitBonus: 10, hitBonusName: "Piercing Shot" }) };
    }
    if (unit.ability.id === "chain") {
      return { attacker: unit, target, label: "Chain Lightning",
        fc: forecast(state.map, unit, target, { hitBonus: 5, hitBonusName: "Arc charge" }) };
    }
    if (unit.ability.id === "cleave") {
      return { attacker: unit, target, label: "Cleave (75%)",
        fc: forecast(state.map, unit, target, { damageScale: 0.75 }) };
    }
    return null;
  }
  return { attacker: unit, target, label: unit.weapon,
    fc: forecast(state.map, unit, target) };
}

function showBanner() {
  const banner = $("banner");
  if (!state.banner) { banner.hidden = true; return; }
  $("banner-title").textContent = state.banner.title;
  $("banner-text").textContent = state.banner.text;
  banner.hidden = false;
  if (!shotMode) {
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => { state.banner = null; banner.hidden = true; }, 2600);
  }
}

function render() {
  refreshHighlights();
  drawBoard(canvas, state, ui);
  const unit = activeUnit(state);
  $("mission-line").textContent = state.mission.name;
  $("objective-line").textContent = state.mission.objective;
  $("stat-round").textContent = state.round;
  $("stat-ap").textContent = state.phase === "battle" ? state.ap : "—";
  $("stat-active").textContent = unit && state.phase === "battle"
    ? `${unit.faction === "hero" ? "▶" : "●"} ${unit.name}` : "—";
  $("initiative").innerHTML = initiativeHtml(state, 6);
  const inspected = unitById(state, ui.selectedId) || unit;
  $("unit-panel").innerHTML = unitHtml(inspected, state);
  const fc = currentForecast();
  $("forecast-panel").innerHTML = fc
    ? forecastHtml(fc.attacker, fc.target, fc.fc, fc.label)
    : forecastHtml(null, null, null);
  $("log-panel").innerHTML = logHtml(state, 4);

  const heroTurn = isHeroTurn();
  $("btn-attack").disabled = !heroTurn;
  $("btn-ability").disabled = !heroTurn || !unit.ability || unit.cooldown > 0;
  $("btn-ability").textContent = unit && unit.ability
    ? `2 · ${unit.ability.name}${unit.cooldown > 0 ? ` (${unit.cooldown})` : ""}`
    : "2 · Ability";
  $("btn-attack").classList.toggle("armed", ui.mode === "attack" && heroTurn);
  $("btn-ability").classList.toggle("armed", ui.mode === "ability" && heroTurn);
  $("btn-end").disabled = state.phase !== "battle";
  $("btn-end").textContent = heroTurn ? "Space · End turn" : "Space · Skip enemy";
  $("btn-mute").textContent = isMuted() ? "M · Sound off" : "M · Sound on";

  $("overlay-brief").hidden = !(state.phase === "brief");
  if (state.phase === "brief") {
    $("brief-mission").innerHTML = `<strong>${esc(state.mission.name)}</strong>`;
    $("brief-text").textContent = `${state.mission.objective} ${state.mission.brief}`;
  }
  $("overlay-upgrade").hidden = state.phase !== "upgrade";
  if (state.phase === "upgrade") renderUpgrades();
  const ended = state.phase === "victory" || state.phase === "defeat";
  $("overlay-end").hidden = !ended;
  if (ended) renderEnd();
  showBanner();
}

function renderUpgrades() {
  const grid = $("upgrade-grid");
  if (grid.dataset.mission === String(state.missionIndex)) return;
  grid.dataset.mission = String(state.missionIndex);
  grid.innerHTML = "";
  for (const upgrade of UPGRADES) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.innerHTML = `${esc(upgrade.name)}<small>${esc(upgrade.text)}</small>`;
    btn.addEventListener("click", () => {
      chooseUpgrade(state, upgrade.id);
      grid.dataset.mission = "";
      sfx.victory();
      afterAction();
    });
    grid.appendChild(btn);
  }
}

function renderEnd() {
  const s = summary(state);
  const accuracy = s.stats.shots ? Math.round((s.stats.hits / s.stats.shots) * 100) : 0;
  $("end-title").textContent = state.phase === "victory" ? "🏆 The ford is free!" : "The oath-band has fallen";
  $("end-text").textContent = state.phase === "victory"
    ? "Both Ward Crystals shattered, Warlord Vex defeated, and every raider routed. The Cinder Oath holds."
    : "The warband keeps the ford — this time. Cover, high ground and Momentum will turn the next attempt.";
  $("end-stats").innerHTML =
    `Missions won <strong>${s.stats.missionsWon}/3</strong> · Kills <strong>${s.stats.kills}</strong> · ` +
    `Accuracy <strong>${accuracy}%</strong> (${s.stats.hits}/${s.stats.shots}) · ` +
    `Healing <strong>${s.stats.heals}</strong> · Upgrades <strong>${s.upgradesTaken.join(", ") || "none"}</strong>`;
}

function soundForLog(fromIndex) {
  const fresh = state.log.slice(fromIndex);
  if (fresh.some((e) => e.kind === "kill")) sfx.kill();
  else if (fresh.some((e) => e.text.includes("Chain") || e.text.includes("arcs"))) sfx.chain();
  else if (fresh.some((e) => e.kind === "heal")) sfx.heal();
  else if (fresh.some((e) => e.kind === "hit")) sfx.hit();
  else if (fresh.some((e) => e.kind === "miss")) sfx.miss();
  else if (fresh.some((e) => e.kind === "momentum")) sfx.turn();
}

function afterAction() {
  const unit = activeUnit(state);
  if (unit) {
    ui.selectedId = unit.id;
    if (unit.faction === "hero") ui.cursor = { x: unit.x, y: unit.y };
  }
  ui.mode = "attack";
  ui.forecastTargetId = null;
  render();
  scheduleEnemies();
}

function scheduleEnemies() {
  clearTimeout(enemyTimer);
  if (shotMode) return;
  if (state.phase !== "battle") {
    if (state.phase === "victory") sfx.victory();
    if (state.phase === "defeat") sfx.defeat();
    return;
  }
  const unit = activeUnit(state);
  if (!unit || unit.faction === "hero") return;
  enemyTimer = setTimeout(() => {
    const before = state.log.length;
    takeTurn(state);
    soundForLog(before);
    afterAction();
  }, fastForward ? 30 : 620);
}

function skipEnemies() {
  fastForward = true;
  clearTimeout(enemyTimer);
  let guard = 0;
  while (state.phase === "battle" && guard < 40) {
    const unit = activeUnit(state);
    if (!unit || unit.faction === "hero") break;
    takeTurn(state);
    guard += 1;
  }
  fastForward = false;
  afterAction();
}

function actOnTile(x, y) {
  if (state.phase !== "battle") return;
  const unit = activeUnit(state);
  const clicked = unitAt(state.units, x, y);
  ui.cursor = { x, y };
  if (!isHeroTurn()) {
    if (clicked) ui.selectedId = clicked.id;
    render();
    return;
  }
  const before = state.log.length;

  if (ui.mode === "ability" && unit.ability) {
    const targets = abilityTargets(state, unit);
    if (unit.ability.id === "cleave" || unit.ability.id === "bulwark") {
      if (performAbility(state, unit, unit)) {
        if (unit.ability.id === "bulwark") sfx.shield(); else soundForLog(before);
        afterAction();
        return;
      }
    }
    if (clicked && targets.includes(clicked)) {
      if (performAbility(state, unit, clicked)) {
        soundForLog(before);
        afterAction();
        return;
      }
    }
  }

  if (clicked && clicked.faction === "enemy" && legalTargets(state, unit).includes(clicked)) {
    performAttack(state, unit, clicked);
    soundForLog(before);
    afterAction();
    return;
  }

  if (ui.reach && ui.reach.has(key(x, y))) {
    performMove(state, unit, x, y);
    sfx.move();
    afterAction();
    return;
  }

  if (clicked) {
    ui.selectedId = clicked.id;
    ui.forecastTargetId = clicked.faction === "enemy" ? clicked.id : null;
    sfx.select();
  }
  render();
}

function tileFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor(((event.clientX - rect.left) / rect.width) * canvas.width / TILE);
  const y = Math.floor(((event.clientY - rect.top) / rect.height) * canvas.height / TILE);
  return { x, y };
}

canvas.addEventListener("click", (event) => {
  const { x, y } = tileFromEvent(event);
  actOnTile(x, y);
});
canvas.addEventListener("mousemove", (event) => {
  const tile = tileFromEvent(event);
  if (!ui.hover || ui.hover.x !== tile.x || ui.hover.y !== tile.y) {
    ui.hover = tile;
    render();
  }
});
canvas.addEventListener("mouseleave", () => { ui.hover = null; render(); });

$("btn-begin").addEventListener("click", () => {
  state.phase = "battle";
  const unit = activeUnit(state);
  if (unit) { ui.selectedId = unit.id; ui.cursor = { x: unit.x, y: unit.y }; }
  sfx.turn();
  afterAction();
});
$("btn-attack").addEventListener("click", () => { ui.mode = "attack"; sfx.select(); render(); });
$("btn-ability").addEventListener("click", () => {
  const unit = activeUnit(state);
  if (!isHeroTurn() || !unit.ability || unit.cooldown > 0) return;
  ui.mode = "ability";
  sfx.select();
  if (unit.ability.id === "cleave" || unit.ability.id === "bulwark") {
    actOnTile(unit.x, unit.y);
    return;
  }
  render();
});
$("btn-end").addEventListener("click", () => {
  if (state.phase !== "battle") return;
  if (isHeroTurn()) {
    endActivation(state);
    sfx.turn();
    afterAction();
  } else {
    skipEnemies();
  }
});
$("btn-help").addEventListener("click", () => { $("overlay-help").hidden = false; });
$("btn-close-help").addEventListener("click", () => { $("overlay-help").hidden = true; });
$("btn-mute").addEventListener("click", () => { toggleMute(); render(); });
function restart() {
  clearTimeout(enemyTimer);
  state = createGame();
  ui.mode = "attack";
  ui.selectedId = state.activeId;
  const unit = activeUnit(state);
  if (unit) ui.cursor = { x: unit.x, y: unit.y };
  $("upgrade-grid").dataset.mission = "";
  render();
}
$("btn-restart").addEventListener("click", restart);
$("btn-again").addEventListener("click", restart);

document.addEventListener("keydown", (event) => {
  const k = event.key;
  if (k === " " || k.startsWith("Arrow")) event.preventDefault();
  if (!$("overlay-help").hidden && (k === "Escape" || k.toLowerCase() === "h")) {
    $("overlay-help").hidden = true;
    return;
  }
  if (state.phase === "brief" && (k === "Enter" || k === " ")) {
    $("btn-begin").click();
    return;
  }
  switch (k) {
    case "ArrowLeft": ui.cursor.x = Math.max(0, ui.cursor.x - 1); break;
    case "ArrowRight": ui.cursor.x = Math.min(11, ui.cursor.x + 1); break;
    case "ArrowUp": ui.cursor.y = Math.max(0, ui.cursor.y - 1); break;
    case "ArrowDown": ui.cursor.y = Math.min(8, ui.cursor.y + 1); break;
    case "Enter": actOnTile(ui.cursor.x, ui.cursor.y); return;
    case "1": ui.mode = "attack"; break;
    case "2": $("btn-ability").click(); return;
    case " ":
      if (state.phase === "battle") {
        if (isHeroTurn()) { endActivation(state); sfx.turn(); afterAction(); }
        else skipEnemies();
      }
      return;
    default:
      if (k.toLowerCase() === "h") { $("overlay-help").hidden = !$("overlay-help").hidden; return; }
      if (k.toLowerCase() === "m") { toggleMute(); break; }
      if (k.toLowerCase() === "r") { restart(); return; }
      return;
  }
  const hovered = unitAt(state.units, ui.cursor.x, ui.cursor.y);
  if (hovered) ui.selectedId = hovered.id;
  render();
});

$("brief-rules").innerHTML = RULES_TEXT.map((r) => `<li>${esc(r)}</li>`).join("");
$("help-rules").innerHTML = RULES_TEXT.map((r) => `<li>${esc(r)}</li>`).join("");
if (shotOverlay === "brief") state.phase = "brief";
ui.selectedId = ui.selectedId || state.activeId;
if (!shotMode) {
  const first = activeUnit(state);
  if (first) ui.cursor = { x: first.x, y: first.y };
}
render();
window.__cinderOath = { get state() { return state; }, ui };
