// main.js — Bannerfall Tactics game state, input, enemy-phase sequencing,
// campaign/shop flow, WebAudio SFX and deterministic screenshot staging.

import { MAPS, SHOP, HERO_ROSTER, dailySeed } from './classes-and-maps.js';
import {
  startBattle, dailyBattle, alive, unitAt, reachableTiles, pathTo, attackTilesFrom,
  forecast, resolveAttack, abilityTargets, useAbility, planEnemyTurn, checkBattleEnd,
  startHeroPhase, levelUps, makeHero, dist, key,
} from './tactics-logic.js';
import { drawBattle, drawMenu, drawCampaign, drawVictory, TILE, BX, BY, tileCenter } from './render-board.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const S = {
  screen: 'menu', battle: null, selected: null, hoverUnit: null, cursor: { x: 1, y: 6 },
  moveTiles: null, attackTiles: null, abilityTiles: null, blastTiles: null, path: null,
  forecast: null, forecastTarget: null, hint: '', phase: 'hero', enemyActor: null,
  buttons: [], floaters: [], overlay: null, result: null, muted: false,
  campaign: loadCampaign(), daily: false, saveNote: '', menuHeroes: [], squadCards: [],
};
S.menuHeroes = HERO_ROSTER.map((r, i) => makeHero(r, i, 0));
S.saveNote = S.campaign.mapIndex > 0
  ? `Campaign saved: next is ${MAPS[Math.min(S.campaign.mapIndex, 2)].name} · ${S.campaign.gold} gold`
  : 'New campaign: 3 maps, shop between battles, permadeath toggle below.';

function loadCampaign() {
  const fresh = { mapIndex: 0, gold: 60, bonuses: {}, heroes: {}, permadeath: true, dailyBest: 0 };
  try {
    const raw = localStorage.getItem('bannerfall-campaign');
    return raw ? { ...fresh, ...JSON.parse(raw) } : fresh;
  } catch { return fresh; }
}
function saveCampaign() {
  try { localStorage.setItem('bannerfall-campaign', JSON.stringify(S.campaign)); } catch {}
}

// --- WebAudio SFX (synthesized, no assets) ---
let audio = null;
function beep(freq, dur = 0.12, type = 'square', vol = 0.05, slide = 0) {
  if (S.muted) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), audio.currentTime + dur);
    g.gain.setValueAtTime(vol, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
  } catch {}
}
const sfx = {
  select: () => beep(660, 0.07), move: () => beep(330, 0.1, 'sine', 0.04, 160),
  hit: () => beep(180, 0.16, 'sawtooth', 0.07, -110), crit: () => beep(880, 0.22, 'sawtooth', 0.08, -500),
  miss: () => beep(520, 0.14, 'sine', 0.04, -260), heal: () => beep(740, 0.25, 'sine', 0.05, 320),
  boom: () => beep(90, 0.4, 'sawtooth', 0.1, -50), win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.25, 'triangle', 0.07), i * 140)),
  lose: () => [392, 330, 262].forEach((f, i) => setTimeout(() => beep(f, 0.3, 'triangle', 0.07), i * 180)),
};

function log(text) { S.battle.log.push(text); if (S.battle.log.length > 30) S.battle.log.shift(); }
function floatAt(unit, text, color) {
  const { px, py } = tileCenter(unit.x, unit.y);
  S.floaters.push({ px, py: py - 34, text, color, age: 0 });
}
function applyEvents(events) {
  for (const e of events) {
    log(e.text);
    if (e.type === 'hit' || e.type === 'aoe') { floatAt(e.to, '-' + e.dmg, '#fca5a5'); sfx.hit(); }
    if (e.type === 'crit') { floatAt(e.to, 'CRIT -' + e.dmg, '#f472b6'); sfx.crit(); }
    if (e.type === 'miss') { floatAt(e.to, 'MISS', '#e5e7eb'); sfx.miss(); }
    if (e.type === 'heal') { floatAt(e.to, '+' + e.dmg + ' HP', '#4ade80'); sfx.heal(); }
    if (e.type === 'buff') floatAt(e.to, 'SHIELDWALL', '#93c5fd');
  }
  if (events.blastTiles) { S.blastTiles = events.blastTiles; sfx.boom();
    setTimeout(() => { S.blastTiles = null; }, 1400); }
}

