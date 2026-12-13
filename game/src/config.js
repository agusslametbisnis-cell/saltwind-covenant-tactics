// Saltwind Covenant — class roster, terrain table and the three campaign maps.
// Every name, class and map here is original to this game.

export const COLS = 12;
export const ROWS = 9;

// Terrain codes used in the map strings below.
// cost: movement points to enter. cover: hit-chance penalty for shots at a unit standing here.
// blocks: stops line of sight. passable: a unit may stand here.
export const TERRAIN = {
  '.': { name: 'Salt flat', cost: 1, cover: 0, blocks: false, passable: true },
  ',': { name: 'Dune grass', cost: 1, cover: 10, blocks: false, passable: true },
  f: { name: 'Pine copse', cost: 2, cover: 25, blocks: false, passable: true },
  h: { name: 'Basalt rise', cost: 2, cover: 10, blocks: false, passable: true, high: true },
  w: { name: 'Tide channel', cost: 99, cover: 0, blocks: false, passable: false },
  r: { name: 'Broken ruin', cost: 99, cover: 0, blocks: true, passable: false },
  b: { name: 'Plank bridge', cost: 1, cover: 0, blocks: false, passable: true },
  s: { name: 'Shrine stones', cost: 2, cover: 30, blocks: false, passable: true },
};

// move: movement points per move action. range: [min, max] attack distance (Manhattan).
// dmg: base damage before armour. acc: base hit chance %. speed: initiative order.
export const CLASSES = {
  bladewarden: {
    title: 'Bladewarden', hp: 38, move: 4, range: [1, 1], dmg: 10, acc: 88, armour: 3, speed: 5,
    blurb: 'Armoured anchor. Shoves enemies out of cover and guards the line.',
    abilities: ['shieldBash', 'guard'],
  },
  longbow: {
    title: 'Longbow', hp: 25, move: 4, range: [2, 4], dmg: 9, acc: 82, armour: 0, speed: 7,
    blurb: 'Long reach, dead zone up close. Marks targets for the whole squad.',
    abilities: ['volley', 'mark'],
  },
  stormcaller: {
    title: 'Stormcaller', hp: 24, move: 4, range: [1, 3], dmg: 8, acc: 84, armour: 0, speed: 6,
    blurb: 'Lightning that arcs between clustered foes. Fragile, decisive.',
    abilities: ['chain', 'gale'],
  },
  medic: {
    title: 'Field Medic', hp: 27, move: 5, range: [1, 2], dmg: 5, acc: 80, armour: 1, speed: 8,
    blurb: 'Fast hands. Mends wounds, clears venom, raises a salt ward.',
    abilities: ['mend', 'ward'],
  },
  skirmisher: {
    title: 'Skirmisher', hp: 29, move: 6, range: [1, 1], dmg: 8, acc: 90, armour: 1, speed: 10,
    blurb: 'First to move, hard to pin. Venom and a flank bonus reward nerve.',
    abilities: ['dash', 'venom'],
  },
  raider: {
    title: 'Tide Raider', hp: 18, move: 5, range: [1, 1], dmg: 6, acc: 78, armour: 1, speed: 7,
    blurb: 'Fast raider with a hooked blade.', abilities: ['venom'],
  },
  crossbow: {
    title: 'Reef Crossbow', hp: 15, move: 4, range: [2, 4], dmg: 6, acc: 76, armour: 0, speed: 6,
    blurb: 'Patient shooter who loves high ground.', abilities: ['mark'],
  },
  brute: {
    title: 'Hull Brute', hp: 32, move: 3, range: [1, 1], dmg: 9, acc: 74, armour: 3, speed: 3,
    blurb: 'A walking bulkhead. Slamming shove included.', abilities: ['shieldBash'],
  },
  hexer: {
    title: 'Gloam Hexer', hp: 16, move: 4, range: [1, 3], dmg: 5, acc: 80, armour: 0, speed: 6,
    blurb: 'Curses and venom from the back rank.', abilities: ['hex', 'venom'],
  },
  captain: {
    title: 'Captain Vess', hp: 28, move: 5, range: [1, 2], dmg: 8, acc: 82, armour: 2, speed: 8,
    blurb: 'Raider captain. Rallies her crew; cut her down to break them.', abilities: ['rally', 'shieldBash'],
  },
  crystal: {
    title: 'Ward Crystal', hp: 14, move: 0, range: [0, 0], dmg: 0, acc: 0, armour: 1, speed: 0,
    blurb: 'Shatter both crystals to drop the ward.', abilities: [],
  },
};

export const ABILITIES = {
  shieldBash: { name: 'Shield Bash', key: '1', cooldown: 2, target: 'enemy', range: [1, 1],
    text: '5 dmg, shove 1 tile, 55% stun.' },
  guard: { name: 'Guard + Overwatch', key: '2', cooldown: 2, target: 'self', range: [0, 0],
    text: '+6 ward; strike first enemy that moves in range.' },
  volley: { name: 'Piercing Volley', key: '1', cooldown: 3, target: 'enemy', range: [2, 4],
    text: '6 dmg to target and neighbours. Never misses.' },
  mark: { name: 'Mark', key: '2', cooldown: 2, target: 'enemy', range: [1, 5],
    text: '+20% to be hit, +2 dmg taken, 2 rounds.' },
  chain: { name: 'Chain Lightning', key: '1', cooldown: 3, target: 'enemy', range: [1, 3],
    text: '7 dmg, arcs to 2 foes nearby (5, then 3).' },
  gale: { name: 'Gale Push', key: '2', cooldown: 2, target: 'enemy', range: [1, 3],
    text: '3 dmg, blast target 2 tiles away.' },
  mend: { name: 'Mend', key: '1', cooldown: 1, target: 'ally', range: [0, 3],
    text: 'Restore 13 HP to an ally (or yourself) within 3 tiles.' },
  ward: { name: 'Salt Ward', key: '2', cooldown: 3, target: 'ally', range: [0, 3],
    text: 'Cleanse venom/stun, +8 ward shield.' },
  dash: { name: 'Dash', key: '1', cooldown: 2, target: 'self', range: [0, 0],
    text: 'Gain a free move action this activation.' },
  venom: { name: 'Venom Strike', key: '2', cooldown: 2, target: 'enemy', range: [1, 1],
    text: '4 dmg + venom (3 dmg x2 activations).' },
  hex: { name: 'Hex', key: '1', cooldown: 2, target: 'enemy', range: [1, 3],
    text: '+20% to be hit, +2 dmg taken, 2 rounds.' },
  rally: { name: 'Rally', key: '1', cooldown: 3, target: 'self', range: [0, 0],
    text: 'All raiders gain +2 dmg and a 4-point ward shield.' },
};

