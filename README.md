# tactics-game

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/sevengacha451/tactics-game/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/sevengacha451/tactics-game/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Bannerfall Tactics v2 — Forecast Every Strike, Hold the Banner,
Permadeath Campaign Across Three Maps**

v2: bigger class-icon units with team rings, textured terrain, and
screenshot-first staging. A complete turn-based tactics game on a chunky 10×8 grid: Bram the Knight,
Wren the Archer, Sol the Mage, Mira the Cleric and Kael the Lancer fight
raiders, hexers and the Banner Warden across Ember Ford, the banner hill and
the Ashen Keep.

- **Forecast combat**: hover any foe in range — damage, hit %, crit % and
  the counterattack are previewed before you commit; misses explain
  themselves ("missed — Forest cover, 20% avoid")
- **Terrain that changes the plan**: forest (+2 DEF, 20% avoid), hill
  (+1 range for bow/tome), river (impassable), fort (+3 DEF, heals 4/turn),
  banner tile (seize it to win map 2)
- **Cooldown abilities that combine**: Shieldwall taunt, archer Volley,
  Ember Nova AoE, cleric Mend, Piercing Dash
- **Enemy AI** that focuses weak heroes, respects taunts, takes cover in
  forest/forts and keeps ranged units out of melee
- **Campaign**: 3 escalating maps, gold + war-camp shop (weapons, armor,
  vitality, boots, revive), XP levels, **permadeath toggle**, localStorage save
- **Daily Skirmish**: date-seeded map, same for everyone, scored best saved
- Initiative ribbon (speed order), generated WebAudio SFX, pause/help
  overlay, keyboard + mouse, fully offline, no assets

## How to play

1. Click a hero — **blue tiles** are movement (terrain costs apply), **red
   tiles** are attack range. Click a blue tile to move, a red foe to attack.
2. Check the **forecast panel** first: DMG / HIT / CRIT / counter.
3. Press **Q** (or the ★ button) for the hero's ability, **Wait** to hold,
   **Space / END TURN** when everyone has acted. Tab cycles heroes,
   WASD/arrows move the cursor, Enter selects, Esc cancels, P pause, M mute.
4. Win by routing the enemy, seizing the banner, or felling the Warden.
   Spend gold in the shop between maps — and revive the fallen, if you can
   afford it, before permadeath takes them for good.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or open `game/index.html` directly in a browser. Screenshots are staged
deterministically with `?shot=cover|campaign|ability|victory`.

## Tests

```sh
node tests/logic.test.mjs
```

Game rules live in `game/src/tactics-logic.js` (pure, DOM-free) and are
imported by both the browser game and the Node tests, so what is tested is
what is played. `main.ts` (Node 22, stdlib only) copies `game/` +
`screenshots/` to `/output` (or `MAKEFUN_OUTPUT_DIR`) and writes
`dossier.json` via the vendored make.fun library.
