// logic.test.mjs — Bannerfall Tactics rules tests (Node, no framework).
// Run: node tests/logic.test.mjs
import assert from 'node:assert';
import { MAPS, dailySeed } from '../game/src/classes-and-maps.js';
import {
  startBattle, dailyBattle, alive, reachableTiles, pathTo, attackTilesFrom,
  threatTiles, forecast, resolveAttack, abilityTargets, useAbility,
  planEnemyTurn, checkBattleEnd, startHeroPhase, initiativeOrder, levelUps,
  makeRng, key,
} from '../game/src/tactics-logic.js';

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok -', name); }
  catch (e) { failed++; console.log('FAIL -', name, '-', e.message); }
}
const hero = (b, name) => b.units.find(u => u.name === name);
const foe = (b, i = 0) => alive(b, 'enemy')[i];

test('battle starts with 5 heroes and map enemies, nobody overlapping', () => {
  const b = startBattle(0, {});
  assert.equal(alive(b, 'hero').length, 5);
  assert.equal(alive(b, 'enemy').length, MAPS[0].enemies.length);
  const seen = new Set(b.units.map(u => key(u.x, u.y)));
  assert.equal(seen.size, b.units.length);
});
test('all 3 maps have 8 rows of 10 and valid spawns', () => {
  for (const m of MAPS) {
    assert.equal(m.rows.length, 8);
    for (const r of m.rows) assert.equal(r.length, 10);
    for (const [x, y] of m.heroes) assert.notEqual(m.rows[y][x], '~');
    for (const [, x, y] of m.enemies) assert.notEqual(m.rows[y][x], '~');
  }
});
test('movement respects MOV and terrain cost (forest costs 2)', () => {
  const b = startBattle(0, {});
  const bram = hero(b, 'Bram'); bram.x = 0; bram.y = 0; bram.mov = 2;
  const reach = reachableTiles(b, bram);
  assert.ok(reach.has('2,0'));            // two plains
  assert.ok(!reach.has('3,0'));           // beyond MOV
  bram.x = 3; bram.y = 0;                 // next to forest at 4,0
  const r2 = reachableTiles(b, bram);
  assert.equal(r2.get('4,0').cost, 2);    // forest entry costs 2
});
test('river is impassable and enemies block movement', () => {
  const b = startBattle(0, {});
  const kael = hero(b, 'Kael'); kael.x = 3; kael.y = 2; kael.mov = 6;
  const reach = reachableTiles(b, kael);
  assert.ok(!reach.has('4,2'));           // river tile
  const e = foe(b); e.x = 2; e.y = 2;
  assert.ok(!reachableTiles(b, kael).has('2,2'));
});
test('pathTo returns a contiguous path', () => {
  const b = startBattle(0, {});
  const kael = hero(b, 'Kael');
  const reach = reachableTiles(b, kael);
  const target = [...reach.values()].find(t => t.cost === 3);
  const path = pathTo(reach, target.x, target.y);
  assert.equal(path[0].x, kael.x);
  for (let i = 1; i < path.length; i++)
    assert.equal(Math.abs(path[i].x - path[i - 1].x) + Math.abs(path[i].y - path[i - 1].y), 1);
});
test('archer range is 2-3, hill extends it to 4', () => {
  const b = startBattle(0, {});
  const wren = hero(b, 'Wren'); wren.x = 0; wren.y = 7;
  let tiles = attackTilesFrom(b, wren);
  assert.ok(!tiles.some(t => t.x === 1 && t.y === 7));  // too close
  assert.ok(tiles.some(t => t.x === 3 && t.y === 7));
  assert.ok(!tiles.some(t => t.x === 4 && t.y === 7));
  wren.x = 1; wren.y = 3;                                // hill on map 1
  tiles = attackTilesFrom(b, wren);
  assert.ok(tiles.some(t => t.x === 5 && t.y === 3));    // range 4 from hill
});
test('threat tiles cover move+attack union', () => {
  const b = startBattle(0, {});
  const e = foe(b);
  const threat = threatTiles(b, e);
  assert.ok(threat.size > attackTilesFrom(b, e).length);
});
test('forecast: forest defender takes less damage and is harder to hit', () => {
  const b = startBattle(0, {});
  const bram = hero(b, 'Bram'); const e = foe(b);
  e.x = 5; e.y = 7; bram.x = 5; bram.y = 6;              // plain vs plain-ish
  const plain = forecast(b, bram, e);
  e.x = 4; e.y = 0; bram.x = 4; bram.y = 1;              // e in forest
  const forest = forecast(b, bram, e);
  assert.equal(forest.damage, plain.damage - 2);
  assert.ok(forest.hit < plain.hit);
  assert.equal(forest.terrainName, 'Forest');
});
test('forecast shows counter only when defender can reach attacker', () => {
  const b = startBattle(0, {});
  const wren = hero(b, 'Wren'); const e = foe(b);        // brute, melee
  wren.x = 0; wren.y = 0; e.x = 3; e.y = 0;
  assert.equal(forecast(b, wren, e).counter, null);
  const bram = hero(b, 'Bram'); bram.x = 2; bram.y = 0;
  assert.ok(forecast(b, bram, e).counter.damage >= 1);
});
test('resolveAttack with sure-hit rng deals forecast damage and counter', () => {
  const b = startBattle(0, {});
  const bram = hero(b, 'Bram'); const e = foe(b);
  bram.x = 0; bram.y = 0; e.x = 1; e.y = 0; e.hp = e.maxHp;
  const f = forecast(b, bram, e);
  const events = resolveAttack(b, bram, e, () => 0.01);
  assert.equal(e.hp, e.maxHp - f.damage * 2);            // rng 0.01 => crit x2
  assert.ok(events.some(ev => ev.type === 'crit'));
});
test('miss event explains terrain cover', () => {
  const b = startBattle(0, {});
  const bram = hero(b, 'Bram'); const e = foe(b);
  e.x = 4; e.y = 0; bram.x = 4; bram.y = 1;              // forest
  const events = resolveAttack(b, bram, e, () => 0.99);
  assert.equal(events[0].type, 'miss');
  assert.match(events[0].text, /Forest cover/);
});
test('killing blow marks dead and grants XP', () => {
  const b = startBattle(0, {});
  const bram = hero(b, 'Bram'); const e = foe(b);
  bram.x = 0; bram.y = 0; e.x = 1; e.y = 0; e.hp = 1;
  resolveAttack(b, bram, e, () => 0.5);
  assert.ok(e.dead); assert.ok(bram.xp >= 34);
});
test('Ember Nova hits target and neighbours, sets cooldown', () => {
  const b = startBattle(0, {});
  const sol = hero(b, 'Sol'); sol.x = 0; sol.y = 0;
  const [e1, e2] = alive(b, 'enemy');
  e1.x = 2; e1.y = 0; e2.x = 2; e2.y = 1;
  const hp1 = e1.hp, hp2 = e2.hp;
  const targets = abilityTargets(b, sol);
  assert.ok(targets.some(t => t.unit === e1));
  const events = useAbility(b, sol, targets.find(t => t.unit === e1), Math.random);
  assert.ok(e1.hp < hp1 && e2.hp < hp2);
  assert.equal(sol.cd, 3);
  assert.equal(abilityTargets(b, sol).length, 0);        // on cooldown
});
test('Mend heals capped, Shieldwall taunts, Volley hits all in range', () => {
  const b = startBattle(0, {});
  const mira = hero(b, 'Mira'), bram = hero(b, 'Bram'), wren = hero(b, 'Wren');
  bram.hp = bram.maxHp - 5; mira.x = bram.x + 1; mira.y = bram.y;
  const t = abilityTargets(b, mira).find(t => t.unit === bram);
  useAbility(b, mira, t, Math.random);
  assert.equal(bram.hp, bram.maxHp);
  useAbility(b, bram, { x: bram.x, y: bram.y }, Math.random);
  assert.equal(bram.shield, 6); assert.ok(bram.taunt);
  wren.x = 0; wren.y = 0;
  const foes = alive(b, 'enemy'); foes[0].x = 3; foes[0].y = 0; foes[1].x = 0; foes[1].y = 3;
  const before = foes.map(f => f.hp);
  useAbility(b, wren, { x: 3, y: 0 }, Math.random);
  assert.ok(foes[0].hp < before[0] && foes[1].hp < before[1]);
});
test('Piercing Dash damages and lands beside the foe', () => {
  const b = startBattle(0, {});
  const kael = hero(b, 'Kael'); const e = foe(b);
  kael.x = 0; kael.y = 0; e.x = 3; e.y = 0;
  const hp = e.hp;
  const t = abilityTargets(b, kael).find(t => t.unit === e);
  useAbility(b, kael, t, Math.random);
  assert.ok(e.hp < hp);
  assert.equal(Math.abs(kael.x - e.x) + Math.abs(kael.y - e.y), 1);
});
test('enemy AI attacks a weak hero in reach and respects taunt', () => {
  const b = startBattle(0, {});
  const e = foe(b); e.x = 5; e.y = 4;
  const sol = hero(b, 'Sol'); sol.x = 5; sol.y = 5; sol.hp = 3;
  const bram = hero(b, 'Bram'); bram.x = 4; bram.y = 4;
  let plan = planEnemyTurn(b, e);
  assert.equal(plan.target, sol);                        // focuses weak
  bram.taunt = true;
  plan = planEnemyTurn(b, e);
  assert.equal(plan.target, bram);                       // taunt overrides
});
test('enemy AI advances when nobody is in reach', () => {
  const b = startBattle(0, {});
  const e = foe(b); e.x = 9; e.y = 0;
  for (const h of alive(b, 'hero')) { h.x = 0; h.y = 7; }
  hero(b, 'Bram').x = 1;
  const plan = planEnemyTurn(b, e);
  assert.equal(plan.target, null);
  assert.ok(plan.moveTo.x < 9 || plan.moveTo.y > 0);
});
test('win by rout, win by seizing banner on map 2, lose when squad falls', () => {
  const b = startBattle(0, {});
  for (const e of alive(b, 'enemy')) { e.hp = 0; e.dead = true; }
  assert.deepEqual([checkBattleEnd(b).over, checkBattleEnd(b).won], [true, true]);
  const b2 = startBattle(1, {});
  const kael = hero(b2, 'Kael'); kael.x = 8; kael.y = 0; // banner tile
  assert.ok(checkBattleEnd(b2).won);
  const b3 = startBattle(0, {});
  for (const h of alive(b3, 'hero')) { h.hp = 0; h.dead = true; }
  assert.equal(checkBattleEnd(b3).won, false);
});
test('map 3 ends when the Warden falls even with guards alive', () => {
  const b = startBattle(2, {});
  const warden = alive(b, 'enemy').find(e => e.boss);
  warden.hp = 0; warden.dead = true;
  assert.ok(checkBattleEnd(b).won);
});
test('hero phase resets acted, ticks cooldown, fort heals', () => {
  const b = startBattle(0, {});
  const bram = hero(b, 'Bram');
  bram.acted = true; bram.cd = 2; bram.x = 8; bram.y = 5; // fort on map 1
  bram.hp = 10;
  startHeroPhase(b);
  assert.equal(bram.acted, false);
  assert.equal(bram.cd, 1);
  assert.equal(bram.hp, 14);
});
test('initiative order is speed-sorted', () => {
  const b = startBattle(0, {});
  const order = initiativeOrder(b);
  for (let i = 1; i < order.length; i++) assert.ok(order[i - 1].spd >= order[i].spd);
});
test('daily battle is deterministic for a seed and differs across seeds', () => {
  const a = dailyBattle(12345), c = dailyBattle(12345), d = dailyBattle(999);
  assert.deepEqual(a.map.rows, c.map.rows);
  assert.notDeepEqual(a.map.rows, d.map.rows);
  assert.equal(alive(a, 'hero').length, 5);
  assert.equal(dailySeed(new Date(Date.UTC(2026, 11, 14))), 2026 * 372 + 12 * 31 + 14);
});
test('levelUps consumes XP and boosts stats', () => {
  const b = startBattle(0, {});
  const wren = hero(b, 'Wren'); wren.xp = 210;
  const atk = wren.atk;
  const ups = levelUps([wren]);
  assert.equal(ups.length, 2);
  assert.equal(wren.level, 3);
  assert.equal(wren.atk, atk + 2);
});
test('campaign bonuses and permadeath state carry into battle', () => {
  const campaign = { bonuses: { atk: 2, hp: 6 },
    heroes: { kael: { level: 2, xp: 10, hp: 0, dead: true } } };
  const b = startBattle(1, campaign);
  assert.equal(hero(b, 'Bram').atk, 13);
  assert.ok(hero(b, 'Kael').dead);
  assert.equal(alive(b, 'hero').length, 4);
});
test('rng is deterministic', () => {
  const a = makeRng(7), c = makeRng(7);
  assert.deepEqual([a(), a(), a()], [c(), c(), c()]);
});

console.log(`\n${passed}/${passed + failed} tests passed`);
process.exit(failed ? 1 : 0);
