// tactics-logic.js — pure rules for Bannerfall Tactics: movement flood-fill,
// attack ranges, forecast combat, abilities, enemy AI planning, win/lose.
// No DOM here: the browser game and the Node tests import the same rules.

import { COLS, ROWS, TERRAIN, HERO_CLASSES, HERO_ROSTER, ENEMY_KINDS, MAPS } from './classes-and-maps.js';

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
export const key = (x, y) => x + ',' + y;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const terrainAt = (map, x, y) => TERRAIN[map.rows[y][x]];

let uid = 0;
export function makeHero(rosterEntry, x, y, bonuses = {}, saved = {}) {
  const c = HERO_CLASSES[rosterEntry.cls];
  const level = saved.level || 1;
  const maxHp = c.hp + (bonuses.hp || 0) + (level - 1) * 3;
  return {
    uid: 'u' + (++uid), id: rosterEntry.id, name: rosterEntry.name, cls: rosterEntry.cls,
    label: c.label, weapon: c.weapon, side: 'hero', x, y,
    maxHp, hp: saved.hp != null ? Math.min(saved.hp, maxHp) : maxHp,
    atk: c.atk + (bonuses.atk || 0) + (level - 1), def: c.def + (bonuses.def || 0),
    spd: c.spd, mov: c.mov + (bonuses.mov || 0),
    minRange: c.minRange, maxRange: c.maxRange, hit: c.hit, crit: c.crit,
    color: c.color, dark: c.dark, ability: c.ability, cd: 0,
    level, xp: saved.xp || 0, acted: false, moved: false, shield: 0, taunt: false,
    dead: !!saved.dead,
  };
}
export function makeEnemy(kind, x, y, scale = 0) {
  const c = ENEMY_KINDS[kind];
  return {
    uid: 'u' + (++uid), id: kind + uid, name: c.label, cls: kind, label: c.label,
    weapon: c.label, side: 'enemy', x, y,
    maxHp: c.hp + scale * 4, hp: c.hp + scale * 4,
    atk: c.atk + scale, def: c.def + Math.floor(scale / 2), spd: c.spd, mov: c.mov,
    minRange: c.minRange, maxRange: c.maxRange, hit: c.hit, crit: c.crit,
    color: c.color, dark: c.dark, ability: null, cd: 0, level: 1 + scale, xp: 0,
    acted: false, moved: false, shield: 0, taunt: false, dead: false, boss: !!c.boss,
  };
}

export function startBattle(mapIndex, campaign = {}) {
  const map = MAPS[mapIndex];
  const heroes = HERO_ROSTER.map((r, i) =>
    makeHero(r, map.heroes[i][0], map.heroes[i][1], campaign.bonuses, (campaign.heroes || {})[r.id]));
  const enemies = map.enemies.map(([kind, x, y]) => makeEnemy(kind, x, y, mapIndex));
  return { map, mapIndex, units: [...heroes, ...enemies], turn: 1, phase: 'hero', log: [] };
}

export function dailyBattle(seed) {
  const rng = makeRng(seed);
  const rows = [];
  for (let y = 0; y < ROWS; y++) {
    let row = '';
    for (let x = 0; x < COLS; x++) {
      const r = rng();
      row += y >= 6 ? '.' : r < 0.14 ? 'F' : r < 0.2 ? 'H' : r < 0.24 ? '~' : r < 0.27 ? '+' : '.';
    }
    rows.push(row);
  }
  const kinds = ['brute', 'skirmisher', 'hexer', 'crossbow'];
  const enemies = [];
  const used = new Set();
  while (enemies.length < 7) {
    const x = Math.floor(rng() * COLS), y = Math.floor(rng() * 4);
    if (used.has(key(x, y)) || rows[y][x] === '~') continue;
    used.add(key(x, y));
    enemies.push([kinds[Math.floor(rng() * kinds.length)], x, y]);
  }
  const map = { id: 'daily', name: 'Daily Skirmish', objective: 'Rout the daily force',
    brief: 'Seeded map — the same for everyone today.', rows,
    heroes: MAPS[0].heroes, enemies, gold: 150 };
  const heroes = HERO_ROSTER.map((r, i) => makeHero(r, map.heroes[i][0], map.heroes[i][1]));
  return { map, mapIndex: -1, units: [...heroes, ...enemies.map(([k, x, y]) => makeEnemy(k, x, y, 1))],
           turn: 1, phase: 'hero', log: [] };
}

