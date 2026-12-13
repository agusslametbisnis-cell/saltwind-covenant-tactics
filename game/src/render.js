// Canvas renderer: bright salt-flat board, vector unit silhouettes per class,
// initiative turn-order rail with NOW/NEXT markers, forecast panel with hit
// bar and kill indicator, ability arc previews and threat wash. 1280x720.
import { ABILITIES, COLS, ROWS } from './config.js';
import { key, terrainAt } from './board.js';
import { activeUnit, living, objectiveFraction, objectiveProgress } from './game.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const BOARD_X = 22;
export const BOARD_Y = 88;
export const TILE = 62;
export const PANEL_X = 788;

const INK = '#f7efdc';
const DIM = '#c3d2cf';
const GOLD = '#f0bc4e';
const TEAL = '#2ee6c8';
const RUST = '#ff7a59';

// Clickable rects shared by renderer and input.
export function layoutButtons(state, ui) {
  const buttons = [];
  const active = activeUnit(state);
  if (state.phase === 'play' && active && active.side === 'player') {
    active.abilities.forEach((id, i) => {
      buttons.push({
        id: `ability:${id}`, x: PANEL_X + 16 + i * 224, y: 468, w: 216, h: 54,
        label: `${ABILITIES[id].key} ${ABILITIES[id].name}`,
        sub: (active.cooldowns[id] ?? 0) > 0 ? `Cooldown ${active.cooldowns[id]}` : ABILITIES[id].text,
        disabled: (active.cooldowns[id] ?? 0) > 0 || active.ap < 1,
        selected: ui.ability === id,
      });
    });
    buttons.push({ id: 'wait', x: PANEL_X + 16, y: 532, w: 216, h: 40, label: 'Wait / End activation', sub: 'Space', disabled: false });
    buttons.push({ id: 'overwatch', x: PANEL_X + 240, y: 532, w: 216, h: 40, label: 'Overwatch', sub: '1 AP · reaction shot', disabled: active.ap < 1 || active.overwatch });
  }
  if (state.phase === 'brief') {
    buttons.push({ id: 'begin', x: 440, y: 520, w: 400, h: 58, label: 'Begin the battle', sub: 'Enter', disabled: false, big: true });
  }
  if (state.phase === 'won') {
    ui.upgradeChoices.forEach((up, i) => {
      buttons.push({
        id: `upgrade:${up.id}`, x: 240 + i * 280, y: 340, w: 256, h: 110,
        label: up.name, sub: up.text, disabled: false, card: true,
      });
    });
  }
  if (state.phase === 'lost') {
    buttons.push({ id: 'retry', x: 440, y: 500, w: 400, h: 58, label: 'Retry mission', sub: 'R', disabled: false, big: true });
  }
  return buttons;
}

export function tileToPx(x, y) {
  return { px: BOARD_X + x * TILE, py: BOARD_Y + y * TILE };
}
export function pxToTile(px, py) {
  const x = Math.floor((px - BOARD_X) / TILE);
  const y = Math.floor((py - BOARD_Y) / TILE);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, colour = INK, weight = 600, align = 'left') {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

function wrapText(ctx, str, x, y, maxW, size, colour = DIM, lineH = 19) {
  ctx.font = `500 ${size}px Georgia, serif`;
  const words = str.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      text(ctx, line, x, cy, size, colour, 500);
      line = word;
      cy += lineH;
    } else line = test;
  }
  if (line) text(ctx, line, x, cy, size, colour, 500);
  return cy;
}

// Deterministic speckle so the salt flat has texture without image assets.
function speckle(ctx, x, y, seed, colour, n = 7) {
  ctx.fillStyle = colour;
  let s = seed * 2654435761 >>> 0;
  for (let i = 0; i < n; i += 1) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const dx = (s % 1000) / 1000 * (TILE - 8) + 4;
    s = (s * 1664525 + 1013904223) >>> 0;
    const dy = (s % 1000) / 1000 * (TILE - 8) + 4;
    ctx.fillRect(x + dx, y + dy, 2.4, 2.4);
  }
}

