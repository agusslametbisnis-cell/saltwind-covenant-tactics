// Cinder Oath Tactics — static design data.
// Every number that shapes a battle lives here so the engine, the AI,
// the renderer and the simulation tests all read the same truth.

export const BOARD_W = 12;
export const BOARD_H = 9;

export const TERRAIN = {
  ".": { id: "plain", name: "Open ground", moveCost: 1, passable: true, blocksLos: false, cover: 0, high: false },
  f: { id: "forest", name: "Forest cover", moveCost: 1, passable: true, blocksLos: false, cover: 25, high: false },
  "^": { id: "hill", name: "High ground", moveCost: 2, passable: true, blocksLos: false, cover: 0, high: true },
  "#": { id: "rock", name: "Rock spire", moveCost: Infinity, passable: false, blocksLos: true, cover: 0, high: false },
  "~": { id: "river", name: "River", moveCost: Infinity, passable: false, blocksLos: false, cover: 0, high: false },
};

export const HERO_CLASSES = {
  knight: {
    id: "knight", name: "Knight", heroName: "Ser Branna", glyph: "K",
    color: "#d9481f", hp: 38, damage: 12, move: 4, speed: 7,
    rangeMin: 1, rangeMax: 1, weapon: "Oathblade",
    ability: { id: "cleave", name: "Cleave", key: "2", cooldown: 2,
      text: "Hit every adjacent enemy for 75% damage." },
    blurb: "Melee anchor. Cleave punishes enemies that bunch up.",
  },
  medic: {
    id: "medic", name: "Medic", heroName: "Wren", glyph: "+",
    color: "#0e7c5b", hp: 30, damage: 8, move: 4, speed: 9,
    rangeMin: 1, rangeMax: 3, weapon: "Sun Lance",
    ability: { id: "mend", name: "Mend", key: "2", cooldown: 2,
      text: "Heal an ally within 3 for 14; cleanse status." },
    blurb: "Healer with a ranged lance. Mend also cleanses status.",
  },
  archer: {
    id: "archer", name: "Archer", heroName: "Tamsin", glyph: "A",
    color: "#7a4fd0", hp: 28, damage: 11, move: 4, speed: 10,
    rangeMin: 2, rangeMax: 4, weapon: "Longbow",
    ability: { id: "piercing", name: "Piercing Shot", key: "2", cooldown: 2,
      text: "Range 2-4; ignores cover, marks target." },
    blurb: "Long range 2-4. Cannot shoot adjacent enemies.",
  },
  mage: {
    id: "mage", name: "Mage", heroName: "Ivo", glyph: "M",
    color: "#1756c9", hp: 27, damage: 10, move: 3, speed: 6,
    rangeMin: 1, rangeMax: 3, weapon: "Ember Bolt",
    ability: { id: "chain", name: "Chain Lightning", key: "2", cooldown: 3,
      text: "Zap range 3; arcs to nearest enemy within 2 (60%)." },
    blurb: "Chain lightning melts clustered raiders and crystals.",
  },
  tank: {
    id: "tank", name: "Tank", heroName: "Boro", glyph: "T",
    color: "#8a5a12", hp: 50, damage: 9, move: 3, speed: 5,
    rangeMin: 1, rangeMax: 1, weapon: "Tower Maul",
    ability: { id: "bulwark", name: "Bulwark", key: "2", cooldown: 3,
      text: "+12 shield, adjacent allies +8, taunt." },
    blurb: "Slow wall of hit points. Bulwark shields the line.",
  },
};

export const ENEMY_TYPES = {
  raider: {
    id: "raider", name: "Raider", glyph: "r", color: "#5b2333",
    hp: 16, damage: 6, move: 4, speed: 8, rangeMin: 1, rangeMax: 1,
    weapon: "Rusty axe", blurb: "Fast melee skirmisher.",
  },
  crossbow: {
    id: "crossbow", name: "Crossbow", glyph: "x", color: "#6d3b8a",
    hp: 14, damage: 7, move: 3, speed: 7, rangeMin: 2, rangeMax: 4,
    weapon: "Crossbow", blurb: "Shoots from range 2-4; helpless adjacent.",
  },
  brute: {
    id: "brute", name: "Brute", glyph: "B", color: "#7a2d12",
    hp: 30, damage: 9, move: 3, speed: 4, rangeMin: 1, rangeMax: 1,
    weapon: "Tree trunk", blurb: "Huge hits can stun (35% on hit).",
  },
  hexer: {
    id: "hexer", name: "Hexer", glyph: "h", color: "#0f5e63",
    hp: 15, damage: 5, move: 3, speed: 8, rangeMin: 1, rangeMax: 3,
    weapon: "Hex bolt", blurb: "Poisons on hit: 3 damage at activation start.",
  },
  boss: {
    id: "boss", name: "Warlord Vex", glyph: "V", color: "#a1122a",
    hp: 50, damage: 10, move: 3, speed: 6, rangeMin: 1, rangeMax: 1,
    weapon: "Cinder greatsword",
    blurb: "Slams every adjacent hero when two or more crowd him.",
  },
  crystal: {
    id: "crystal", name: "Ward Crystal", glyph: "◆", color: "#c2187a",
    hp: 26, damage: 0, move: 0, speed: 0, rangeMin: 0, rangeMax: 0,
    weapon: "—", blurb: "Immobile objective. Destroy both, then rout.",
  },
};