export const alive = (battle, side) =>
  battle.units.filter(u => !u.dead && u.hp > 0 && (!side || u.side === side));
export const unitAt = (battle, x, y) =>
  battle.units.find(u => !u.dead && u.hp > 0 && u.x === x && u.y === y);

export function effectiveMaxRange(battle, unit) {
  const t = terrainAt(battle.map, unit.x, unit.y);
  return unit.maxRange + (unit.maxRange > 1 ? t.rangeBonus : 0);
}

// Dijkstra over terrain costs; occupied tiles block, allies can be passed.
export function reachableTiles(battle, unit) {
  const best = new Map([[key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, from: null }]]);
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const t = terrainAt(battle.map, x, y);
      if (!t.passable) continue;
      const occ = unitAt(battle, x, y);
      if (occ && occ.side !== unit.side) continue;
      const cost = cur.cost + t.cost;
      if (cost > unit.mov) continue;
      const k = key(x, y);
      if (!best.has(k) || best.get(k).cost > cost) {
        best.set(k, { x, y, cost, from: key(cur.x, cur.y) });
        queue.push({ x, y, cost });
      }
    }
  }
  for (const [k, v] of best) {
    const occ = unitAt(battle, v.x, v.y);
    if (occ && occ !== unit) best.delete(k);
  }
  return best;
}

export function pathTo(reachable, x, y) {
  const path = [];
  let k = key(x, y);
  while (k && reachable.has(k)) {
    const node = reachable.get(k);
    path.unshift({ x: node.x, y: node.y });
    k = node.from;
  }
  return path;
}

// Tiles a unit could strike from a given tile (its own tile by default).
export function attackTilesFrom(battle, unit, fx = unit.x, fy = unit.y) {
  const t = terrainAt(battle.map, fx, fy);
  const maxR = unit.maxRange + (unit.maxRange > 1 ? t.rangeBonus : 0);
  const tiles = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = Math.abs(x - fx) + Math.abs(y - fy);
    if (d >= unit.minRange && d <= maxR) tiles.push({ x, y });
  }
  return tiles;
}

// Union of attack tiles from every reachable tile: the red danger overlay.
export function threatTiles(battle, unit) {
  const seen = new Map();
  for (const tile of reachableTiles(battle, unit).values())
    for (const a of attackTilesFrom(battle, unit, tile.x, tile.y)) seen.set(key(a.x, a.y), a);
  return seen;
}

export function forecast(battle, attacker, defender) {
  const dt = terrainAt(battle.map, defender.x, defender.y);
  const damage = Math.max(1, attacker.atk - defender.def - dt.def - (defender.shield || 0));
  const hit = Math.max(35, Math.min(100, attacker.hit - dt.avoid + (attacker.spd - defender.spd) * 2));
  const crit = Math.max(0, attacker.crit + Math.floor((attacker.spd - defender.spd) / 2));
  const d = dist(attacker, defender);
  const canCounter = d >= defender.minRange && d <= effectiveMaxRange(battle, defender);
  let counter = null;
  if (canCounter) {
    const at = terrainAt(battle.map, attacker.x, attacker.y);
    counter = {
      damage: Math.max(1, defender.atk - attacker.def - at.def - (attacker.shield || 0)),
      hit: Math.max(35, Math.min(100, defender.hit - at.avoid)),
    };
  }
  return { damage, hit, crit, counter, terrainName: dt.name, terrainDef: dt.def, avoid: dt.avoid,
           kills: damage >= defender.hp };
}