function drawTerrain(ctx, state, time) {
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const { px, py } = tileToPx(x, y);
      const code = state.map[y][x];
      const checker = (x + y) % 2 === 0;
      const base = {
        '.': checker ? '#e6d3a8' : '#dcc69a',
        ',': checker ? '#c4bc7c' : '#b8b06c',
        f: checker ? '#55805c' : '#4c7553',
        h: checker ? '#bb9a72' : '#ae8c64',
        w: '#35819f',
        r: '#9a9182',
        b: '#a8794f',
        s: checker ? '#dbc79c' : '#cdb586',
      }[code] ?? '#e6d3a8';
      ctx.fillStyle = base;
      ctx.fillRect(px, py, TILE, TILE);
      speckle(ctx, px, py, x * 31 + y * 17 + 3, 'rgba(90,70,40,0.15)');
      if (code === ',') { // dune grass tufts
        ctx.strokeStyle = '#86803f';
        ctx.lineWidth = 2;
        for (let i = 0; i < 5; i += 1) {
          const gx = px + 10 + i * 11;
          ctx.beginPath();
          ctx.moveTo(gx, py + TILE - 10);
          ctx.quadraticCurveTo(gx + 3, py + TILE - 26, gx + 7, py + TILE - 30);
          ctx.stroke();
        }
      } else if (code === 'f') { // pine copse
        for (const [ox, oy, s] of [[16, 14, 1], [38, 10, 0.8], [27, 30, 1.1]]) {
          ctx.fillStyle = '#5b4232';
          ctx.fillRect(px + ox - 2, py + oy + 20 * s, 4, 9);
          ctx.fillStyle = '#2f5c36';
          ctx.beginPath();
          ctx.moveTo(px + ox, py + oy - 6);
          ctx.lineTo(px + ox - 13 * s, py + oy + 22 * s);
          ctx.lineTo(px + ox + 13 * s, py + oy + 22 * s);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.16)';
          ctx.beginPath();
          ctx.moveTo(px + ox, py + oy - 6);
          ctx.lineTo(px + ox, py + oy + 22 * s);
          ctx.lineTo(px + ox + 13 * s, py + oy + 22 * s);
          ctx.closePath();
          ctx.fill();
        }
      } else if (code === 'h') { // basalt rise contours
        ctx.strokeStyle = 'rgba(80,58,38,0.6)';
        ctx.lineWidth = 2.4;
        for (const r of [24, 16, 8]) {
          ctx.beginPath();
          ctx.ellipse(px + TILE / 2, py + TILE / 2 + 4, r, r * 0.62, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        text(ctx, '▲', px + TILE - 14, py + 16, 12, 'rgba(70,50,30,0.85)', 700);
      } else if (code === 'w') { // tide channel
        ctx.strokeStyle = 'rgba(220,245,252,0.6)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 3; i += 1) {
          const wy = py + 14 + i * 18 + Math.sin(time * 1.6 + x + i) * 2;
          ctx.beginPath();
          ctx.moveTo(px + 6, wy);
          ctx.quadraticCurveTo(px + TILE / 2, wy - 6, px + TILE - 6, wy);
          ctx.stroke();
        }
      } else if (code === 'r') { // broken ruin blocks sight
        ctx.fillStyle = '#7a7264';
        ctx.fillRect(px + 8, py + 16, 20, 38);
        ctx.fillRect(px + 34, py + 8, 18, 46);
        ctx.fillStyle = '#aba191';
        ctx.fillRect(px + 8, py + 16, 20, 7);
        ctx.fillRect(px + 34, py + 8, 18, 7);
        ctx.strokeStyle = 'rgba(40,36,30,0.55)';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(px + 8, py + 16, 20, 38);
        ctx.strokeRect(px + 34, py + 8, 18, 46);
      } else if (code === 'b') { // plank bridge
        ctx.fillStyle = '#8a5f3a';
        for (let i = 0; i < 4; i += 1) ctx.fillRect(px + 3, py + 6 + i * 15, TILE - 6, 10);
        ctx.strokeStyle = 'rgba(50,32,18,0.65)';
        ctx.lineWidth = 1.4;
        for (let i = 0; i < 4; i += 1) ctx.strokeRect(px + 3, py + 6 + i * 15, TILE - 6, 10);
      } else if (code === 's') { // shrine stones: best cover
        ctx.fillStyle = '#857c6c';
        for (const [ox, oy, w, h] of [[12, 22, 12, 30], [28, 14, 13, 38], [44, 26, 11, 26]]) {
          roundRect(ctx, px + ox, py + oy, w, h, 4);
          ctx.fill();
        }
        ctx.fillStyle = GOLD;
        ctx.beginPath();
        ctx.arc(px + TILE / 2, py + 14, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(60,48,30,0.32)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
    }
  }
}

const CLASS_COLOURS = {
  bladewarden: '#1f8aa5', longbow: '#3fae6a', stormcaller: '#7a68e8', medic: '#f2ecdc',
  skirmisher: '#e8b23e', raider: '#c95f33', crossbow: '#9a6a4a', brute: '#8a4444',
  hexer: '#6a58a8', captain: '#c23a3a', crystal: '#9575cd',
};

