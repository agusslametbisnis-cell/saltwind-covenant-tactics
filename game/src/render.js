// Rendering: canvas board (bright, high contrast) + HTML panel builders.
// The board is drawn, never imaged: terrain glyphs, unit tokens, HP bars,
// status pips, reach/target highlights and shot effects are all vector.

import { BOARD_W, BOARD_H, STATUS_INFO } from "./config.js";
import { terrainChar, key } from "./board.js";
import { initiativeRail, activeUnit } from "./game.js";

export const TILE = 54;
export const BOARD_PX_W = BOARD_W * TILE;
export const BOARD_PX_H = BOARD_H * TILE;

const TILE_COLORS = {
  ".": ["#f7e8c3", "#f2ddae"],
  f: ["#b7e3a8", "#a5d995"],
  "^": ["#f4c97a", "#eebd63"],
  "#": ["#9aa3ad", "#8b95a1"],
  "~": ["#8fd0f2", "#79c2ec"],
};

function drawTerrain(ctx, state) {
  for (let y = 0; y < BOARD_H; y += 1) {
    for (let x = 0; x < BOARD_W; x += 1) {
      const ch = terrainChar(state.map, x, y);
      ctx.fillStyle = TILE_COLORS[ch][(x + y) % 2];
      ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
      ctx.strokeStyle = "rgba(90,64,20,0.18)";
      ctx.lineWidth = 1;
      ctx.strokeRect(x * TILE + 0.5, y * TILE + 0.5, TILE - 1, TILE - 1);
      const cx = x * TILE + TILE / 2;
      const cy = y * TILE + TILE / 2;
      if (ch === "f") {
        ctx.fillStyle = "#2e7d32";
        for (const [ox, oy, s] of [[-13, 8, 15], [11, 10, 13], [0, -6, 17]]) {
          ctx.beginPath();
          ctx.moveTo(cx + ox, cy + oy - s);
          ctx.lineTo(cx + ox - s * 0.62, cy + oy + s * 0.7);
          ctx.lineTo(cx + ox + s * 0.62, cy + oy + s * 0.7);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = "#5d4037";
        ctx.fillRect(cx - 2, cy + 12, 4, 7);
      } else if (ch === "^") {
        ctx.strokeStyle = "#9c6500";
        ctx.lineWidth = 4;
        ctx.lineCap = "round";
        for (const dy of [-8, 4]) {
          ctx.beginPath();
          ctx.moveTo(cx - 15, cy + dy + 8);
          ctx.lineTo(cx, cy + dy - 6);
          ctx.lineTo(cx + 15, cy + dy + 8);
          ctx.stroke();
        }
      } else if (ch === "#") {
        ctx.fillStyle = "#5f6a75";
        ctx.beginPath();
        ctx.moveTo(cx - 19, cy + 17);
        ctx.lineTo(cx - 7, cy - 16);
        ctx.lineTo(cx + 5, cy - 21);
        ctx.lineTo(cx + 19, cy + 17);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#7d8894";
        ctx.beginPath();
        ctx.moveTo(cx - 7, cy - 16);
        ctx.lineTo(cx + 5, cy - 21);
        ctx.lineTo(cx + 8, cy + 17);
        ctx.lineTo(cx - 2, cy + 17);
        ctx.closePath();
        ctx.fill();
      } else if (ch === "~") {
        ctx.strokeStyle = "rgba(255,255,255,0.85)";
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        for (const dy of [-9, 2, 13]) {
          ctx.beginPath();
          ctx.moveTo(cx - 17, cy + dy);
          ctx.quadraticCurveTo(cx - 6, cy + dy - 6, cx + 3, cy + dy);
          ctx.quadraticCurveTo(cx + 11, cy + dy + 5, cx + 18, cy + dy);
          ctx.stroke();
        }
      }
    }
  }
}

function drawHighlights(ctx, ui) {
  if (ui.reach) {
    ctx.fillStyle = "rgba(23,86,201,0.34)";
    ctx.strokeStyle = "rgba(23,86,201,0.75)";
    ctx.lineWidth = 2;
    for (const node of ui.reach.values()) {
      ctx.fillRect(node.x * TILE + 3, node.y * TILE + 3, TILE - 6, TILE - 6);
      ctx.strokeRect(node.x * TILE + 3, node.y * TILE + 3, TILE - 6, TILE - 6);
    }
  }
  if (ui.targets) {
    for (const t of ui.targets) {
      ctx.strokeStyle = t.faction === "enemy" ? "#c62828" : "#0e7c5b";
      ctx.lineWidth = 4;
      ctx.strokeRect(t.x * TILE + 3, t.y * TILE + 3, TILE - 6, TILE - 6);
    }
  }
  if (ui.cursor) {
    ctx.strokeStyle = "#111";
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 5]);
    ctx.strokeRect(ui.cursor.x * TILE + 1.5, ui.cursor.y * TILE + 1.5, TILE - 3, TILE - 3);
    ctx.setLineDash([]);
  }
  if (ui.hover) {
    ctx.strokeStyle = "rgba(17,17,17,0.55)";
    ctx.lineWidth = 2;
    ctx.strokeRect(ui.hover.x * TILE + 1, ui.hover.y * TILE + 1, TILE - 2, TILE - 2);
  }
}