// Squad deployment order; names are the five covenant members.
export const SQUAD = [
  { cls: 'skirmisher', name: 'Pell' },
  { cls: 'medic', name: 'Sister Wren' },
  { cls: 'longbow', name: 'Tomas' },
  { cls: 'stormcaller', name: 'Ilya' },
  { cls: 'bladewarden', name: 'Mara' },
];

export const MISSIONS = [
  {
    name: 'Mission 1 — The Salt Road Ambush',
    objective: 'Rout the raiders holding the salt road.',
    brief: 'Raiders have seized the causeway toll. Take the pines for cover, '
      + 'mark their crossbow, and do not let the brute reach Sister Wren. '
      + 'A killing blow grants momentum: +1 AP, once per activation.',
    map: [
      '....ff....h.',
      '..f....rr...',
      '....,,......',
      '.h..,ww....f',
      '....,wwb....',
      '..f.,ww...h.',
      '....,,..rr..',
      '.s....f.....',
      '....h....ff.',
    ],
    deploy: [[1, 4], [1, 6], [0, 3], [0, 5], [2, 4]],
    enemies: [
      { cls: 'raider', name: 'Raider', x: 8, y: 3 },
      { cls: 'raider', name: 'Raider', x: 9, y: 5 },
      { cls: 'crossbow', name: 'Crossbow', x: 10, y: 2 },
      { cls: 'brute', name: 'Brute', x: 8, y: 6 },
      { cls: 'hexer', name: 'Hexer', x: 10, y: 6 },
    ],
    win: 'rout',
  },
  {
    name: 'Mission 2 — Captain Vess at the Shrine',
    objective: 'Defeat Captain Vess — her crew will break without her.',
    brief: 'Vess holds the shrine stones with a full crew. Her rally makes them '
      + 'hit harder, so focus her down or shove her out of cover first.',
    map: [
      '..f....h..f.',
      '....rr......',
      '.h....ss..h.',
      '....f.ss....',
      '..,,....,,..',
      '.f..ww....f.',
      '....wwb..r..',
      '..h.ww......',
      '....f....h..',
    ],
    deploy: [[1, 4], [1, 6], [0, 3], [0, 5], [2, 4]],
    enemies: [
      { cls: 'captain', name: 'Captain Vess', x: 9, y: 3 },
      { cls: 'raider', name: 'Raider', x: 8, y: 2 },
      { cls: 'raider', name: 'Raider', x: 8, y: 5 },
      { cls: 'crossbow', name: 'Crossbow', x: 11, y: 1 },
      { cls: 'crossbow', name: 'Crossbow', x: 11, y: 6 },
      { cls: 'brute', name: 'Brute', x: 7, y: 4 },
      { cls: 'hexer', name: 'Hexer', x: 10, y: 4 },
    ],
    win: 'captain',
  },
  {
    name: 'Mission 3 — Shatter the Ward',
    objective: 'Shatter both ward crystals, then rout what remains.',
    brief: 'A gloam ward shields the raider camp. Crystals cannot move but soak '
      + 'hits — chain lightning and volleys crack them fast.',
    map: [
      '.h..f....f..',
      '....rr..h...',
      '..f.....,...',
      '.....ww...s.',
      '.s...wwb....',
      '.....ww...s.',
      '..h.....,.f.',
      '....rr......',
      '.f....h...f.',
    ],
    deploy: [[1, 4], [1, 6], [0, 3], [0, 5], [2, 4]],
    enemies: [
      { cls: 'crystal', name: 'Ward Crystal', x: 10, y: 3 },
      { cls: 'crystal', name: 'Ward Crystal', x: 10, y: 5 },
      { cls: 'captain', name: 'Captain Vess', x: 9, y: 4 },
      { cls: 'brute', name: 'Brute', x: 7, y: 4 },
      { cls: 'raider', name: 'Raider', x: 8, y: 2 },
      { cls: 'raider', name: 'Raider', x: 8, y: 6 },
      { cls: 'hexer', name: 'Hexer', x: 11, y: 4 },
      { cls: 'crossbow', name: 'Crossbow', x: 11, y: 1 },
    ],
    win: 'crystals',
  },
];

export const UPGRADES = [
  { id: 'vitality', name: 'Salt-cured rations', text: 'Whole squad +5 max HP and heal 5.' },
  { id: 'edge', name: 'Whetstone rite', text: 'Whole squad +1 damage on every attack.' },
  { id: 'boots', name: 'Tide-runner boots', text: 'Whole squad +1 movement.' },
  { id: 'focus', name: 'Gull-eye focus', text: 'Whole squad +6% hit chance.' },
];