export const STATUS_INFO = {
  poison: { name: "Poison", short: "PSN", color: "#2e9e44",
    text: "Takes 3 damage when its activation starts." },
  stun: { name: "Stun", short: "STN", color: "#d9a400",
    text: "Skips its next activation." },
  shield: { name: "Shield", short: "SHD", color: "#2f7fd0",
    text: "Absorbs damage before hit points." },
  mark: { name: "Marked", short: "MRK", color: "#c2187a",
    text: "Attackers gain +15% hit chance against it." },
  taunt: { name: "Taunting", short: "TNT", color: "#8a5a12",
    text: "Enemies prefer to attack this unit." },
};

export const UPGRADES = [
  { id: "vigor", name: "Vigor Oath", text: "Every hero +6 max HP and heal 12." },
  { id: "edge", name: "Keen Edge", text: "Every hero +2 weapon damage." },
  { id: "stride", name: "Swift Stride", text: "Every hero +1 movement." },
  { id: "focus", name: "Hawk Focus", text: "Every hero +8% hit chance." },
];

export const MISSIONS = [
  {
    id: "ford", name: "Mission 1 — The Broken Ford",
    objectiveType: "rout",
    objective: "Rout the raiding party: defeat every enemy.",
    brief: "Raiders hold the ford. Use forest cover (-25% to be hit) " +
      "and the hill (+10% to hit). A killing blow grants Momentum: +1 AP, once per activation.",
    map: [
      "....f...#...",
      "..f....f....",
      ".....~~..f..",
      ".^...~~.....",
      ".....~~..#..",
      "..f..~~.....",
      ".....~~..f..",
      ".#...~~.....",
      "....f....^..",
    ],
    heroSpawns: [[1, 1], [0, 3], [1, 5], [0, 6], [2, 4]],
    enemies: [
      ["raider", 8, 1], ["raider", 9, 4], ["raider", 7, 6],
      ["crossbow", 10, 2], ["crossbow", 10, 6], ["hexer", 9, 7],
    ],
  },
  {
    id: "warlord", name: "Mission 2 — Warlord Vex",
    objectiveType: "boss",
    objective: "Defeat Warlord Vex. His warband flees when he falls.",
    brief: "Vex slams every adjacent hero if two or more crowd him. " +
      "Mark him with a Piercing Shot, chain his guards, and keep the medic in range.",
    map: [
      "..f....#....",
      ".....f......",
      ".#....^^..f.",
      "....f.^^....",
      "..f.........",
      "......#..f..",
      ".^....f.....",
      "....#.......",
      "..f.....f...",
    ],
    heroSpawns: [[1, 2], [0, 4], [1, 6], [0, 7], [2, 4]],
    enemies: [
      ["boss", 9, 4], ["brute", 8, 2], ["raider", 8, 6],
      ["raider", 7, 4], ["crossbow", 10, 1], ["hexer", 10, 7],
    ],
  },
  {
    id: "crystals", name: "Mission 3 — The Ward Crystals",
    objectiveType: "crystals",
    objective: "Destroy both Ward Crystals, then rout the remaining warband.",
    brief: "The crystals anchor Vex's ward. They cannot move or fight, " +
      "but his veterans will defend them to the last.",
    map: [
      "....#...f...",
      ".f......#...",
      ".....f......",
      "..#.....^...",
      "....~~......",
      ".^..~~...f..",
      "....~~..#...",
      "..f.........",
      ".....f...#..",
    ],
    heroSpawns: [[1, 1], [0, 4], [1, 6], [0, 7], [2, 4]],
    enemies: [
      ["crystal", 10, 1], ["crystal", 10, 7],
      ["brute", 8, 4], ["raider", 7, 2], ["raider", 7, 6],
      ["crossbow", 9, 4], ["hexer", 8, 7],
    ],
  },
];

export const RULES_TEXT = [
  "2 AP per activation: move, attack, or ability each cost 1 AP.",
  "Initiative is by speed; the NOW / NEXT rail shows the order.",
  "Forest cover: -25% hit chance. High ground: +10%. Marked: +15%.",
  "Rock spires block line of sight. Rivers and rocks are impassable.",
  "Killing blow = Momentum: +1 AP, once per activation.",
  "Forecasts always name every modifier before you commit.",
];
