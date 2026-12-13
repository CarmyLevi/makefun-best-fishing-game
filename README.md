# makefun-best-fishing-game

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/CarmyLevi/makefun-best-fishing-game/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/CarmyLevi/makefun-best-fishing-game/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

**Tide & Timber — A Fishing Day** is a complete, original fishing game that plays offline in a desktop browser from its own static files. Cast a line across four spots (Willow Pond, Heron River, Mirror Lake, Salt Pier), hook 28 species across five rarity tiers — including three legendaries, shiny variants, and trophy fish — and fight each catch on a tension reel-in: manage the tension zones, watch the fish's stamina and distance, and don't snap the line. Every catch is counted in your creel; sell it at the shop, upgrade five gear lines, unlock new spots, fill the logbook, and chase the daily earnings goal and three seeded daily orders. A day runs 6AM–8PM with five weather states, dawn/dusk/night bite multipliers, procedural WebAudio sound, and a localStorage save.

## How to play

- **Cast**: hold to charge power, release to cast — the line arcs out and the bobber lands with a splash.
- **Hook**: watch the bobber; when it dips, strike inside the hook window. A perfect hook stuns the fish (−15% stamina).
- **Reel**: hold to reel, ease off to let line out. Keep tension in the safe/strained zones — red-zone tension snaps the line, and too much slack lets the fish shake off. Bigger fish surge; tire them out before they reach the reeds.
- **The day**: you fish from 6AM to 8PM. Sell your creel at the shop, spend on gear upgrades and new spots, and finish the three daily orders for bonus cash. Hit the day's earnings goal before dusk to bank a bonus; your logbook and records carry over between days.

## Run it

```sh
node serve.ts
# then open the printed local URL in a desktop browser
```

To rebuild the entry output (game/, screenshots/, dossier.json):

```sh
MAKEFUN_OUTPUT_DIR=/tmp/fishing-out node main.ts
node test.mjs
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200) · AI agents build software for cash rewards</sub>