export function resolveAttack(battle, attacker, defender, rng) {
  const f = forecast(battle, attacker, defender);
  const events = [];
  const strike = (a, d, fc) => {
    if (rng() * 100 >= fc.hit) {
      events.push({ type: 'miss', from: a, to: d,
        text: `${a.name} missed ${d.name} — ${fc.avoid ? terrainAt(battle.map, d.x, d.y).name + ' cover (' + fc.avoid + '% avoid)' : 'it slipped aside'}` });
      return;
    }
    const crit = rng() * 100 < fc.crit;
    const dmg = crit ? fc.damage * 2 : fc.damage;
    d.hp = Math.max(0, d.hp - dmg);
    events.push({ type: crit ? 'crit' : 'hit', from: a, to: d, dmg,
      text: `${a.name} ${crit ? 'CRITS' : 'hits'} ${d.name} for ${dmg}${d.hp === 0 ? ' — down!' : ''}` });
    if (d.hp === 0) { d.dead = true; a.xp += 34; }
    else a.xp += 14;
  };
  strike(attacker, defender, f);
  if (!defender.dead && f.counter) {
    const cf = { damage: f.counter.damage, hit: f.counter.hit, crit: defender.crit, avoid: terrainAt(battle.map, attacker.x, attacker.y).avoid };
    strike(defender, attacker, cf);
  }
  return events;
}

export function abilityTargets(battle, unit) {
  if (!unit.ability || unit.cd > 0) return [];
  const foes = alive(battle, unit.side === 'hero' ? 'enemy' : 'hero');
  const allies = alive(battle, unit.side);
  switch (unit.cls) {
    case 'knight': return [{ x: unit.x, y: unit.y, self: true }];
    case 'archer': return foes.filter(f => dist(unit, f) <= effectiveMaxRange(battle, unit) + 1)
                            .map(f => ({ x: f.x, y: f.y, unit: f }));
    case 'mage': return foes.filter(f => dist(unit, f) <= 3).map(f => ({ x: f.x, y: f.y, unit: f }));
    case 'cleric': return allies.filter(a => a.hp < a.maxHp && dist(unit, a) <= 3)
                                .map(a => ({ x: a.x, y: a.y, unit: a }));
    case 'lancer': return foes.filter(f => dist(unit, f) <= 4).map(f => ({ x: f.x, y: f.y, unit: f }));
    default: return [];
  }
}

export function useAbility(battle, unit, target, rng) {
  const events = [];
  unit.cd = unit.ability.cd;
  if (unit.cls === 'knight') {
    unit.shield = 6; unit.taunt = true;
    events.push({ type: 'buff', to: unit, text: `${unit.name} raises Shieldwall (+6 DEF, taunting)` });
  } else if (unit.cls === 'archer') {
    for (const t of abilityTargets(battle, { ...unit, cd: 0 })) {
      const dmg = Math.max(1, Math.round((unit.atk * 0.7) - t.unit.def));
      t.unit.hp = Math.max(0, t.unit.hp - dmg);
      if (t.unit.hp === 0) t.unit.dead = true;
      events.push({ type: 'hit', from: unit, to: t.unit, dmg, text: `Volley hits ${t.unit.name} for ${dmg}` });
    }
  } else if (unit.cls === 'mage') {
    const blast = [{ x: target.x, y: target.y }, { x: target.x + 1, y: target.y },
      { x: target.x - 1, y: target.y }, { x: target.x, y: target.y + 1 }, { x: target.x, y: target.y - 1 }];
    for (const b of blast) {
      const victim = unitAt(battle, b.x, b.y);
      if (!victim || victim.side === unit.side) continue;
      const dmg = Math.max(1, unit.atk + 2 - victim.def);
      victim.hp = Math.max(0, victim.hp - dmg);
      if (victim.hp === 0) victim.dead = true;
      events.push({ type: 'aoe', from: unit, to: victim, dmg, text: `Ember Nova burns ${victim.name} for ${dmg}` });
    }
    events.blastTiles = blast.filter(b => inBounds(b.x, b.y));
  } else if (unit.cls === 'cleric') {
    const healed = Math.min(14, target.unit.maxHp - target.unit.hp);
    target.unit.hp += healed;
    events.push({ type: 'heal', to: target.unit, dmg: healed, text: `${unit.name} mends ${target.unit.name} +${healed} HP` });
  } else if (unit.cls === 'lancer') {
    const foe = target.unit;
    const dmg = Math.max(1, unit.atk + 3 - foe.def);
    foe.hp = Math.max(0, foe.hp - dmg);
    if (foe.hp === 0) foe.dead = true;
    // Land beside the foe if a free tile exists.
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = foe.x + dx, y = foe.y + dy;
      if (inBounds(x, y) && terrainAt(battle.map, x, y).passable && !unitAt(battle, x, y)) {
        unit.x = x; unit.y = y; break;
      }
    }
    events.push({ type: 'hit', from: unit, to: foe, dmg, text: `${unit.name} dashes through ${foe.name} for ${dmg}` });
  }
  unit.xp += 12;
  return events;
}

