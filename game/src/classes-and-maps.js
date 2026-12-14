// classes-and-maps.js — every hero class, enemy kind, terrain rule and
// campaign map in Bannerfall Tactics. Pure data, no DOM.

export const COLS = 10, ROWS = 8;

export const TERRAIN = {
  '.': { name: 'Plain',  cost: 1, def: 0, avoid: 0,  heal: 0, rangeBonus: 0, passable: true },
  'F': { name: 'Forest', cost: 2, def: 2, avoid: 20, heal: 0, rangeBonus: 0, passable: true },
  'H': { name: 'Hill',   cost: 2, def: 1, avoid: 10, heal: 0, rangeBonus: 1, passable: true },
  '~': { name: 'River',  cost: 99, def: 0, avoid: 0, heal: 0, rangeBonus: 0, passable: false },
  '+': { name: 'Fort',   cost: 1, def: 3, avoid: 15, heal: 4, rangeBonus: 0, passable: true },
  'B': { name: 'Banner', cost: 1, def: 2, avoid: 10, heal: 0, rangeBonus: 0, passable: true },
};

export const HERO_CLASSES = {
  knight: { label: 'Knight', weapon: 'Blade', hp: 34, atk: 11, def: 6, spd: 5, mov: 4,
            minRange: 1, maxRange: 1, hit: 92, crit: 8, color: '#3b82f6', dark: '#1d4ed8',
            ability: { name: 'Shieldwall', cd: 3, desc: '+6 DEF & taunt foes for 1 turn' } },
  archer: { label: 'Archer', weapon: 'Longbow', hp: 24, atk: 10, def: 3, spd: 9, mov: 5,
            minRange: 2, maxRange: 3, hit: 90, crit: 18, color: '#22c55e', dark: '#15803d',
            ability: { name: 'Volley', cd: 3, desc: 'Hit every foe in range at 70% power' } },
  mage:   { label: 'Mage', weapon: 'Ember tome', hp: 22, atk: 13, def: 2, spd: 7, mov: 4,
            minRange: 1, maxRange: 2, hit: 88, crit: 12, color: '#a855f7', dark: '#7e22ce',
            ability: { name: 'Ember Nova', cd: 3, desc: 'AoE blast: target tile + neighbours' } },
  cleric: { label: 'Cleric', weapon: 'Sun staff', hp: 26, atk: 8, def: 4, spd: 6, mov: 5,
            minRange: 1, maxRange: 2, hit: 90, crit: 5, color: '#f59e0b', dark: '#b45309',
            ability: { name: 'Mend', cd: 2, desc: 'Heal an ally in range for 14 HP' } },
  lancer: { label: 'Lancer', weapon: 'War lance', hp: 28, atk: 12, def: 4, spd: 10, mov: 6,
            minRange: 1, maxRange: 1, hit: 90, crit: 15, color: '#06b6d4', dark: '#0e7490',
            ability: { name: 'Piercing Dash', cd: 3, desc: 'Dash 3 tiles, strike through a foe' } },
};

export const HERO_ROSTER = [
  { id: 'bram', name: 'Bram', cls: 'knight' },
  { id: 'wren', name: 'Wren', cls: 'archer' },
  { id: 'sol',  name: 'Sol',  cls: 'mage' },
  { id: 'mira', name: 'Mira', cls: 'cleric' },
  { id: 'kael', name: 'Kael', cls: 'lancer' },
];

