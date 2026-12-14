// render-board.js — all Canvas drawing for Bannerfall Tactics: chunky grid,
// distinct unit silhouettes, range overlays, initiative ribbon, forecast
// panel, menu / campaign / victory screens. Screenshot-first: thick
// outlines and huge numbers so the board reads when shrunk.

import { COLS, ROWS, TERRAIN, MAPS, SHOP, HERO_CLASSES } from './classes-and-maps.js';
import { alive, initiativeOrder, key } from './tactics-logic.js';

export const TILE = 64, BX = 16, BY = 104;
export const tileCenter = (x, y) => ({ px: BX + x * TILE + TILE / 2, py: BY + y * TILE + TILE / 2 });

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function text(ctx, str, x, y, size, color = '#fff', align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, Arial, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 6); ctx.strokeStyle = 'rgba(10,14,24,0.85)';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
function panel(ctx, x, y, w, h, fill = 'rgba(13,20,38,0.92)') {
  rr(ctx, x, y, w, h, 14); ctx.fillStyle = fill; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = '#fbbf24'; ctx.stroke();
}

function drawTerrainTile(ctx, ch, x, y) {
  const px = BX + x * TILE, py = BY + y * TILE;
  const checker = (x + y) % 2 === 0;
  const base = { '.': checker ? '#4d7c3a' : '#457034', 'F': '#2f5d2a', 'H': '#8a6d3b',
                 '~': '#2563eb', '+': '#6b7280', 'B': '#7c5a1e' }[ch];
  ctx.fillStyle = base; ctx.fillRect(px, py, TILE, TILE);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2;
  ctx.strokeRect(px + 1, py + 1, TILE - 2, TILE - 2);
  const cx = px + 32, cy = py + 32;
  if (ch === 'F') {
    for (const [ox, oy, s] of [[-14, 6, 15], [12, 8, 17], [0, -10, 19]]) {
      ctx.fillStyle = '#14532d';
      ctx.beginPath(); ctx.moveTo(cx + ox, cy + oy - s); ctx.lineTo(cx + ox - s * 0.7, cy + oy + s * 0.6);
      ctx.lineTo(cx + ox + s * 0.7, cy + oy + s * 0.6); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#052e16'; ctx.lineWidth = 2; ctx.stroke();
    }
  } else if (ch === 'H') {
    ctx.fillStyle = '#a8843f';
    ctx.beginPath(); ctx.moveTo(px + 8, py + 50); ctx.lineTo(cx, py + 14); ctx.lineTo(px + 56, py + 50);
    ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#5b451a'; ctx.lineWidth = 3; ctx.stroke();
    text(ctx, '▲', cx, py + 24, 16, '#fff7d6', 'center');
  } else if (ch === '~') {
    ctx.strokeStyle = '#bfdbfe'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (const oy of [-14, 2, 18]) {
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) ctx.lineTo(px + 8 + i * 12, cy + oy + (i % 2 ? -4 : 4));
      ctx.stroke();
    }
  } else if (ch === '+') {
    ctx.fillStyle = '#9ca3af'; ctx.fillRect(px + 10, py + 16, 44, 38);
    ctx.fillStyle = '#d1d5db';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 10 + i * 12, py + 8, 8, 12);
    ctx.strokeStyle = '#374151'; ctx.lineWidth = 3; ctx.strokeRect(px + 10, py + 16, 44, 38);
    text(ctx, '+', cx, cy + 4, 30, '#065f46', 'center', 900);
  } else if (ch === 'B') {
    ctx.strokeStyle = '#451a03'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(cx - 6, py + 54); ctx.lineTo(cx - 6, py + 8); ctx.stroke();
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath(); ctx.moveTo(cx - 6, py + 8); ctx.lineTo(cx + 24, py + 17); ctx.lineTo(cx - 6, py + 28);
    ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#92400e'; ctx.lineWidth = 3; ctx.stroke();
    text(ctx, '★', cx + 4, py + 18, 15, '#fff', 'center');
  }
}