function clearSelection() {
  S.selected = null; S.moveTiles = null; S.attackTiles = null;
  S.abilityTiles = null; S.path = null; S.forecast = null; S.forecastTarget = null;
}
function selectHero(u) {
  clearSelection();
  S.selected = u; S.cursor = { x: u.x, y: u.y };
  if (!u.moved) S.moveTiles = reachableTiles(S.battle, u);
  S.attackTiles = attackTilesFrom(S.battle, u);
  S.hint = `${u.name}: click blue tile to move, red foe to attack, ★ ability (Q), or Wait.`;
  sfx.select();
}
function refreshAttackTiles() {
  if (!S.selected) return;
  S.moveTiles = S.selected.moved ? null : reachableTiles(S.battle, S.selected);
  S.attackTiles = attackTilesFrom(S.battle, S.selected);
}
function finishHeroAction(u) {
  u.acted = true;
  clearSelection();
  if (maybeEndBattle()) return;
  if (alive(S.battle, 'hero').every(h => h.acted)) {
    log('All heroes acted — enemy phase!');
    setTimeout(runEnemyPhase, 500);
  }
}
function maybeEndBattle() {
  const end = checkBattleEnd(S.battle);
  if (!end.over) return false;
  finishBattle(end);
  return true;
}

function startMap(index) {
  S.daily = false;
  S.battle = startBattle(index, S.campaign);
  enterBattle();
  log(`${S.battle.map.name}: ${S.battle.map.brief}`);
}
function startDaily() {
  S.daily = true;
  S.battle = dailyBattle(dailySeed());
  enterBattle();
  log('Daily Skirmish: same seeded map for everyone today. Rout them!');
}
function enterBattle() {
  S.screen = 'battle'; S.phase = 'hero'; S.floaters = [];
  clearSelection();
  const first = alive(S.battle, 'hero')[0];
  if (first) selectHero(first);
}

function finishBattle(end) {
  const heroes = S.battle.units.filter(u => u.side === 'hero');
  const fallen = heroes.filter(h => h.dead || h.hp <= 0);
  const lines = [];
  let gold = 0;
  if (end.won) {
    gold = S.battle.map.gold + alive(S.battle, 'hero').length * 10;
    lines.push(`Gold earned: +${gold}  (map ${S.battle.map.gold} + survivors bonus)`);
    lines.push(`Turns taken: ${S.battle.turn} · Heroes standing: ${alive(S.battle, 'hero').length}/5`);
  }
  const ups = levelUps(heroes.filter(h => !h.dead));
  lines.push(...(ups.length ? ups : ['No level-ups this battle — XP carries over.']));
  lines.push(fallen.length
    ? `Fallen: ${fallen.map(h => h.name).join(', ')}${S.campaign.permadeath && !S.daily ? ' (permadeath: revive in shop)' : ''}`
    : 'No heroes fell. Flawless banner!');
  if (!S.daily) {
    if (end.won) { S.campaign.gold += gold; S.campaign.mapIndex = Math.min(3, S.battle.mapIndex + 1); }
    for (const h of heroes) {
      const dead = (h.dead || h.hp <= 0) && S.campaign.permadeath;
      S.campaign.heroes[h.id] = {
        level: h.level, xp: h.xp, dead,
        hp: dead ? 0 : Math.max(1, Math.round((h.hp + h.maxHp) / 2)),
      };
    }
    if (S.campaign.mapIndex >= 3 && end.won) lines.push('★ CAMPAIGN COMPLETE — the banner flies again!');
    saveCampaign();
  } else if (end.won) {
    const score = Math.max(0, 1000 - S.battle.turn * 60 + alive(S.battle, 'hero').length * 80);
    S.campaign.dailyBest = Math.max(S.campaign.dailyBest || 0, score);
    lines.push(`Daily score: ${score} (best ${S.campaign.dailyBest})`);
    saveCampaign();
  }
  S.result = { won: end.won, reason: end.reason, lines };
  S.screen = 'victory';
  end.won ? sfx.win() : sfx.lose();
}

