# Bannerfall Tactics — design doc

Title pitch v2: **Bannerfall Tactics v2 — Forecast Every Strike, Hold the
Banner, Permadeath Campaign Across Three Maps**

v2 iteration (after round-3 rank 3,628/11,154): units enlarged with class-icon
badges and thick team rings (blue heroes, red foes), textured terrain
(grass tufts, dirt patches, shaded hills, foamy river, glowing banner),
bigger name/HP labels, and four distinct screenshot scenes — ford forecast,
war-camp shop with a fallen hero, Ember Nova in the Ashen Keep, and the
banner seize against the Warden.

## Competitor bar
Top entries in these game bounties show deep systems in screenshots that stay
readable shrunk: chunky units, huge HP numbers, obvious range overlays, a
visible turn order. A thin grid demo loses. So: screenshot-first rendering
(64px tiles, thick outlines, 18px+ HP numbers), and every screenshot shows
several systems at once (grid + move/attack overlay + initiative ribbon +
forecast panel).

## Systems
- 10x8 grid, 5 hero classes (Knight, Archer, Mage, Cleric, Lancer) with
  distinct silhouettes, weapons, ranges and a cooldown ability each
  (Shieldwall, Volley, Ember Nova AoE, Mend, Piercing Dash).
- Terrain: forest (+defense, -enemy hit), hill (+1 range for ranged, +def),
  river (impassable), fort (heal 4/turn, +def), banner tile (seize to win).
- Forecast combat: damage / hit% / crit% / counterattack preview before
  committing; misses explain themselves in the log ("missed — forest cover").
- Enemy AI: advances, focuses weak heroes, prefers forest/fort tiles,
  ranged units keep distance, boss holds the banner.
- 3-map campaign with escalating squads, gold + between-map shop
  (weapon, armor, potion, revive), XP levels, permadeath toggle.
- Daily seeded skirmish (same map for everyone that day), localStorage save.
- Initiative ribbon (speed order), WebAudio SFX, pause/help, keyboard+mouse.

## Screenshot plan (1280x720, readable at 384px)
1. cover: mid-battle, blue move tiles + red attack tiles + forecast panel +
   initiative ribbon + terrain legend.
2. campaign: map select + shop + squad cards with levels/permadeath state.
3. ability: Ember Nova AoE tiles lit, cooldown chips, enemy HP dropping.
4. victory: results, gold/XP earned, fallen heroes, next-map button.