// Distinct silhouette + weapon per class, drawn as vector shapes.
function drawUnitBody(ctx, unit, cx, cy, scale = 1) {
  const colour = CLASS_COLOURS[unit.cls] ?? '#888';
  const dark = unit.side === 'enemy';
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  // shadow
  ctx.fillStyle = 'rgba(30,25,15,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 20, 17, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  if (unit.cls === 'crystal') {
    ctx.fillStyle = '#a586dd';
    ctx.beginPath();
    ctx.moveTo(0, -26); ctx.lineTo(13, -4); ctx.lineTo(7, 20); ctx.lineTo(-8, 20); ctx.lineTo(-14, -6);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.moveTo(0, -26); ctx.lineTo(5, 0); ctx.lineTo(-2, 20); ctx.lineTo(-8, 20); ctx.lineTo(-14, -6);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    return;
  }
  const big = unit.cls === 'brute' ? 1.28 : unit.cls === 'captain' ? 1.12 : 1;
  ctx.scale(big, big);
  // cloak / body
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(-13, 20);
  ctx.quadraticCurveTo(-15, -6, -7, -14);
  ctx.lineTo(7, -14);
  ctx.quadraticCurveTo(15, -6, 13, 20);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.moveTo(0, -14); ctx.lineTo(7, -14);
  ctx.quadraticCurveTo(15, -6, 13, 20); ctx.lineTo(0, 20);
  ctx.closePath(); ctx.fill();
  // belt / sash
  ctx.fillStyle = dark ? '#3d2b23' : GOLD;
  ctx.fillRect(-11, 6, 22, 4);
  // head
  ctx.fillStyle = '#eec79e';
  ctx.beginPath();
  ctx.arc(0, -19, 8, 0, Math.PI * 2);
  ctx.fill();
  // headgear by class
  ctx.fillStyle = colour;
  if (unit.cls === 'bladewarden' || unit.cls === 'brute') { // helm
    ctx.beginPath(); ctx.arc(0, -20, 9, Math.PI, 0); ctx.fill();
    ctx.fillRect(-9, -21, 18, 3);
    if (unit.cls === 'brute') { // horns
      ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-8, -24); ctx.quadraticCurveTo(-16, -30, -15, -20); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(8, -24); ctx.quadraticCurveTo(16, -30, 15, -20); ctx.stroke();
    }
  } else if (unit.cls === 'skirmisher' || unit.cls === 'hexer' || unit.cls === 'raider') { // hood
    ctx.beginPath();
    ctx.moveTo(-10, -14); ctx.quadraticCurveTo(0, -34, 10, -14);
    ctx.quadraticCurveTo(0, -20, -10, -14);
    ctx.fill();
  } else if (unit.cls === 'captain') { // plumed helm
    ctx.beginPath(); ctx.arc(0, -20, 9, Math.PI, 0); ctx.fill();
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(-2, -28); ctx.quadraticCurveTo(8, -38, 14, -28); ctx.quadraticCurveTo(6, -26, -2, -28);
    ctx.fill();
  } else if (unit.cls === 'medic') { // white cap + cross
    ctx.fillStyle = '#fbf7ea';
    ctx.beginPath(); ctx.arc(0, -21, 8.5, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#c0392b';
    ctx.fillRect(-1.6, -29, 3.2, 8);
    ctx.fillRect(-4, -26.6, 8, 3.2);
  } else { // circlet / band
    ctx.fillStyle = dark ? '#4a3428' : GOLD;
    ctx.fillRect(-8, -25, 16, 3.4);
  }
  // weapon in right hand
  ctx.strokeStyle = '#eef4f6';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  if (unit.cls === 'bladewarden' || unit.cls === 'captain' || unit.cls === 'raider') {
    ctx.beginPath(); ctx.moveTo(13, 2); ctx.lineTo(24, -16); ctx.stroke();
    ctx.strokeStyle = '#8a6b45';
    ctx.beginPath(); ctx.moveTo(11, 5); ctx.lineTo(15, 0); ctx.stroke();
    if (unit.cls === 'bladewarden') { // kite shield
      ctx.fillStyle = '#14697e';
      ctx.beginPath();
      ctx.moveTo(-20, -8); ctx.lineTo(-8, -8); ctx.lineTo(-9, 12); ctx.lineTo(-14, 20); ctx.lineTo(-19, 12);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = GOLD;
      ctx.beginPath(); ctx.arc(-14, 2, 3.4, 0, Math.PI * 2); ctx.fill();
    }
  } else if (unit.cls === 'longbow' || unit.cls === 'crossbow') {
    ctx.strokeStyle = '#7c5334';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(16, -2, 17, -1.15, 1.15);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,0.9)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(16 + 17 * Math.cos(-1.15), -2 + 17 * Math.sin(-1.15));
    ctx.lineTo(16 + 17 * Math.cos(1.15), -2 + 17 * Math.sin(1.15));
    ctx.stroke();
  } else if (unit.cls === 'stormcaller' || unit.cls === 'hexer') {
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(14, 16); ctx.lineTo(19, -18); ctx.stroke();
    ctx.fillStyle = unit.cls === 'stormcaller' ? '#8be9fd' : '#c39bd3';
    ctx.beginPath(); ctx.arc(19.5, -22, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.arc(17.5, -24, 2, 0, Math.PI * 2); ctx.fill();
  } else if (unit.cls === 'skirmisher') {
    ctx.beginPath(); ctx.moveTo(12, 4); ctx.lineTo(21, -6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-12, 6); ctx.lineTo(-19, -3); ctx.stroke();
  } else if (unit.cls === 'medic') {
    ctx.fillStyle = '#c0392b';
    ctx.fillRect(-4, -6, 8, 10);
    ctx.fillStyle = '#fff';
    ctx.fillRect(-1.4, -4.5, 2.8, 7);
    ctx.fillRect(-3.4, -2.4, 6.8, 2.8);
  } else if (unit.cls === 'brute') {
    ctx.strokeStyle = '#5b4232';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(14, 8); ctx.lineTo(25, -14); ctx.stroke();
    ctx.fillStyle = '#9a9284';
    ctx.beginPath(); ctx.arc(26, -17, 7, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawUnits(ctx, state, ui, time) {
  const active = activeUnit(state);
  for (const unit of state.units) {
    if (unit.hp <= 0) continue;
    const { px, py } = tileToPx(unit.dx, unit.dy);
    const cx = px + TILE / 2;
    const cy = py + TILE / 2 + 2;
    // side ring
    ctx.strokeStyle = unit.side === 'player' ? TEAL : RUST;
    ctx.lineWidth = unit === active ? 3.6 : 2.2;
    ctx.beginPath();
    ctx.ellipse(cx, py + TILE - 9, 19, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (unit === active && state.phase === 'play') {
      const pulse = 1 + Math.sin(time * 5) * 0.08;
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(cx, py + TILE - 9, 24 * pulse, 9 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      // bouncing marker
      ctx.fillStyle = GOLD;
      const my = py - 2 + Math.sin(time * 5) * 3;
      ctx.beginPath();
      ctx.moveTo(cx - 7, my); ctx.lineTo(cx + 7, my); ctx.lineTo(cx, my + 9);
      ctx.closePath(); ctx.fill();
    }
    if (unit.flash > 0) {
      ctx.fillStyle = `rgba(255,80,60,${Math.min(0.5, unit.flash)})`;
      ctx.beginPath(); ctx.arc(cx, cy - 4, 24, 0, Math.PI * 2); ctx.fill();
    }
    drawUnitBody(ctx, unit, cx, cy);
    if (unit.shield > 0) {
      ctx.strokeStyle = 'rgba(140,220,240,0.95)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy - 4, 25, -0.4, Math.PI + 0.4); ctx.stroke();
    }
    // HP bar + AP pips
    const bw = 46;
    ctx.fillStyle = 'rgba(15,18,18,0.72)';
    ctx.fillRect(cx - bw / 2, py + TILE - 8, bw, 7);
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = frac > 0.5 ? '#7bc96f' : frac > 0.25 ? GOLD : '#e05252';
    ctx.fillRect(cx - bw / 2 + 1, py + TILE - 7, (bw - 2) * frac, 5);
    if (unit === active) {
      for (let i = 0; i < Math.max(2, unit.ap); i += 1) {
        ctx.fillStyle = i < unit.ap ? GOLD : 'rgba(255,255,255,0.3)';
        ctx.beginPath();
        ctx.arc(cx - 8 + i * 16 - (unit.ap > 2 ? 8 : 0), py + 8, 4.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // status tags
    const tags = [];
    if (unit.marked > 0) tags.push(['MARK', '#ffb347']);
    if (unit.venom > 0) tags.push(['VENOM', '#b2ff59']);
    if (unit.stunned) tags.push(['STUN', '#c9a7ff']);
    if (unit.overwatch) tags.push(['OW', '#9fd8e8']);
    if (unit.shield > 0) tags.push([`WARD ${unit.shield}`, '#9fd8e8']);
    tags.slice(0, 2).forEach(([label, colour], i) => {
      ctx.font = '700 9px Georgia, serif';
      const w = ctx.measureText(label).width + 8;
      ctx.fillStyle = 'rgba(12,20,24,0.85)';
      roundRect(ctx, cx - w / 2, py + 12 + i * 13, w, 12, 4);
      ctx.fill();
      text(ctx, label, cx, py + 21.5 + i * 13, 9, colour, 700, 'center');
    });
  }
}

function drawOverlays(ctx, state, ui, time) {
  const active = activeUnit(state);
  // Threat wash: tiles the inspected enemy can attack next activation.
  if (ui.threat && state.phase === 'play') {
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        if (!ui.threat.has(key(x, y))) continue;
        const { px, py } = tileToPx(x, y);
        ctx.fillStyle = 'rgba(255,70,50,0.13)';
        ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      }
    }
  }
  if (state.phase === 'play' && active && active.side === 'player' && ui.reachable && !ui.ability) {
    for (const node of ui.reachable.values()) {
      if (node.x === active.x && node.y === active.y) continue;
      const { px, py } = tileToPx(node.x, node.y);
      ctx.fillStyle = 'rgba(30,200,180,0.34)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(20,160,145,0.9)';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
      // movement cost to reach this tile
      text(ctx, String(node.cost), px + 8, py + 15, 11, 'rgba(8,60,54,0.9)', 700);
    }
  }
  // Attackable / targetable rings
  for (const target of ui.targets ?? []) {
    const { px, py } = tileToPx(target.x, target.y);
    ctx.strokeStyle = target.side === 'enemy' ? '#ff3b30' : '#8be28b';
    ctx.lineWidth = 3;
    const r = 25 + Math.sin(time * 6) * 2;
    ctx.beginPath();
    ctx.arc(px + TILE / 2, py + TILE / 2, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 3.6;
    for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const cxp = px + 4 + sx * (TILE - 8);
      const cyp = py + 4 + sy * (TILE - 8);
      ctx.beginPath();
      ctx.moveTo(cxp + (sx ? -11 : 11), cyp);
      ctx.lineTo(cxp, cyp);
      ctx.lineTo(cxp, cyp + (sy ? -11 : 11));
      ctx.stroke();
    }
  }
  // Ability preview: arc lines between chain targets, damage chip per victim.
  if (ui.abilityPreview?.length && active) {
    const points = [{ x: active.x, y: active.y },
      ...ui.abilityPreview.map((p) => ({ x: p.unit.x, y: p.unit.y }))];
    ctx.strokeStyle = 'rgba(140,230,255,0.95)';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    points.forEach((p, i) => {
      const { px, py } = tileToPx(p.x, p.y);
      if (i === 0) ctx.moveTo(px + TILE / 2, py + TILE / 2 - 10);
      else ctx.lineTo(px + TILE / 2, py + TILE / 2 - 10);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    for (const preview of ui.abilityPreview) {
      if (!preview.dmg) continue;
      const { px, py } = tileToPx(preview.unit.x, preview.unit.y);
      const label = `−${preview.dmg} HP`;
      ctx.font = '700 13px Georgia, serif';
      const w = ctx.measureText(label).width + 12;
      ctx.fillStyle = 'rgba(90,20,10,0.92)';
      roundRect(ctx, px + TILE / 2 - w / 2, py - 8, w, 19, 6);
      ctx.fill();
      text(ctx, label, px + TILE / 2, py + 6, 13, '#ffd9c9', 700, 'center');
    }
  }
  // Forecast line from attacker to hovered target.
  if (ui.forecast && ui.forecastTarget && active) {
    const a = tileToPx(active.x, active.y);
    const b = tileToPx(ui.forecastTarget.x, ui.forecastTarget.y);
    ctx.strokeStyle = ui.forecast.kills ? 'rgba(255,210,80,0.95)' : 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(a.px + TILE / 2, a.py + TILE / 2 - 12);
    ctx.lineTo(b.px + TILE / 2, b.py + TILE / 2 - 12);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Hover path preview
  if (ui.path && ui.path.length > 1) {
    ctx.fillStyle = GOLD;
    for (const step of ui.path.slice(1)) {
      const { px, py } = tileToPx(step.x, step.y);
      ctx.beginPath();
      ctx.arc(px + TILE / 2, py + TILE / 2, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,60,10,0.8)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }
  if (ui.hover) {
    const { px, py } = tileToPx(ui.hover.x, ui.hover.y);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.6;
    ctx.strokeRect(px + 1.5, py + 1.5, TILE - 3, TILE - 3);
  }
  if (ui.cursor) {
    const { px, py } = tileToPx(ui.cursor.x, ui.cursor.y);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.strokeRect(px + 4, py + 4, TILE - 8, TILE - 8);
    ctx.setLineDash([]);
  }
}

function drawPanel(ctx, state, ui) {
  const x = PANEL_X;
  ctx.fillStyle = 'rgba(14,28,36,0.96)';
  roundRect(ctx, x, 80, 472, 628, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(240,188,78,0.5)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Turn order rail — initiative, fastest first, NOW and NEXT labelled.
  text(ctx, 'Turn order', x + 16, 108, 17, GOLD, 700);
  text(ctx, `Round ${state.round}`, x + 456, 108, 15, DIM, 600, 'right');
  const active = activeUnit(state);
  const ordered = state.order
    .map((id) => state.units.find((u) => u.id === id))
    .filter((u) => u && u.hp > 0);
  const activeIdx = ordered.indexOf(active);
  const chipW = Math.min(37, Math.floor((440 - (ordered.length - 1) * 4) / Math.max(1, ordered.length)));
  ordered.forEach((unit, i) => {
    const cxp = x + 16 + i * (chipW + 4);
    const isActive = unit === active;
    const isNext = i === activeIdx + 1;
    ctx.fillStyle = isActive ? 'rgba(240,188,78,0.34)' : unit.done ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.11)';
    roundRect(ctx, cxp, 116, chipW, 52, 8);
    ctx.fill();
    if (isActive) { ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4; ctx.stroke(); }
    else if (isNext) { ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.4; ctx.stroke(); }
    ctx.save();
    ctx.beginPath();
    roundRect(ctx, cxp, 116, chipW, 52, 8);
    ctx.clip();
    drawUnitBody(ctx, unit, cxp + chipW / 2, 138, 0.62);
    ctx.restore();
    ctx.fillStyle = unit.side === 'player' ? TEAL : RUST;
    ctx.fillRect(cxp, 164, chipW, 4);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(cxp + 3, 158, chipW - 6, 4);
    ctx.fillStyle = '#7bc96f';
    ctx.fillRect(cxp + 3, 158, (chipW - 6) * Math.min(1, Math.max(0, unit.hp / unit.maxHp)), 4);
    if (unit.done) text(ctx, '✓', cxp + chipW / 2, 132, 16, 'rgba(255,255,255,0.8)', 700, 'center');
    if (isActive) text(ctx, 'NOW', cxp + chipW / 2, 112, 9.5, GOLD, 700, 'center');
    else if (isNext) text(ctx, 'NEXT', cxp + chipW / 2, 112, 9, DIM, 700, 'center');
  });

  // Active / inspected unit card
  const focus = ui.inspect ?? active;
  let cy = 196;
  if (focus) {
    ctx.fillStyle = CLASS_COLOURS[focus.cls] ?? '#555';
    roundRect(ctx, x + 16, cy, 64, 64, 10);
    ctx.fill();
    drawUnitBody(ctx, focus, x + 48, cy + 36, 0.95);
    text(ctx, focus.name, x + 92, cy + 24, 23, INK, 700);
    text(ctx, `${focus.title} · ${focus.side === 'player' ? 'Covenant' : 'Raiders'}`, x + 92, cy + 46, 15, focus.side === 'player' ? TEAL : RUST, 600);
    const stats = `HP ${Math.max(0, focus.hp)}/${focus.maxHp}${focus.shield ? ` (+${focus.shield} ward)` : ''}`
      + `   Move ${focus.move}   Range ${focus.range[0]}–${focus.range[1]}`
      + `   Dmg ${focus.dmg + focus.dmgBonus}   Armour ${focus.armour}   AP ${focus === active ? focus.ap : '—'}`;
    text(ctx, stats, x + 16, cy + 88, 15.5, INK, 600);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    roundRect(ctx, x + 16, cy + 96, 440, 10, 5); ctx.fill();
    ctx.fillStyle = focus.side === 'player' ? TEAL : RUST;
    roundRect(ctx, x + 16, cy + 96, 440 * Math.min(1, Math.max(0, focus.hp / focus.maxHp)), 10, 5); ctx.fill();
  }
  cy += 122;

  // Forecast / hint box
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  roundRect(ctx, x + 16, cy, 440, 128, 10);
  ctx.fill();
  if (ui.forecast && ui.forecastTarget) {
    const f = ui.forecast;
    text(ctx, `Forecast: ${active?.name ?? ''} → ${ui.forecastTarget.name}`, x + 30, cy + 28, 17, GOLD, 700);
    if (f.kills) {
      ctx.fillStyle = '#c0392b';
      roundRect(ctx, x + 356, cy + 10, 86, 24, 7);
      ctx.fill();
      text(ctx, '☠ KILLS', x + 399, cy + 27, 14, '#fff', 700, 'center');
    } else if (f.critKills) {
      ctx.fillStyle = 'rgba(240,188,78,0.3)';
      roundRect(ctx, x + 336, cy + 10, 106, 24, 7);
      ctx.fill();
      text(ctx, 'crit kills', x + 389, cy + 27, 13.5, GOLD, 700, 'center');
    }
    text(ctx, `${f.hit}%`, x + 30, cy + 62, 30, f.hit >= 75 ? '#8be28b' : f.hit >= 50 ? GOLD : RUST, 700);
    text(ctx, `to hit · ${f.dmg} dmg · crit ${f.crit}% for ${f.critDmg} · avg ${f.expected}`,
      x + 104, cy + 58, 16, INK, 700);
    // hit-chance bar
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    roundRect(ctx, x + 104, cy + 66, 324, 9, 4.5); ctx.fill();
    ctx.fillStyle = f.hit >= 75 ? '#7bc96f' : f.hit >= 50 ? GOLD : RUST;
    roundRect(ctx, x + 104, cy + 66, 324 * f.hit / 100, 9, 4.5); ctx.fill();
    const why = f.notes.length ? f.notes.join(' · ') : 'Clean shot — no cover, no height edge.';
    wrapText(ctx, why, x + 30, cy + 94, 412, 14.5, DIM, 19);
    text(ctx, f.kills ? 'Click to attack (1 AP) — the kill grants momentum +1 AP.'
      : 'Click the target to attack (1 AP).', x + 30, cy + 118, 14, DIM, 500);
  } else if (ui.ability) {
    const ability = ABILITIES[ui.ability];
    text(ctx, ability.name, x + 30, cy + 28, 18, GOLD, 700);
    wrapText(ctx, ability.text, x + 30, cy + 54, 412, 15, INK, 20);
    if (ui.abilityPreview?.length) {
      const hits = ui.abilityPreview.map((p) => `${p.unit.name} −${p.dmg}`).join(' → ');
      text(ctx, `Preview: ${hits}`, x + 30, cy + 88, 15, '#8be9fd', 700);
    }
    text(ctx, 'Click a highlighted target · Esc to cancel', x + 30, cy + 112, 14.5, DIM, 500);
  } else if (state.phase === 'play' && active?.side === 'enemy') {
    text(ctx, 'Enemy activation…', x + 30, cy + 34, 19, RUST, 700);
    wrapText(ctx, `${active.name} (${active.title}) is moving. Watch the log — cover and height decide these shots.`,
      x + 30, cy + 62, 412, 15, DIM, 20);
  } else if (state.phase === 'play') {
    text(ctx, 'Your activation', x + 30, cy + 28, 18, GOLD, 700);
    wrapText(ctx, 'Blue tiles: move (1 AP, number = terrain cost). Red rings: attack (1 AP). '
      + 'Hover an enemy for the forecast; inspect one to see its threat tiles (T). '
      + 'A killing blow grants momentum +1 AP.',
    x + 30, cy + 54, 412, 14.5, DIM, 19);
  } else {
    text(ctx, state.mission.objective, x + 30, cy + 34, 17, GOLD, 700);
    wrapText(ctx, state.mission.brief, x + 30, cy + 62, 412, 14.5, DIM, 19);
  }

  // Buttons
  for (const button of ui.buttons) {
    if (button.big || button.card) continue;
    ctx.fillStyle = button.selected ? 'rgba(240,188,78,0.38)'
      : button.disabled ? 'rgba(255,255,255,0.05)' : 'rgba(46,196,182,0.2)';
    roundRect(ctx, button.x, button.y, button.w, button.h, 9);
    ctx.fill();
    ctx.strokeStyle = button.selected ? GOLD : 'rgba(255,255,255,0.24)';
    ctx.lineWidth = button.selected ? 2.2 : 1.2;
    ctx.stroke();
    text(ctx, button.label, button.x + 12, button.y + 22, 15.5,
      button.disabled ? 'rgba(200,205,200,0.45)' : INK, 700);
    if (button.h > 44) {
      ctx.save();
      ctx.beginPath();
      roundRect(ctx, button.x, button.y, button.w, button.h, 9);
      ctx.clip();
      wrapText(ctx, button.sub, button.x + 12, button.y + 40, button.w - 20, 11.5,
        button.disabled ? 'rgba(200,205,200,0.4)' : DIM, 14);
      ctx.restore();
    } else {
      text(ctx, button.sub, button.x + button.w - 12, button.y + 25, 12.5, DIM, 500, 'right');
    }
  }

  // Battle log
  const logY = 592;
  text(ctx, 'Battle log', x + 16, logY, 14, GOLD, 700);
  state.log.slice(-4).forEach((line, i) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 16, logY + 4, 444, 76);
    ctx.clip();
    let shown = line;
    ctx.font = '500 13.5px Georgia, serif';
    while (ctx.measureText(shown).width > 440 && shown.length > 4) shown = shown.slice(0, -2);
    if (shown !== line) shown = `${shown.trimEnd()}…`;
    text(ctx, shown, x + 16, logY + 22 + i * 18, 13.5, i === 3 ? INK : DIM, 500);
    ctx.restore();
  });
  text(ctx, 'Mouse / arrows+Enter · 1–2 abilities · Space wait · T threat · H help · M mute · R retry',
    x + 16, 700, 12, 'rgba(195,210,207,0.8)', 500);
}

function drawHeader(ctx, state, ui) {
  text(ctx, 'SALTWIND COVENANT', 22, 40, 30, INK, 700);
  text(ctx, 'turn-based tactics on the salt road', 24, 64, 15, DIM, 500);
  ctx.fillStyle = 'rgba(14,28,36,0.92)';
  roundRect(ctx, 470, 16, 798, 56, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(240,188,78,0.45)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  text(ctx, state.mission.name, 490, 40, 18, GOLD, 700);
  text(ctx, `${state.mission.objective}  ·  ${objectiveProgress(state)}`, 490, 62, 14.5, DIM, 500);
  // objective progress bar along the header card's bottom edge
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, 490, 66, 500, 4, 2); ctx.fill();
  ctx.fillStyle = TEAL;
  roundRect(ctx, 490, 66, 500 * objectiveFraction(state), 4, 2); ctx.fill();
  const active = activeUnit(state);
  if (state.phase === 'play' && active) {
    text(ctx, active.side === 'player' ? `▶ ${active.name} — ${active.ap} AP` : `▶ ${active.name} (enemy)`,
      1248, 40, 16, active.side === 'player' ? TEAL : RUST, 700, 'right');
  }
  if (ui.muted) text(ctx, 'muted (M)', 1248, 62, 13, DIM, 500, 'right');
}

function drawOverlay(ctx, state, ui) {
  if (ui.help) {
    ctx.fillStyle = 'rgba(8,16,20,0.9)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text(ctx, 'How to play', 640, 110, 40, GOLD, 700, 'center');
    const lines = [
      'Units act in initiative order (fastest first) — see the turn-order rail.',
      'Each activation grants 2 AP. Moving costs 1 AP and spends movement points',
      'per tile: forest, hills and shrine stones cost 2; water and ruins block.',
      'Attacking costs 1 AP. Hover any enemy in range for a full forecast:',
      'cover, high ground, marks and flanking all shift the hit chance,',
      'and the battle log tells you exactly why a shot missed.',
      'A killing blow grants momentum: +1 AP, once per activation.',
      'Inspect an enemy to wash its threat tiles red (T toggles).',
      'Abilities (keys 1–2) shove, mark, chain lightning, mend and ward —',
      'hover a target to preview arcs and damage before you commit.',
      'Overwatch fires on the first enemy that moves into range.',
      'Win all three missions. Between them, pick a squad upgrade.',
      '',
      'Mouse: click tiles, targets and buttons.  Keyboard: arrows + Enter,',
      '1–2 abilities, Space wait, T threat, Esc cancel, H help, M mute, R retry.',
    ];
    lines.forEach((line, i) => text(ctx, line, 640, 160 + i * 29, 19, INK, 500, 'center'));
    text(ctx, 'Press H or click to close', 640, 640, 16, DIM, 500, 'center');
    return;
  }
  if (state.phase === 'brief') {
    ctx.fillStyle = 'rgba(8,16,20,0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = 'rgba(14,28,36,0.97)';
    roundRect(ctx, 290, 96, 700, 500, 18);
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, 'SALTWIND COVENANT', 640, 168, 46, INK, 700, 'center');
    text(ctx, state.mission.name, 640, 212, 24, GOLD, 700, 'center');
    wrapText(ctx, state.mission.brief, 370, 256, 540, 18, INK, 26);
    text(ctx, `Objective: ${state.mission.objective}`, 640, 356, 18, TEAL, 700, 'center');
    // squad portraits
    living(state, 'player').forEach((unit, i) => {
      const cxp = 420 + i * 110;
      drawUnitBody(ctx, unit, cxp, 438, 1.15);
      text(ctx, unit.name, cxp, 478, 14, INK, 700, 'center');
      text(ctx, unit.title, cxp, 496, 12, DIM, 500, 'center');
    });
    for (const button of ui.buttons.filter((b) => b.big)) drawBigButton(ctx, button);
  }
  if (state.phase === 'won') {
    ctx.fillStyle = 'rgba(8,16,20,0.8)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const last = state.campaign.missionIndex >= 2;
    text(ctx, last ? 'THE SALT ROAD IS FREE' : 'VICTORY', 640, 170, 54, GOLD, 700, 'center');
    text(ctx, last
      ? `Campaign complete in ${state.round} rounds on the final field. The covenant sails home.`
      : `${state.mission.name} cleared · ${state.kills} raiders down · squad healed half its wounds.`,
    640, 216, 19, INK, 500, 'center');
    if (!last) {
      text(ctx, 'Choose one upgrade for the whole squad:', 640, 290, 21, TEAL, 700, 'center');
      for (const button of ui.buttons.filter((b) => b.card)) {
        ctx.fillStyle = 'rgba(46,196,182,0.18)';
        roundRect(ctx, button.x, button.y, button.w, button.h, 14);
        ctx.fill();
        ctx.strokeStyle = GOLD;
        ctx.lineWidth = 1.8;
        ctx.stroke();
        wrapText(ctx, button.label, button.x + 20, button.y + 40, button.w - 40, 20, INK, 24);
        wrapText(ctx, button.sub, button.x + 20, button.y + 76, button.w - 40, 15, DIM, 20);
      }
    } else {
      text(ctx, 'Press R to play the campaign again.', 640, 300, 19, DIM, 500, 'center');
    }
  }
  if (state.phase === 'lost') {
    ctx.fillStyle = 'rgba(20,8,8,0.82)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text(ctx, 'THE COVENANT FALLS', 640, 250, 52, RUST, 700, 'center');
    text(ctx, 'Use cover, mark priority targets, and keep Sister Wren behind the line.',
      640, 310, 19, INK, 500, 'center');
    for (const button of ui.buttons.filter((b) => b.big)) drawBigButton(ctx, button);
  }
}

function drawBigButton(ctx, button) {
  ctx.fillStyle = GOLD;
  roundRect(ctx, button.x, button.y, button.w, button.h, 12);
  ctx.fill();
  text(ctx, button.label, button.x + button.w / 2, button.y + 37, 23, '#22303a', 700, 'center');
}

export function draw(ctx, state, ui, time) {
  // backdrop: dusk sea gradient
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#1a3a48');
  grad.addColorStop(0.55, '#142c38');
  grad.addColorStop(1, '#0e2029');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  if (state.shake > 0) {
    const s = state.shake * 22;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  drawHeader(ctx, state, ui);
  // board frame
  ctx.fillStyle = '#0a161c';
  roundRect(ctx, BOARD_X - 8, BOARD_Y - 8, COLS * TILE + 16, ROWS * TILE + 16, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(240,188,78,0.55)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  drawTerrain(ctx, state, time);
  drawOverlays(ctx, state, ui, time);
  drawUnits(ctx, state, ui, time);
  // particles + floats
  for (const p of state.particles) {
    const { px, py } = tileToPx(p.x - 0.5, p.y - 0.5);
    ctx.fillStyle = p.colour;
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.beginPath();
    ctx.arc(px + TILE / 2, py + TILE / 2, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of state.floats) {
    const { px, py } = tileToPx(f.x, f.y);
    ctx.globalAlpha = Math.max(0, 1 - f.t / 1.15);
    text(ctx, f.text, px + TILE / 2, py + 6 - f.t * 34, 19, f.colour, 700, 'center');
  }
  ctx.globalAlpha = 1;
  drawPanel(ctx, state, ui);
  // terrain legend under board
  text(ctx, 'Terrain:  pine/shrine = cover · ▲ rise = high ground · ruin blocks sight · tide channel impassable',
    22, 678, 13.5, DIM, 500);
  const hoverTerrain = ui.hover ? terrainAt(state, ui.hover.x, ui.hover.y) : null;
  if (hoverTerrain) {
    text(ctx, `${hoverTerrain.name}${hoverTerrain.cover ? ` · cover −${hoverTerrain.cover}%` : ''}${hoverTerrain.high ? ' · high ground' : ''}`,
      22, 700, 13.5, GOLD, 600);
  }
  ctx.restore();
  drawOverlay(ctx, state, ui);
}