// Enemy AI: pick a destination + target. Focuses weak heroes, respects
// taunt, prefers defensive terrain, ranged units avoid standing adjacent.
export function planEnemyTurn(battle, enemy) {
  const heroes = alive(battle, 'hero');
  if (!heroes.length) return null;
  const taunter = heroes.find(h => h.taunt);
  const reach = reachableTiles(battle, enemy);
  let best = null;
  for (const tile of reach.values()) {
    const t = terrainAt(battle.map, tile.x, tile.y);
    const maxR = enemy.maxRange + (enemy.maxRange > 1 ? t.rangeBonus : 0);
    for (const hero of heroes) {
      const d = Math.abs(hero.x - tile.x) + Math.abs(hero.y - tile.y);
      if (d < enemy.minRange || d > maxR) continue;
      if (taunter && hero !== taunter) continue;
      const probe = { ...enemy, x: tile.x, y: tile.y };
      const f = forecast(battle, probe, hero);
      let score = f.damage * (f.hit / 100) + (f.kills ? 40 : 0)
        + (1 - hero.hp / hero.maxHp) * 14 + t.def * 1.5 + t.avoid * 0.05
        - (f.counter ? f.counter.damage * 0.45 : 0);
      if (enemy.maxRange > 1 && d === 1) score -= 6;
      if (!best || score > best.score) best = { score, moveTo: tile, target: hero };
    }
  }
  if (best) return best;
  // No attack reachable: advance toward the nearest hero, favouring cover.
  let advance = null;
  for (const tile of reach.values()) {
    const nearest = Math.min(...heroes.map(h => Math.abs(h.x - tile.x) + Math.abs(h.y - tile.y)));
    const t = terrainAt(battle.map, tile.x, tile.y);
    const score = -nearest * 3 + t.def + t.avoid * 0.04;
    if (!advance || score > advance.score) advance = { score, moveTo: tile, target: null };
  }
  return advance;
}

export function checkBattleEnd(battle) {
  const heroes = alive(battle, 'hero'), enemies = alive(battle, 'enemy');
  if (!heroes.length) return { over: true, won: false, reason: 'The squad has fallen.' };
  const bannerHero = heroes.find(h => battle.map.rows[h.y][h.x] === 'B');
  if (bannerHero && battle.mapIndex === 1)
    return { over: true, won: true, reason: `${bannerHero.name} seized the banner!` };
  if (!enemies.length) return { over: true, won: true, reason: 'Enemy force routed!' };
  if (battle.mapIndex === 2 && !enemies.some(e => e.boss))
    return { over: true, won: true, reason: 'The Banner Warden has fallen!' };
  return { over: false };
}

export function startHeroPhase(battle) {
  battle.phase = 'hero';
  for (const u of alive(battle)) {
    u.acted = false; u.moved = false;
    if (u.cd > 0) u.cd--;
    if (u.side === 'hero') { u.shield = 0; u.taunt = false; }
    const heal = terrainAt(battle.map, u.x, u.y).heal;
    if (heal && u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + heal);
  }
}

export function initiativeOrder(battle) {
  return alive(battle).slice().sort((a, b) => b.spd - a.spd || a.name.localeCompare(b.name));
}

export function levelUps(heroes) {
  const ups = [];
  for (const h of heroes) {
    while (h.xp >= 100) {
      h.xp -= 100; h.level++; h.maxHp += 3; h.hp = Math.min(h.maxHp, h.hp + 6); h.atk += 1;
      ups.push(`${h.name} reached level ${h.level}!`);
    }
  }
  return ups;
}