function drawFx(ctx, state) {
  for (const fx of state.fx || []) {
    const [ax, ay] = fx.from;
    const [bx, by] = fx.to;
    ctx.strokeStyle = fx.type === "heal" ? "#0e7c5b"
      : fx.type === "chain" ? "#1756c9"
        : fx.hit ? "#c62828" : "#777";
    ctx.lineWidth = fx.type === "chain" ? 5 : 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(ax * TILE + TILE / 2, ay * TILE + TILE / 2);
    if (fx.type === "chain") {
      const mx = ((ax + bx) / 2) * TILE + TILE / 2;
      const my = ((ay + by) / 2) * TILE + TILE / 2 - 16;
      ctx.lineTo(mx, my);
    }
    ctx.lineTo(bx * TILE + TILE / 2, by * TILE + TILE / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(bx * TILE + TILE / 2, by * TILE + TILE / 2, 12, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function statusPips(unit) {
  const pips = [];
  if (unit.status.poison > 0) pips.push("poison");
  if (unit.status.stun > 0) pips.push("stun");
  if (unit.status.mark > 0) pips.push("mark");
  if (unit.status.taunt > 0) pips.push("taunt");
  if (unit.shield > 0) pips.push("shield");
  return pips;
}

function drawUnits(ctx, state, ui) {
  const active = activeUnit(state);
  for (const unit of state.units) {
    if (!unit.alive) continue;
    const cx = unit.x * TILE + TILE / 2;
    const cy = unit.y * TILE + TILE / 2;
    const isActive = active && unit.id === active.id;
    const isCrystal = unit.kind === "crystal";

    if (isActive) {
      ctx.strokeStyle = "#ff8f00";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.shadowColor = "rgba(0,0,0,0.35)";
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = unit.color;
    ctx.strokeStyle = unit.faction === "hero" ? "#fff" : "#2b0a12";
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (isCrystal) {
      ctx.moveTo(cx, cy - 21);
      ctx.lineTo(cx + 15, cy);
      ctx.lineTo(cx, cy + 21);
      ctx.lineTo(cx - 15, cy);
      ctx.closePath();
    } else if (unit.faction === "enemy") {
      ctx.rect(cx - 19, cy - 19, 38, 38);
    } else {
      ctx.arc(cx, cy, 20, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    ctx.fillStyle = "#fff";
    ctx.font = "900 19px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(unit.glyph, cx, cy + 1);

    // HP bar
    const bw = 44;
    const bx = cx - bw / 2;
    const by = cy + 20;
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(bx - 1, by - 1, bw + 2, 11);
    ctx.fillStyle = unit.hp / unit.maxHp > 0.45 ? "#43a047" : "#e53935";
    ctx.fillRect(bx, by, bw * Math.max(0, unit.hp / unit.maxHp), 9);
    if (unit.shield > 0) {
      ctx.fillStyle = "#64b5f6";
      ctx.fillRect(bx, by - 5, Math.min(bw, unit.shield * 3), 4);
    }
    ctx.fillStyle = "#fff";
    ctx.font = "900 8px system-ui, sans-serif";
    ctx.fillText(`${unit.hp}/${unit.maxHp}`, cx, by + 5);

    statusPips(unit).forEach((pip, i) => {
      const px = cx - 20 + i * 13;
      ctx.fillStyle = STATUS_INFO[pip].color;
      ctx.beginPath();
      ctx.arc(px, cy - 23, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = "900 7px system-ui, sans-serif";
      ctx.fillText(STATUS_INFO[pip].short[0], px, cy - 22.5);
    });

    if (ui.selectedId === unit.id) {
      ctx.strokeStyle = "#111";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(unit.x * TILE + 5, unit.y * TILE + 5, TILE - 10, TILE - 10);
      ctx.setLineDash([]);
    }
  }
}

export function drawBoard(canvas, state, ui) {
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, BOARD_PX_W, BOARD_PX_H);
  drawTerrain(ctx, state);
  drawHighlights(ctx, ui);
  drawUnits(ctx, state, ui);
  drawFx(ctx, state);
}

// ---------- HTML panel builders ----------

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;",
}[c]));

export function initiativeHtml(state, count = 8) {
  const rail = initiativeRail(state, count);
  return rail.map((entry, i) => {
    const u = entry.unit;
    const tag = entry.now ? '<span class="tag now">NOW</span>'
      : i === 1 ? '<span class="tag next">NEXT</span>' : "";
    return `<div class="init-row ${entry.now ? "is-now" : ""} ${u.faction}">
      <span class="init-glyph" style="background:${u.color}">${esc(u.glyph)}</span>
      <span class="init-name">${esc(u.name)}</span>
      <span class="init-hp">${u.hp}/${u.maxHp}</span>${tag}</div>`;
  }).join("");
}

export function unitHtml(unit, state) {
  if (!unit) return '<p class="muted">Select a unit to inspect it.</p>';
  const statuses = statusPips(unit).map((pip) => {
    const info = STATUS_INFO[pip];
    const extra = pip === "shield" ? ` ${unit.shield}` : "";
    return `<span class="status-chip" style="background:${info.color}" title="${esc(info.text)}">${info.short}${extra}</span>`;
  }).join(" ");
  const ability = unit.ability
    ? `<div class="unit-ability"><strong>${esc(unit.ability.name)}</strong>
       ${unit.cooldown > 0 ? `<span class="cd">cooldown ${unit.cooldown}</span>` : '<span class="ready">ready</span>'}
       <br>${esc(unit.ability.text)}</div>`
    : "";
  const terrain = state ? terrainChar(state.map, unit.x, unit.y) : ".";
  const terrainName = { ".": "Open ground", f: "Forest cover (-25% to be hit)", "^": "High ground (+10% to hit)", "#": "Rock", "~": "River" }[terrain];
  return `<div class="unit-head"><span class="init-glyph big" style="background:${unit.color}">${esc(unit.glyph)}</span>
    <div><strong>${esc(unit.name)}</strong> · ${esc(unit.title)}<br>
    <span class="muted">${esc(unit.weapon)} · ${esc(terrainName)}</span></div></div>
    <div class="unit-stats">
      <span>HP <strong>${unit.hp}/${unit.maxHp}</strong></span>
      <span>DMG <strong>${unit.damage + (unit.damageBonus || 0)}</strong></span>
      <span>MOVE <strong>${unit.move}</strong></span>
      <span>RANGE <strong>${unit.rangeMin}-${unit.rangeMax}</strong></span>
      <span>SPEED <strong>${unit.speed}</strong></span>
    </div>
    ${statuses ? `<div class="status-row">${statuses}</div>` : ""}
    ${ability}`;
}

export function forecastHtml(attacker, defender, fc, label) {
  if (!attacker || !defender || !fc) {
    return '<p class="muted">Hover or move the cursor onto an enemy to see the forecast: hit %, expected damage, and every modifier by name.</p>';
  }
  const mods = fc.modifiers.map((m) => {
    const sign = m.value > 0 ? `+${m.value}` : `${m.value}`;
    const cls = m.value > 0 ? "mod-up" : m.value < 0 ? "mod-down" : "mod-flat";
    return `<div class="mod-row"><span>${esc(m.name)}</span><span class="${cls}">${m.value === 0 ? "—" : `${sign}%`}</span></div>`;
  }).join("");
  const kills = fc.kills ? '<span class="kills-badge">KILLS on hit</span>' : "";
  const shield = fc.shieldAbsorbed
    ? `<div class="mod-row"><span>Shield absorbs</span><span>${fc.shieldAbsorbed}</span></div>` : "";
  return `<div class="forecast-head"><strong>${esc(attacker.name)}</strong> → <strong>${esc(defender.name)}</strong>
    <span class="muted">${esc(label || attacker.weapon)}</span> ${kills}</div>
    <div class="forecast-big"><span class="hit-pct">${fc.hit}%</span> hit ·
      <strong>${fc.damage}</strong> dmg · expected <strong>${fc.expected}</strong></div>
    ${mods}${shield}`;
}

export function logHtml(state, count = 9) {
  return state.log.slice(-count).map(
    (entry) => `<div class="log-line log-${entry.kind}">${esc(entry.text)}</div>`,
  ).join("");
}

export { esc, key };