export const ENEMY_KINDS = {
  brute:      { label: 'Brute',      hp: 30, atk: 11, def: 4, spd: 4, mov: 4, minRange: 1, maxRange: 1, hit: 85, crit: 6,  color: '#ef4444', dark: '#991b1b' },
  skirmisher: { label: 'Skirmisher', hp: 22, atk: 9,  def: 2, spd: 11, mov: 6, minRange: 1, maxRange: 1, hit: 92, crit: 16, color: '#f97316', dark: '#9a3412' },
  hexer:      { label: 'Hexer',      hp: 20, atk: 12, def: 1, spd: 7, mov: 4, minRange: 1, maxRange: 2, hit: 86, crit: 10, color: '#ec4899', dark: '#9d174d' },
  crossbow:   { label: 'Crossbow',   hp: 22, atk: 10, def: 3, spd: 6, mov: 4, minRange: 2, maxRange: 3, hit: 88, crit: 12, color: '#dc2626', dark: '#7f1d1d' },
  warden:     { label: 'Banner Warden', hp: 44, atk: 14, def: 7, spd: 6, mov: 3, minRange: 1, maxRange: 1, hit: 90, crit: 10, color: '#7f1d1d', dark: '#450a0a', boss: true },
};

export const MAPS = [
  {
    id: 'ford', name: 'Map 1 · Ember Ford', objective: 'Rout the raiders',
    brief: 'Raiders hold the ford. Forest and the fort blunt their blades.',
    rows: [
      '....FF....',
      '.FF....HH.',
      '....~~....',
      '.H..~~..F.',
      '....~~....',
      '.F..~~..+.',
      '....FF....',
      '..+....F..',
    ],
    heroes: [[1, 7], [3, 7], [2, 6], [0, 6], [4, 7]],
    enemies: [
      ['brute', 7, 1], ['skirmisher', 8, 3], ['hexer', 6, 0],
      ['brute', 8, 6], ['crossbow', 9, 2], ['skirmisher', 6, 5],
    ],
    gold: 120,
  },
  {
    id: 'banner', name: 'Map 2 · Seize the Banner', objective: 'Seize the banner tile (or rout)',
    brief: 'Plant a hero on the golden banner — or clear the hill entirely.',
    rows: [
      '....HH..B.',
      '.FF.HH....',
      '....FF..F.',
      '.~~....~~.',
      '.~~.+..~~.',
      '....FF....',
      '.H......H.',
      '...+..F...',
    ],
    heroes: [[1, 7], [3, 7], [2, 6], [0, 6], [4, 7]],
    enemies: [
      ['warden', 8, 1], ['brute', 7, 2], ['crossbow', 9, 3], ['hexer', 6, 1],
      ['skirmisher', 5, 4], ['brute', 8, 5], ['skirmisher', 3, 3],
    ],
    gold: 180,
  },
  {
    id: 'keep', name: 'Map 3 · The Ashen Keep', objective: 'Defeat the Banner Warden',
    brief: 'The Warden and his guard hold the keep. Forts heal — use them.',
    rows: [
      '+...HH...+',
      '.FF.HB.HF.',
      '....~~....',
      '.F..~~..F.',
      '....~~....',
      '.H..++..H.',
      '....FF....',
      '..+....+..',
    ],
    heroes: [[1, 7], [3, 7], [2, 6], [0, 6], [4, 7]],
    enemies: [
      ['warden', 5, 1], ['brute', 4, 1], ['brute', 7, 2], ['hexer', 8, 0],
      ['crossbow', 9, 3], ['skirmisher', 6, 4], ['hexer', 2, 2], ['skirmisher', 8, 6],
    ],
    gold: 260,
  },
];

export const SHOP = [
  { id: 'weapon', name: 'Sharpen weapons', desc: '+2 ATK to every hero', cost: 90 },
  { id: 'armor',  name: 'Reinforce armor', desc: '+2 DEF to every hero', cost: 90 },
  { id: 'vitality', name: 'Vitality tonic', desc: '+6 max HP, heal full', cost: 70 },
  { id: 'boots',  name: 'Scout boots', desc: '+1 MOV to every hero', cost: 110 },
  { id: 'revive', name: 'Revive a fallen hero', desc: 'Bring back one hero at half HP', cost: 100 },
];

export function dailySeed(date = new Date()) {
  return date.getUTCFullYear() * 372 + (date.getUTCMonth() + 1) * 31 + date.getUTCDate();
}