function drawUnit(ctx, u, t) {
  const { px, py } = tileCenter(u.x, u.y);
  const bob = Math.sin(t / 350 + u.x * 1.7 + u.y) * 2;
  const cy = py + bob;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(px, py + 24, 22, 7, 0, 0, Math.PI * 2); ctx.fill();
  const big = u.boss || u.cls === 'brute' ? 1.18 : 1;
  ctx.save(); ctx.translate(px, cy); ctx.scale(big, big);
  // body: chunky trapezoid in class colour
  ctx.fillStyle = u.acted && u.side === 'hero' ? '#6b7280' : u.color;
  ctx.beginPath(); ctx.moveTo(-17, 22); ctx.lineTo(-11, -4); ctx.lineTo(11, -4); ctx.lineTo(17, 22);
  ctx.closePath(); ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = '#0b1020'; ctx.stroke();
  ctx.fillStyle = u.dark; ctx.fillRect(-17, 12, 34, 6);
  // head
  ctx.fillStyle = u.side === 'hero' ? '#fcd9b8' : '#d6c2a8';
  ctx.beginPath(); ctx.arc(0, -14, 11, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 3.5; ctx.strokeStyle = '#0b1020'; ctx.stroke();
  ctx.fillStyle = '#111827';
  ctx.beginPath(); ctx.arc(-4, -14, 1.8, 0, Math.PI * 2); ctx.arc(4, -14, 1.8, 0, Math.PI * 2); ctx.fill();
  if (u.side === 'enemy') { // horns + red eyes
    ctx.strokeStyle = '#111827'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-9, -20); ctx.lineTo(-16, -30); ctx.moveTo(9, -20); ctx.lineTo(16, -30); ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath(); ctx.arc(-4, -14, 2.4, 0, Math.PI * 2); ctx.arc(4, -14, 2.4, 0, Math.PI * 2); ctx.fill();
  }
  // class silhouette accessory
  ctx.lineWidth = 4; ctx.strokeStyle = '#0b1020'; ctx.lineCap = 'round';
  if (u.cls === 'knight') {
    ctx.fillStyle = '#e5e7eb'; rr(ctx, -24, -6, 18, 26, 5); ctx.fill(); ctx.stroke();
    text(ctx, '✚', -15, 7, 16, '#2563eb', 'center', 900);
    ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(14, 16); ctx.lineTo(26, -16); ctx.stroke();
    ctx.fillStyle = '#3b82f6'; ctx.fillRect(-3, -32, 6, 10);
  } else if (u.cls === 'archer') {
    ctx.fillStyle = '#166534';
    ctx.beginPath(); ctx.arc(0, -15, 14, Math.PI * 0.95, Math.PI * 2.05); ctx.lineTo(0, -34); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fcd9b8'; ctx.beginPath(); ctx.arc(0, -14, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111827'; ctx.beginPath(); ctx.arc(-3.5, -14, 1.8, 0, Math.PI * 2); ctx.arc(3.5, -14, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#92400e'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(20, 2, 17, -1.2, 1.2); ctx.stroke();
    ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(26, -13); ctx.lineTo(26, 17); ctx.stroke();
  } else if (u.cls === 'mage' || u.cls === 'hexer') {
    ctx.fillStyle = u.cls === 'mage' ? '#6d28d9' : '#831843';
    ctx.beginPath(); ctx.moveTo(-15, -20); ctx.lineTo(2, -42); ctx.lineTo(15, -20); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillRect(-17, -23, 34, 6);
    ctx.fillStyle = u.cls === 'mage' ? '#f97316' : '#f472b6';
    ctx.beginPath(); ctx.arc(21, -2, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    text(ctx, '★', 21, -2, 11, '#fff', 'center', 900);
  } else if (u.cls === 'cleric') {
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(0, -30, 12, 4.5, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#92400e'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(18, 20); ctx.lineTo(18, -22); ctx.stroke();
    text(ctx, '✚', 18, -26, 18, '#f59e0b', 'center', 900);
  } else if (u.cls === 'lancer' || u.cls === 'skirmisher') {
    ctx.strokeStyle = '#e5e7eb'; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(-16, 20); ctx.lineTo(24, -30); ctx.stroke();
    ctx.fillStyle = u.cls === 'lancer' ? '#06b6d4' : '#f97316';
    ctx.beginPath(); ctx.moveTo(24, -30); ctx.lineTo(10, -24); ctx.lineTo(20, -16); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (u.cls === 'crossbow') {
    ctx.strokeStyle = '#78350f'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(6, 6); ctx.lineTo(28, 6); ctx.moveTo(24, -8); ctx.lineTo(24, 20); ctx.stroke();
  } else if (u.cls === 'warden') {
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath(); ctx.moveTo(-12, -22); ctx.lineTo(-12, -34); ctx.lineTo(-4, -26); ctx.lineTo(0, -36);
    ctx.lineTo(5, -26); ctx.lineTo(12, -34); ctx.lineTo(12, -22); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#e5e7eb'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(16, 18); ctx.lineTo(28, -18); ctx.stroke();
  } else { // brute club
    ctx.strokeStyle = '#78350f'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(14, 14); ctx.lineTo(27, -14); ctx.stroke();
  }
  if (u.shield > 0) {
    ctx.strokeStyle = '#93c5fd'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, -2, 27, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}
function drawUnitLabel(ctx, u) {
  const { px, py } = tileCenter(u.x, u.y);
  // name pill + HP bar + huge HP number, drawn after every unit body
  const label = u.side === 'hero' ? u.name : u.label;
  ctx.font = `900 ${u.side === 'hero' ? 15 : 12}px "Segoe UI", system-ui, Arial, sans-serif`;
  const tw = ctx.measureText(label).width + 12;
  rr(ctx, px - tw / 2, py - 46, tw, 19, 6);
  ctx.fillStyle = 'rgba(8,12,24,0.82)'; ctx.fill();
  text(ctx, label, px, py - 36, u.side === 'hero' ? 15 : 12,
       u.side === 'hero' ? '#ffffff' : '#fecaca', 'center', 900);
  const bw = 52, frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = 'rgba(0,0,0,0.75)'; rr(ctx, px - bw / 2 - 2, py + 25, bw + 4, 13, 4); ctx.fill();
  ctx.fillStyle = frac > 0.5 ? '#22c55e' : frac > 0.25 ? '#f59e0b' : '#ef4444';
  if (frac > 0) { rr(ctx, px - bw / 2, py + 27, bw * frac, 9, 3); ctx.fill(); }
  text(ctx, String(u.hp), px + bw / 2 + 13, py + 32, 19, '#fff', 'center', 900);
  if (u.acted && u.side === 'hero') text(ctx, '✓', px - 24, py - 24, 20, '#a7f3d0', 'center', 900);
}

function drawRibbon(ctx, S) {
  panel(ctx, 12, 10, 1256, 82, 'rgba(10,16,32,0.95)');
  text(ctx, '⚔ BANNERFALL', 26, 34, 25, '#fbbf24', 'left', 900);
  text(ctx, S.battle.map.name, 26, 64, 16, '#e5e7eb', 'left', 700);
  text(ctx, 'TURN ORDER →', 300, 28, 14, '#93c5fd', 'left', 900);
  const order = initiativeOrder(S.battle);
  order.slice(0, 13).forEach((u, i) => {
    const x = 300 + i * 66, y = 40;
    const active = S.selected === u || (S.phase === 'enemy' && S.enemyActor === u);
    rr(ctx, x, y, 60, 44, 9);
    ctx.fillStyle = u.side === 'hero' ? u.dark : '#7f1d1d'; ctx.fill();
    ctx.lineWidth = active ? 5 : 2.5;
    ctx.strokeStyle = active ? '#fde047' : 'rgba(255,255,255,0.5)'; ctx.stroke();
    text(ctx, u.name.slice(0, 6), x + 30, y + 14, 14, '#fff', 'center', 900);
    text(ctx, 'SPD ' + u.spd, x + 30, y + 32, 12, '#fde68a', 'center', 800);
    if (u.acted && u.side === 'hero') text(ctx, '✓', x + 52, y + 10, 16, '#a7f3d0', 'center', 900);
  });
  text(ctx, `TURN ${S.battle.turn}`, 1190, 30, 22, '#fff', 'center', 900);
  text(ctx, S.phase === 'hero' ? 'YOUR MOVE' : 'ENEMY PHASE', 1190, 62, 16,
       S.phase === 'hero' ? '#4ade80' : '#f87171', 'center', 900);
}

function drawSidePanel(ctx, S) {
  const x = 672, w = 592;
  panel(ctx, x, BY, w, 512);
  text(ctx, '🎯 ' + S.battle.map.objective, x + 20, BY + 28, 23, '#fde047', 'left', 900);
  const heroes = alive(S.battle, 'hero').length, foes = alive(S.battle, 'enemy').length;
  text(ctx, `Heroes ${heroes}/5    Enemies left ${foes}`, x + 20, BY + 58, 19, '#e5e7eb', 'left', 800);
  const u = S.selected || S.hoverUnit;
  if (u) {
    rr(ctx, x + 16, BY + 76, w - 32, 118, 12);
    ctx.fillStyle = u.side === 'hero' ? 'rgba(30,58,138,0.85)' : 'rgba(127,29,29,0.85)'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = u.color; ctx.stroke();
    text(ctx, `${u.name} · ${u.label}  Lv${u.level}`, x + 32, BY + 100, 27, '#fff', 'left', 900);
    text(ctx, `HP ${u.hp}/${u.maxHp}`, x + w - 32, BY + 100, 27, '#4ade80', 'right', 900);
    text(ctx, `ATK ${u.atk}   DEF ${u.def}${u.shield ? '+' + u.shield : ''}   MOV ${u.mov}   RNG ${u.minRange}-${u.maxRange}   SPD ${u.spd}`,
         x + 32, BY + 134, 21, '#fde68a', 'left', 800);
    const terr = TERRAIN[S.battle.map.rows[u.y][u.x]];
    text(ctx, `On ${terr.name}${terr.def ? ' (+' + terr.def + ' DEF)' : ''}${terr.avoid ? ' (' + terr.avoid + '% avoid)' : ''}${terr.heal ? ' (heals ' + terr.heal + ')' : ''}` +
         (u.ability ? `   ★ ${u.ability.name}${u.cd ? ' CD ' + u.cd : ' READY'}` : ''),
         x + 32, BY + 166, 19, '#bfdbfe', 'left', 700);
  }
  if (S.forecast && S.forecastTarget && S.selected) {
    const f = S.forecast, a = S.selected, d = S.forecastTarget;
    rr(ctx, x + 16, BY + 206, w - 32, 150, 12);
    ctx.fillStyle = 'rgba(69,10,10,0.92)'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#ef4444'; ctx.stroke();
    text(ctx, '⚔ FORECAST', x + 32, BY + 232, 24, '#fca5a5', 'left', 900);
    text(ctx, `${a.name} → ${d.name}`, x + w - 32, BY + 232, 22, '#fff', 'right', 900);
    text(ctx, `${f.damage} DMG`, x + 110, BY + 282, 44, '#fff', 'center', 900);
    text(ctx, `${f.hit}% HIT`, x + 290, BY + 282, 36, '#fde047', 'center', 900);
    text(ctx, `${f.crit}% CRIT`, x + 470, BY + 282, 36, '#f472b6', 'center', 900);
    text(ctx, f.kills ? '☠ LETHAL!' : `Enemy HP ${d.hp} → ${Math.max(0, d.hp - f.damage)}`,
         x + 110, BY + 326, 20, f.kills ? '#f87171' : '#e5e7eb', 'center', 900);
    text(ctx, f.counter ? `Counter: ${f.counter.damage} DMG · ${f.counter.hit}%` : 'No counterattack',
         x + 360, BY + 326, 20, '#fca5a5', 'center', 800);
  } else {
    text(ctx, S.hint || 'Click a hero — blue = move, red = attack range.', x + 20, BY + 240, 21, '#e5e7eb', 'left', 700);
    const legend = [['F', 'Forest +2 DEF, 20% avoid'], ['H', 'Hill +1 range (ranged)'],
                    ['~', 'River: impassable'], ['+', 'Fort +3 DEF, heals 4'], ['B', 'Banner: seize to win']];
    legend.forEach(([ch, label], i) => {
      const ly = BY + 282 + i * 34;
      ctx.save(); ctx.translate(x + 14 - BX / 2, ly - 16 - BY / 2); ctx.scale(0.5, 0.5); drawTerrainTile(ctx, ch, 0, 0); ctx.restore();
      text(ctx, label, x + 62, ly, 20, '#e5e7eb', 'left', 700);
    });
  }
  // ability + action buttons are drawn by drawButtons from S.buttons
}

function drawButtons(ctx, S) {
  for (const b of S.buttons) {
    rr(ctx, b.x, b.y, b.w, b.h, 12);
    ctx.fillStyle = b.disabled ? '#374151' : b.color || '#1d4ed8'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = b.disabled ? '#6b7280' : '#fbbf24'; ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2, b.size || 21,
         b.disabled ? '#9ca3af' : '#fff', 'center', 900);
  }
}

export function drawBattle(ctx, S, t) {
  const g = ctx.createLinearGradient(0, 0, 0, 720);
  g.addColorStop(0, '#0b1226'); g.addColorStop(1, '#1c2a1a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1280, 720);
  drawRibbon(ctx, S);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++)
    drawTerrainTile(ctx, S.battle.map.rows[y][x], x, y);
  // overlays
  const overlay = (tiles, fill, mark, markColor) => {
    for (const tile of tiles) {
      const px = BX + tile.x * TILE, py = BY + tile.y * TILE;
      ctx.fillStyle = fill; ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
      ctx.lineWidth = 3; ctx.strokeStyle = markColor; ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
      if (mark) text(ctx, mark, px + 32, py + 32, 26, markColor, 'center', 900);
    }
  };
  if (S.moveTiles) overlay([...S.moveTiles.values()], 'rgba(59,130,246,0.34)', '•', '#dbeafe');
  if (S.attackTiles) overlay(S.attackTiles, 'rgba(239,68,68,0.26)', null, 'rgba(248,113,113,0.9)');
  if (S.abilityTiles) overlay(S.abilityTiles, 'rgba(168,85,247,0.5)', '★', '#f3e8ff');
  if (S.blastTiles) overlay(S.blastTiles, 'rgba(249,115,22,0.65)', '🔥', '#fff7ed');
  if (S.path) for (const p of S.path) {
    const { px, py } = tileCenter(p.x, p.y);
    ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(px, py, 7, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = '#713f12'; ctx.stroke();
  }
  for (const u of alive(S.battle)) drawUnit(ctx, u, t);
  for (const u of alive(S.battle)) drawUnitLabel(ctx, u);
  if (S.selected) {
    const { px, py } = tileCenter(S.selected.x, S.selected.y);
    ctx.strokeStyle = '#fde047'; ctx.lineWidth = 5;
    ctx.strokeRect(px - 30, py - 30, 60, 60);
  }
  if (S.cursor) {
    const px = BX + S.cursor.x * TILE, py = BY + S.cursor.y * TILE;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.5;
    ctx.setLineDash([9, 6]); ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4); ctx.setLineDash([]);
  }
  drawSidePanel(ctx, S);
  // bottom log bar
  panel(ctx, 12, 628, 1256, 80, 'rgba(10,16,32,0.95)');
  const lines = S.battle.log.slice(-2);
  lines.forEach((line, i) => text(ctx, line, 28, 652 + i * 30, 20, i ? '#fde68a' : '#cbd5e1', 'left', 700));
  if (!lines.length) text(ctx, 'Select a hero. Blue tiles = move · Red tiles = attack · ★ = ability (Q). Space = end turn.',
                           28, 668, 20, '#cbd5e1', 'left', 700);
  drawButtons(ctx, S);
  for (const f of S.floaters) text(ctx, f.text, f.px, f.py - f.age * 0.9, 30, f.color, 'center', 900);
  if (S.overlay) drawOverlay(ctx, S);
}

function drawOverlay(ctx, S) {
  ctx.fillStyle = 'rgba(4,8,18,0.78)'; ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 290, 110, 700, 500);
  if (S.overlay === 'help') {
    text(ctx, 'HOW TO PLAY', 640, 160, 40, '#fbbf24', 'center', 900);
    const lines = [
      'Click a hero → blue tiles move, red tiles attack.',
      'Hover a foe in range: forecast shows DMG / HIT / CRIT / counter.',
      '★ Ability (Q): Shieldwall, Volley, Ember Nova, Mend, Dash.',
      'Forest & forts protect. Hills extend bow/tome range.',
      'Each hero moves + acts once. Space ends your turn.',
      'Keys: WASD/arrows cursor · Enter select · Tab next hero',
      'Esc cancel · P pause · M mute. Fallen heroes stay fallen',
      'in permadeath mode — revive them in the shop.',
    ];
    lines.forEach((l, i) => text(ctx, l, 640, 222 + i * 42, 23, '#e5e7eb', 'center', 700));
  } else {
    text(ctx, 'PAUSED', 640, 300, 56, '#fbbf24', 'center', 900);
    text(ctx, 'P or Esc to resume · M mute', 640, 370, 24, '#e5e7eb', 'center', 700);
  }
}

export function drawMenu(ctx, S, t) {
  const g = ctx.createLinearGradient(0, 0, 1280, 720);
  g.addColorStop(0, '#172554'); g.addColorStop(0.6, '#14532d'); g.addColorStop(1, '#451a03');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1280, 720);
  // decorative mini grid with the five heroes
  for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) {
    ctx.fillStyle = (x + y) % 2 ? 'rgba(77,124,58,0.5)' : 'rgba(69,112,52,0.5)';
    ctx.fillRect(120 + x * 64, 430 + y * 64, 64, 64);
  }
  text(ctx, '⚔ BANNERFALL TACTICS ⚔', 640, 105, 64, '#fbbf24', 'center', 900);
  text(ctx, 'Five hero classes · terrain tactics · forecast combat · permadeath campaign',
       640, 162, 26, '#e5e7eb', 'center', 800);
  S.menuHeroes.forEach((u, i) => {
    const fake = { ...u, x: 1 + i, y: 0, acted: false };
    ctx.save(); ctx.translate(120 + (1 + i) * 64 - (BX + (1 + i) * TILE), 430 - BY);
    drawUnit(ctx, fake, t); drawUnitLabel(ctx, fake); ctx.restore();
    text(ctx, HERO_CLASSES[u.cls].label, 120 + (1 + i) * 64 + 32, 560, 19, '#fff', 'center', 900);
  });
  text(ctx, S.saveNote, 640, 690, 19, '#fde68a', 'center', 700);
  drawButtons(ctx, S);
  if (S.overlay) drawOverlay(ctx, S);
}

export function drawCampaign(ctx, S, t) {
  const g = ctx.createLinearGradient(0, 0, 1280, 720);
  g.addColorStop(0, '#111827'); g.addColorStop(1, '#1e3a2a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1280, 720);
  text(ctx, '🗺 CAMPAIGN & WAR CAMP SHOP', 640, 52, 42, '#fbbf24', 'center', 900);
  text(ctx, `Gold ${S.campaign.gold}   ·   Permadeath ${S.campaign.permadeath ? 'ON ☠' : 'OFF'}   ·   Next: ${MAPS[Math.min(S.campaign.mapIndex, 2)].name}`,
       640, 98, 24, '#fde68a', 'center', 900);
  MAPS.forEach((m, i) => {
    const x = 40 + i * 400, y = 128;
    const done = i < S.campaign.mapIndex, next = i === S.campaign.mapIndex;
    rr(ctx, x, y, 380, 210, 16);
    ctx.fillStyle = next ? 'rgba(30,58,138,0.95)' : 'rgba(31,41,55,0.92)'; ctx.fill();
    ctx.lineWidth = next ? 5 : 3; ctx.strokeStyle = done ? '#22c55e' : next ? '#fde047' : '#6b7280'; ctx.stroke();
    text(ctx, m.name, x + 190, y + 34, 25, '#fff', 'center', 900);
    text(ctx, done ? '✓ CLEARED' : next ? '▶ NEXT BATTLE' : '🔒 LOCKED', x + 190, y + 72, 22,
         done ? '#4ade80' : next ? '#fde047' : '#9ca3af', 'center', 900);
    text(ctx, m.objective, x + 190, y + 112, 19, '#bfdbfe', 'center', 800);
    text(ctx, `Foes ${m.enemies.length} · Reward ${m.gold} gold`, x + 190, y + 146, 19, '#e5e7eb', 'center', 700);
    // mini map preview
    m.rows.forEach((row, ry) => [...row].forEach((ch, rx) => {
      ctx.fillStyle = { '.': '#4d7c3a', 'F': '#14532d', 'H': '#a8843f', '~': '#2563eb', '+': '#9ca3af', 'B': '#f59e0b' }[ch];
      ctx.fillRect(x + 105 + rx * 17, y + 162 + ry * 5.2, 16, 4.6);
    }));
  });
  // squad cards
  S.squadCards.forEach((h, i) => {
    const x = 40 + i * 240, y = 362;
    rr(ctx, x, y, 224, 108, 14);
    ctx.fillStyle = h.dead ? 'rgba(69,10,10,0.95)' : 'rgba(13,20,38,0.95)'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = h.dead ? '#ef4444' : h.color; ctx.stroke();
    text(ctx, `${h.name} · ${h.label}`, x + 112, y + 26, 21, '#fff', 'center', 900);
    text(ctx, h.dead ? '☠ FALLEN' : `Lv${h.level}  HP ${h.hp}/${h.maxHp}`, x + 112, y + 58, 20,
         h.dead ? '#f87171' : '#4ade80', 'center', 900);
    text(ctx, `ATK ${h.atk} DEF ${h.def} MOV ${h.mov} · XP ${h.xp}`, x + 112, y + 86, 15, '#fde68a', 'center', 700);
  });
  text(ctx, 'SHOP — spend gold before the next battle:', 40, 502, 22, '#fbbf24', 'left', 900);
  drawButtons(ctx, S);
}

export function drawVictory(ctx, S, t) {
  const g = ctx.createLinearGradient(0, 0, 1280, 720);
  g.addColorStop(0, S.result.won ? '#14532d' : '#450a0a'); g.addColorStop(1, '#111827');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1280, 720);
  text(ctx, S.result.won ? '🏆 VICTORY!' : '☠ DEFEAT', 640, 110, 72,
       S.result.won ? '#fde047' : '#f87171', 'center', 900);
  text(ctx, S.result.reason, 640, 172, 30, '#fff', 'center', 800);
  panel(ctx, 270, 216, 740, 300);
  const lines = S.result.lines;
  lines.forEach((l, i) => text(ctx, l, 640, 262 + i * 44, 25, '#e5e7eb', 'center', 800));
  drawButtons(ctx, S);
}