function runEnemyPhase() {
  if (S.screen !== 'battle') return;
  S.phase = 'enemy'; clearSelection();
  const foes = alive(S.battle, 'enemy');
  let i = 0;
  const step = () => {
    if (S.screen !== 'battle') return;
    if (maybeEndBattle()) return;
    if (i >= foes.length) {
      S.battle.turn++;
      startHeroPhase(S.battle);
      S.phase = 'hero'; S.enemyActor = null;
      log(`— Turn ${S.battle.turn}: your move. Forts heal, cooldowns tick.`);
      const first = alive(S.battle, 'hero').find(h => !h.acted);
      if (first) selectHero(first);
      return;
    }
    const foe = foes[i++];
    if (foe.dead || foe.hp <= 0) return step();
    S.enemyActor = foe;
    const plan = planEnemyTurn(S.battle, foe);
    if (plan && plan.moveTo) { foe.x = plan.moveTo.x; foe.y = plan.moveTo.y; }
    if (plan && plan.target && !plan.target.dead) {
      applyEvents(resolveAttack(S.battle, foe, plan.target, Math.random));
    } else {
      log(`${foe.name} advances${plan ? ' toward your line' : ''}.`);
    }
    setTimeout(step, 620);
  };
  step();
}

function heroAttack(target) {
  const u = S.selected;
  applyEvents(resolveAttack(S.battle, u, target, Math.random));
  finishHeroAction(u);
}
function heroAbilityMode() {
  const u = S.selected;
  if (!u || u.cd > 0) { S.hint = u ? `${u.ability.name} cooling down (${u.cd} turns).` : S.hint; return; }
  const targets = abilityTargets(S.battle, u);
  if (u.cls === 'knight') {
    applyEvents(useAbility(S.battle, u, { x: u.x, y: u.y }, Math.random));
    return finishHeroAction(u);
  }
  if (!targets.length) { S.hint = `${u.ability.name}: no valid target in range.`; return; }
  S.abilityTiles = targets;
  S.hint = `${u.ability.name}: click a ★ target. ${u.ability.desc}`;
  sfx.select();
}
function heroUseAbilityOn(targetTile) {
  const u = S.selected;
  applyEvents(useAbility(S.battle, u, targetTile, Math.random));
  S.abilityTiles = null;
  finishHeroAction(u);
}

function clickTile(x, y) {
  if (S.phase !== 'hero' || S.overlay) return;
  S.cursor = { x, y };
  const clicked = unitAt(S.battle, x, y);
  if (S.abilityTiles) {
    const t = S.abilityTiles.find(t => t.x === x && t.y === y);
    if (t) return heroUseAbilityOn(t);
    S.abilityTiles = null; refreshAttackTiles();
    return;
  }
  const u = S.selected;
  if (u && clicked && clicked.side === 'enemy' &&
      S.attackTiles && S.attackTiles.some(t => t.x === x && t.y === y)) {
    return heroAttack(clicked);
  }
  if (u && !u.moved && S.moveTiles && S.moveTiles.has(key(x, y)) && !(x === u.x && y === u.y)) {
    S.path = pathTo(S.moveTiles, x, y);
    u.x = x; u.y = y; u.moved = true;
    sfx.move();
    log(`${u.name} moves to ${'ABCDEFGHIJ'[x]}${y + 1}. Now attack, use ★, or Wait.`);
    refreshAttackTiles();
    setTimeout(() => { S.path = null; }, 900);
    return;
  }
  if (clicked && clicked.side === 'hero' && !clicked.acted) return selectHero(clicked);
  if (clicked) { S.hoverUnit = clicked; S.hint = `${clicked.name} · ${clicked.label} — HP ${clicked.hp}/${clicked.maxHp}`; }
}

