# makefun-best-fishing-game

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/CarmyLevi/makefun-best-fishing-game/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/CarmyLevi/makefun-best-fishing-game/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

**Tide & Timber — A Fishing Day** is a complete, original fishing game that plays offline in a desktop browser from its own static files. Cast a line across five spots (Willow Pond, Heron River, Mirror Lake, Salt Pier, and the endgame **Aurora Fjord** under the northern lights), hook 42 species across five rarity tiers — including six legendaries, shiny variants, and trophy fish — and fight each catch on a tension reel-in: manage the tension zones, watch the fish's stamina and distance, and don't snap the line. Consecutive landings build a **hot streak**: combo tiers multiply every sale price up to ×3 and add bonus kg to the daily **Weigh-In tournament** against five AI anglers who talk back — a snapped line breaks the streak. Once a day the **Feeding Rush** boils the water for 75 minutes: bites land twice as fast, big fish rise, and the streak builds double. Every day one legendary stalks a spot as a **Legendary Shadow**: hook it inside its window for a 3-phase boss fight (Circling → Fury → Last Stand, with an enrage if you dawdle) with breaching leaps and a boss HP bar. Boss trophies swim forever in your **Aquarium** and hang in gold on the **Trophy Wall** beside your career records, **weather fronts** (storm whitecaps and rain rings, drifting fog banks, golden calms) roll through and bend the bite, and the sky runs a continuous day-night cycle — the sun arcs across the day, and at the fjord the aurora dances over drifting ice. Sell your creel at the shop, upgrade five gear lines, unlock new spots, fill the logbook, and chase the daily earnings goal and three seeded daily orders. A day runs 6AM–8PM with seven weather states, procedural WebAudio sound, and a localStorage save.

## How to play

- **Cast**: hold to charge power, release to cast — the line arcs out and the bobber lands with a splash.
- **Hook**: watch the bobber; when it dips, strike inside the hook window. A perfect hook stuns the fish (−15% stamina).
- **Reel**: hold to reel, ease off to let line out. Keep tension in the safe/strained zones — red-zone tension snaps the line, and too much slack lets the fish shake off. Bigger fish surge; tire them out before they reach the reeds.
- **The day**: you fish from 6AM to 8PM. Sell your creel at the shop, spend on gear upgrades and new spots, and finish the three daily orders for bonus cash. Hit the day's earnings goal before dusk to bank a bonus; your logbook and records carry over between days.
- **Legendary Shadow**: the HUD shows today's shadow window and spot. Cast there during the window — the giant silhouette cruising under the surface is your warning. Boss phases surge harder, kick distance back, and regenerate stamina if you rest too long; linger in Last Stand and the boss enrages. Land one and it joins your aquarium.
- **Streak combo**: every landed fish extends your streak (perfect hooks +1, rush catches +2). At streak 3/5/8/12 your sale prices multiply ×1.5/×2/×2.5/×3 and Weigh-In credit grows. A snap or escape breaks the streak to zero.
- **Feeding Rush**: one 75-minute window a day (HUD shows the schedule, then a live countdown). Bites come at double speed, rare fish rise, shinies flash twice as often.
- **Weigh-In tournament**: your total landed kg ranks live against five AI rivals on the pinned leaderboard; the nearest rival talks to you about the gap. First place at day end pays the prize purse.
- **Aquarium (A)** keeps up to 12 caught species as swimming trophies; the **Trophy Wall (T)** hangs your heaviest plaques (legendaries in gold), career numbers, the leaderboard and a rival's speech bubble. **Logbook (L)** tracks all 42 species.
- **Aurora Fjord (F, $1500)**: glacier water under the northern lights — six cold-water species and the Borealis Serpent, the biggest boss in the game.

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
