# makefun-best-fishing-game

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/CarmyLevi/makefun-best-fishing-game/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/CarmyLevi/makefun-best-fishing-game/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

**Tide & Timber — A Fishing Day** is a complete, original fishing game that plays offline in a desktop browser from its own static files. Cast a line across four spots (Willow Pond, Heron River, Mirror Lake, Salt Pier), hook 36 species across five rarity tiers — including five legendaries, shiny variants, and trophy fish — and fight each catch on a tension reel-in: manage the tension zones, watch the fish's stamina and distance, and don't snap the line. Every day one legendary stalks a spot as a **Legendary Shadow**: hook it inside its window for a 3-phase boss fight (Circling → Fury → Last Stand) with breaching leaps and a boss HP bar. Every fish also adds weight to the daily **Weigh-In tournament** against five AI anglers, boss trophies swim forever in your **Aquarium**, and **weather fronts** (storm whitecaps and rain rings, drifting fog banks, golden calms) roll through and bend the bite. Sell your creel at the shop, upgrade five gear lines, unlock new spots, fill the logbook, and chase the daily earnings goal and three seeded daily orders. A day runs 6AM–8PM with seven weather states, golden-hour dusk with lit dock lanterns, procedural WebAudio sound, and a localStorage save.

## How to play

- **Cast**: hold to charge power, release to cast — the line arcs out and the bobber lands with a splash.
- **Hook**: watch the bobber; when it dips, strike inside the hook window. A perfect hook stuns the fish (−15% stamina).
- **Reel**: hold to reel, ease off to let line out. Keep tension in the safe/strained zones — red-zone tension snaps the line, and too much slack lets the fish shake off. Bigger fish surge; tire them out before they reach the reeds.
- **The day**: you fish from 6AM to 8PM. Sell your creel at the shop, spend on gear upgrades and new spots, and finish the three daily orders for bonus cash. Hit the day's earnings goal before dusk to bank a bonus; your logbook and records carry over between days.
- **Legendary Shadow**: the HUD shows today's shadow window and spot. Cast there during the window — the giant silhouette cruising under the surface is your warning. Boss phases surge harder, kick distance back, and regenerate stamina if you rest too long. Land one and it joins your aquarium.
- **Weigh-In tournament**: your total landed kg ranks live against five AI rivals; first place at day end pays the prize purse.
- **Aquarium (A)**: keep up to 12 caught species as swimming trophies, with the tournament leaderboard beside the tank. **Logbook (L)** tracks all 36 species.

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