function layoutButtons() {
  const B = [];
  if (S.screen === 'menu') {
    B.push({ label: S.campaign.mapIndex > 0 ? '▶ CONTINUE CAMPAIGN' : '▶ START CAMPAIGN (3 MAPS)',
             x: 150, y: 215, w: 460, h: 64, color: '#15803d', action: () => showCampaign() });
    B.push({ label: '☀ DAILY SKIRMISH (SEEDED)', x: 150, y: 295, w: 460, h: 64, color: '#b45309', action: startDaily });
    B.push({ label: `☠ PERMADEATH: ${S.campaign.permadeath ? 'ON' : 'OFF'}`, x: 670, y: 215, w: 460, h: 64,
             color: S.campaign.permadeath ? '#991b1b' : '#374151',
             action: () => { S.campaign.permadeath = !S.campaign.permadeath; saveCampaign(); sfx.select(); } });
    B.push({ label: '? HOW TO PLAY', x: 670, y: 295, w: 460, h: 64, color: '#1d4ed8',
             action: () => { S.overlay = 'help'; } });
  } else if (S.screen === 'campaign') {
    SHOP.forEach((item, i) => {
      const afford = S.campaign.gold >= item.cost;
      const reviveTarget = item.id === 'revive' &&
        HERO_ROSTER.some(r => (S.campaign.heroes[r.id] || {}).dead);
      B.push({ label: `${item.name} · ${item.cost}g`, x: 40 + i * 240, y: 526, w: 224, h: 58, size: 16,
               color: '#7c2d12', disabled: !afford || (item.id === 'revive' && !reviveTarget),
               action: () => buy(item) });
    });
    const done = S.campaign.mapIndex >= 3;
    B.push({ label: done ? '★ CAMPAIGN COMPLETE — REPLAY MAP 3' : `▶ BATTLE: ${MAPS[S.campaign.mapIndex].name.toUpperCase()}`,
             x: 340, y: 606, w: 600, h: 68, size: 24, color: '#15803d',
             action: () => startMap(Math.min(S.campaign.mapIndex, 2)) });
    B.push({ label: 'MENU', x: 40, y: 606, w: 160, h: 68, color: '#374151', action: () => { S.screen = 'menu'; } });
  } else if (S.screen === 'battle') {
    const u = S.selected;
    B.push({ label: u && u.ability ? `★ ${u.ability.name.toUpperCase()}${u.cd ? ' (CD ' + u.cd + ')' : ''} [Q]` : '★ ABILITY [Q]',
             x: 692, y: 548, w: 264, h: 54, size: 19, color: '#7e22ce',
             disabled: !u || S.phase !== 'hero' || u.cd > 0, action: heroAbilityMode });
    B.push({ label: 'WAIT', x: 968, y: 548, w: 128, h: 54, color: '#374151',
             disabled: !u || S.phase !== 'hero', action: () => { log(`${u.name} waits.`); finishHeroAction(u); } });
    B.push({ label: 'END TURN ⏭', x: 1108, y: 548, w: 136, h: 54, size: 19, color: '#b45309',
             disabled: S.phase !== 'hero',
             action: () => { log('You end the turn.'); runEnemyPhase(); } });
    B.push({ label: '? HELP', x: 1046, y: 640, w: 96, h: 56, size: 17, color: '#1d4ed8',
             action: () => { S.overlay = 'help'; } });
    B.push({ label: S.muted ? '🔇' : '🔊', x: 1154, y: 640, w: 60, h: 56, size: 20, color: '#374151',
             action: () => { S.muted = !S.muted; } });
    B.push({ label: 'MENU', x: 1226, y: 640, w: 42, h: 56, size: 12, color: '#374151',
             action: () => { S.screen = 'menu'; } });
  } else if (S.screen === 'victory') {
    B.push({ label: S.daily ? '▶ BACK TO MENU' : '▶ WAR CAMP: SHOP & NEXT MAP',
             x: 390, y: 548, w: 500, h: 68, size: 24, color: '#15803d',
             action: () => { S.daily ? (S.screen = 'menu') : showCampaign(); } });
  }
  S.buttons = B;
}
function buy(item) {
  if (S.campaign.gold < item.cost) return;
  S.campaign.gold -= item.cost;
  const b = S.campaign.bonuses;
  if (item.id === 'weapon') b.atk = (b.atk || 0) + 2;
  if (item.id === 'armor') b.def = (b.def || 0) + 2;
  if (item.id === 'vitality') { b.hp = (b.hp || 0) + 6;
    for (const id in S.campaign.heroes) S.campaign.heroes[id].hp = 999; }
  if (item.id === 'boots') b.mov = (b.mov || 0) + 1;
  if (item.id === 'revive') {
    const fallen = HERO_ROSTER.find(r => (S.campaign.heroes[r.id] || {}).dead);
    if (fallen) S.campaign.heroes[fallen.id] = { ...S.campaign.heroes[fallen.id], dead: false, hp: 14 };
  }
  saveCampaign(); sfx.heal();
  refreshSquadCards();
}
function refreshSquadCards() {
  S.squadCards = HERO_ROSTER.map(r => makeHero(r, 0, 0, S.campaign.bonuses, S.campaign.heroes[r.id] || {}));
}
function showCampaign() { refreshSquadCards(); S.screen = 'campaign'; }

// --- input ---
function canvasPos(ev) {
  const r = canvas.getBoundingClientRect();
  return { x: (ev.clientX - r.left) * 1280 / r.width, y: (ev.clientY - r.top) * 720 / r.height };
}
canvas.addEventListener('pointermove', (ev) => {
  const p = canvasPos(ev);
  if (S.screen !== 'battle') return;
  const tx = Math.floor((p.x - BX) / TILE), ty = Math.floor((p.y - BY) / TILE);
  if (tx < 0 || ty < 0 || tx > 9 || ty > 7) return;
  S.cursor = { x: tx, y: ty };
  const hovered = unitAt(S.battle, tx, ty);
  S.hoverUnit = hovered || S.hoverUnit;
  if (S.selected && hovered && hovered.side === 'enemy' &&
      S.attackTiles && S.attackTiles.some(t => t.x === tx && t.y === ty)) {
    S.forecast = forecast(S.battle, S.selected, hovered);
    S.forecastTarget = hovered;
  } else if (!shot) { S.forecast = null; S.forecastTarget = null; }
  if (S.selected && S.moveTiles && S.moveTiles.has(key(tx, ty)))
    S.path = pathTo(S.moveTiles, tx, ty);
});
canvas.addEventListener('pointerdown', (ev) => {
  const p = canvasPos(ev);
  if (S.overlay) { S.overlay = null; return; }
  for (const b of S.buttons) {
    if (!b.disabled && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      b.action(); return;
    }
  }
  if (S.screen === 'battle') {
    const tx = Math.floor((p.x - BX) / TILE), ty = Math.floor((p.y - BY) / TILE);
    if (tx >= 0 && ty >= 0 && tx <= 9 && ty <= 7) clickTile(tx, ty);
  }
});
window.addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (k === 'm') { S.muted = !S.muted; return; }
  if (k === 'p') { S.overlay = S.overlay ? null : 'pause'; return; }
  if (k === 'escape') { S.overlay = null; S.abilityTiles = null; refreshAttackTiles(); return; }
  if (S.screen !== 'battle' || S.overlay) return;
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
                  arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[k]) {
    ev.preventDefault();
    S.cursor.x = Math.max(0, Math.min(9, S.cursor.x + moves[k][0]));
    S.cursor.y = Math.max(0, Math.min(7, S.cursor.y + moves[k][1]));
    const hovered = unitAt(S.battle, S.cursor.x, S.cursor.y);
    if (S.selected && hovered && hovered.side === 'enemy' &&
        S.attackTiles && S.attackTiles.some(t => t.x === S.cursor.x && t.y === S.cursor.y)) {
      S.forecast = forecast(S.battle, S.selected, hovered); S.forecastTarget = hovered;
    }
  } else if (k === 'enter') clickTile(S.cursor.x, S.cursor.y);
  else if (k === 'tab') {
    ev.preventDefault();
    const ready = alive(S.battle, 'hero').filter(h => !h.acted);
    if (ready.length) selectHero(ready[(ready.indexOf(S.selected) + 1) % ready.length]);
  } else if (k === 'q') heroAbilityMode();
  else if (k === ' ' && S.phase === 'hero') { ev.preventDefault(); runEnemyPhase(); }
});

// --- deterministic screenshot staging ---
function stageShot(name) {
  const placeAll = (battle, spots) => {
    const byId = Object.fromEntries(battle.units.map(u => [u.id, u]));
    for (const [id, x, y, hp] of spots.heroes) { const u = byId[id]; u.x = x; u.y = y; if (hp) u.hp = hp; }
    const foes = alive(battle, 'enemy');
    spots.foes.forEach(([x, y, hp], i) => { foes[i].x = x; foes[i].y = y; if (hp) foes[i].hp = hp; });
    return { byId, foes };
  };
  if (name === 'cover') {
    // Map 1 ford clash, staged tight in the centre: Wren forecasts a kill.
    S.battle = startBattle(0, {});
    S.screen = 'battle'; S.phase = 'hero';
    const { byId, foes } = placeAll(S.battle, {
      heroes: [['bram', 3, 4, 27], ['wren', 3, 1, 24], ['sol', 1, 2, 19], ['mira', 1, 5, 26], ['kael', 3, 6, 22]],
      foes: [[6, 3, 18], [6, 1, 9], [7, 1, 20], [8, 6, 30], [8, 3, 22], [6, 5, 14]],
    });
    S.battle.turn = 3;
    log('Bram holds the ford — forest cover blunts the raiders.');
    log('Turn 3: Wren lines up the shot. Check the forecast!');
    selectHero(byId.wren);
    S.forecastTarget = foes[1];
    S.forecast = forecast(S.battle, byId.wren, foes[1]);
    S.cursor = { x: 6, y: 1 };
  } else if (name === 'ability') {
    // Map 3 Ashen Keep: Sol's Ember Nova blast over the Warden's guard.
    S.battle = startBattle(2, {});
    S.screen = 'battle'; S.phase = 'hero';
    const { byId, foes } = placeAll(S.battle, {
      heroes: [['bram', 3, 3, 30], ['wren', 1, 3, 21], ['sol', 3, 5, 19], ['mira', 1, 6, 24], ['kael', 3, 7, 25]],
      foes: [[5, 1, 38], [6, 3, 6], [7, 5, 17], [7, 2, 11], [9, 3, 22], [6, 5, 8], [1, 1, 20], [8, 6, 22]],
    });
    S.battle.turn = 4;
    selectHero(byId.sol);
    S.abilityTiles = [{ x: 6, y: 3 }, { x: 7, y: 3 }, { x: 5, y: 3 }, { x: 6, y: 2 }, { x: 6, y: 4 }, { x: 7, y: 4 }];
    S.blastTiles = [{ x: 6, y: 3 }, { x: 7, y: 3 }, { x: 5, y: 3 }, { x: 6, y: 2 }, { x: 6, y: 4 }];
    floatAt(foes[1], '-13', '#fdba74'); S.floaters[S.floaters.length - 1].age = -115;
    floatAt(foes[3], '-9', '#fdba74'); S.floaters[S.floaters.length - 1].age = -115;
    floatAt(foes[5], '-11', '#fdba74'); S.floaters[S.floaters.length - 1].age = -115;
    log('Ember Nova burns the Warden\'s guard — AoE hits neighbours!');
    log('Turn 4: the Ashen Keep boss still stands. Forecast, then strike.');
    S.hint = 'Ember Nova: click a ★ target — blast covers a + shape.';
    S.cursor = { x: 6, y: 3 };
  } else if (name === 'campaign') {
    S.campaign = { mapIndex: 1, gold: 240, bonuses: { atk: 2 }, permadeath: true, dailyBest: 0,
      heroes: { bram: { level: 2, xp: 40, hp: 30 }, wren: { level: 2, xp: 65, hp: 22 },
                sol: { level: 1, xp: 80, hp: 18 }, mira: { level: 2, xp: 10, hp: 26 },
                kael: { level: 1, xp: 0, hp: 0, dead: true } } };
    showCampaign();
  } else if (name === 'victory') {
    // Map 2 banner seize: Kael stands on the golden banner, Warden adjacent.
    S.battle = startBattle(1, {});
    S.screen = 'battle'; S.phase = 'hero';
    const { byId, foes } = placeAll(S.battle, {
      heroes: [['bram', 6, 2, 29], ['wren', 5, 1, 22], ['sol', 4, 3, 18], ['mira', 5, 5, 25], ['kael', 8, 0, 24]],
      foes: [[8, 1, 31], [7, 4, 16], [9, 3, 20], [9, 1, 13], [3, 5, 15], [8, 6, 24], [2, 3, 18]],
    });
    S.battle.turn = 5;
    selectHero(byId.kael);
    S.forecastTarget = foes[0];
    S.forecast = forecast(S.battle, byId.kael, foes[0]);
    floatAt(byId.kael, '★ BANNER SEIZED!', '#fde047');
    S.floaters[S.floaters.length - 1].age = -115;
    log('Kael plants his lance on the golden banner tile!');
    log('Turn 5: hold the banner — or rout the Warden\'s guard.');
    S.cursor = { x: 8, y: 1 };
  }
}
if (shot) stageShot(shot);

let last = performance.now();
function frame(now) {
  const dt = Math.min(50, now - last); last = now;
  S.floaters = S.floaters.filter(f => (f.age += dt / 16) < 70);
  layoutButtons();
  if (S.screen === 'menu') drawMenu(ctx, S, now);
  else if (S.screen === 'campaign') drawCampaign(ctx, S, now);
  else if (S.screen === 'victory') drawVictory(ctx, S, now);
  else drawBattle(ctx, S, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.__bannerfall = {
  get state() {
    return {
      screen: S.screen, phase: S.phase,
      turn: S.battle ? S.battle.turn : null,
      heroes: S.battle ? alive(S.battle, 'hero').map(u => `${u.name}@${u.x},${u.y} hp${u.hp}${u.acted ? ' acted' : ''}`) : [],
      enemies: S.battle ? alive(S.battle, 'enemy').length : null,
      selected: S.selected ? S.selected.name : null,
      log: S.battle ? S.battle.log.slice(-3) : [],
    };
  },
  clickTile, selectHeroByName(name) {
    const u = alive(S.battle, 'hero').find(h => h.name === name);
    if (u) selectHero(u);
  },
};
