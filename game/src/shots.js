// Screenshot scenes. When the page opens with ?shot=<name>, the game boots
// straight into a staged, deterministic moment so the four entry screenshots
// are real renders of the game's own code. The v5 cover sells the SYSTEMS,
// not just the scenery: a full-moon Aurora Fjord boss breach with the moon
// dial, ice sonar, crafting bench strip, fish-card album strip, combo pill,
// Feeding Rush countdown, live Weigh-In leaderboard and 3-phase boss panel
// all readable at a glance. Then a storm-front enraged phase-3 fight, the
// 48-card album with rarity frames, and the crafting bench with a Tier-3
// lure ready to craft. Ambient motion uses a fixed clock in shot mode.

import { Rng } from './rng.js';
import { SPECIES_BY_ID } from './fish-data.js';
import { SPOTS_BY_ID } from './spots.js';
import { newBossFight } from './minigame.js';
import { gearStats } from './economy.js';
import { recordCatch, keepInAquarium, tournamentForDay, MOON_PHASES } from './state.js';

export function shotFromUrl(search) {
  const params = new URLSearchParams(search);
  return params.get('shot');
}

function stageState(state) {
  state.day = 7;
  state.minute = 19 * 60 + 24; // night at the fjord: aurora overhead, moon up
  state.money = 2840;
  state.weather = 'clear';
  state.spotId = 'fjord';
  state.unlockedSpots = ['pond', 'river', 'lake', 'pier', 'fjord'];
  state.gear = { rod: 3, lure: 2, bait: 2, line: 3, creel: 2 };
  state.earnedToday = 1150;
  state.front = null;
  state.boss = { speciesId: 'borealis', spotId: 'fjord', startMinute: 18 * 60 + 30, endMinute: 20 * 60, phases: 3 };
  state.rush = { startMinute: 18 * 60 + 55, endMinute: 20 * 60 };
  state.tournament = tournamentForDay(state.seed, state.day);
  state.bossWins = 3;
  state.tourneyWins = 2;
  const rng = new Rng('shot-stage');
  const staged = [
    { speciesId: 'perch', weightKg: 0.42, lengthCm: 21, shiny: false, trophy: false },
    { speciesId: 'carp', weightKg: 3.8, lengthCm: 58, shiny: false, trophy: true },
    { speciesId: 'koi', weightKg: 2.4, lengthCm: 49, shiny: true, trophy: true },
    { speciesId: 'pike', weightKg: 4.6, lengthCm: 82, shiny: false, trophy: true },
    { speciesId: 'ghostcarp', weightKg: 9.8, lengthCm: 98, shiny: false, trophy: true, boss: true },
    { speciesId: 'char', weightKg: 1.3, lengthCm: 38, shiny: false, trophy: false },
    { speciesId: 'glacierpike', weightKg: 5.9, lengthCm: 84, shiny: false, trophy: true },
    { speciesId: 'moonlitcod', weightKg: 4.4, lengthCm: 66, shiny: true, trophy: false },
    { speciesId: 'prismsalmon', weightKg: 7.6, lengthCm: 96, shiny: true, trophy: true },
    { speciesId: 'sturgeon', weightKg: 9.4, lengthCm: 118, shiny: false, trophy: false },
    { speciesId: 'stormking', weightKg: 19.2, lengthCm: 164, shiny: false, trophy: true, boss: true },
    { speciesId: 'borealis', weightKg: 24.5, lengthCm: 196, shiny: true, trophy: true, boss: true },
    { speciesId: 'arowana', weightKg: 2.8, lengthCm: 66, shiny: false, trophy: true },
    { speciesId: 'walleye', weightKg: 3.1, lengthCm: 58, shiny: false, trophy: false },
    { speciesId: 'crescentdace', weightKg: 0.24, lengthCm: 16, shiny: false, trophy: false },
    { speciesId: 'moonperch', weightKg: 1.2, lengthCm: 34, shiny: true, trophy: false },
    { speciesId: 'eclipseel', weightKg: 2.6, lengthCm: 82, shiny: false, trophy: true },
    { speciesId: 'gibbousgrouper', weightKg: 4.8, lengthCm: 64, shiny: false, trophy: false },
    { speciesId: 'lunamackerel', weightKg: 0.9, lengthCm: 34, shiny: false, trophy: false },
    { speciesId: 'auroraghost', weightKg: 3.6, lengthCm: 58, shiny: true, trophy: true },
    { speciesId: 'smelt', weightKg: 0.18, lengthCm: 14, shiny: false, trophy: false },
    { speciesId: 'bass', weightKg: 2.6, lengthCm: 48, shiny: false, trophy: false },
    { speciesId: 'trout', weightKg: 1.1, lengthCm: 34, shiny: false, trophy: false },
    { speciesId: 'salmon', weightKg: 5.4, lengthCm: 82, shiny: false, trophy: true },
    { speciesId: 'tuna', weightKg: 8.8, lengthCm: 104, shiny: false, trophy: false },
    { speciesId: 'angler', weightKg: 4.2, lengthCm: 58, shiny: false, trophy: false },
  ];
  for (const c of staged) recordCatch(state, c);
  // the staged legendaries live in the logbook/aquarium, not today's creel;
  // creel prices read at base so the HUD total stays believable
  state.creel = state.creel.filter((c) => SPECIES_BY_ID[c.speciesId].rarity < 5);
  for (const c of state.creel) c.comboMult = 1;
  state.totalEarned = 12480;
  // a hot streak in progress, and a Weigh-In lead worth defending
  state.streak = 9;
  state.bestStreak = 11;
  state.perfectHooks = 6;
  const bestRival = Math.max(...state.tournament.rivals.map((r) => r.kg));
  state.tourneyKg = Math.round((bestRival + 2.3) * 10) / 10;
  state.tourneyBest = 7.6;
  state.bossWins = 3;
  for (const id of ['koi', 'arowana', 'prismsalmon', 'glacierpike', 'moonlitcod', 'borealis']) keepInAquarium(state, id);
  // v5 staging: full moon overhead, a drilled ice hole on the sonar, a
  // Tier-2 Glow Spoon equipped with the Tier-3 Aurora Prism ready to craft,
  // and fresh NEW stamps on tonight's moon species in the album
  state.moon = MOON_PHASES[4];
  state.ice = { drilled: true, holeDepth: 4.2, targetDepth: 2.6, holes: 1 };
  state.parts = { scale: 16, fin: 11, glow: 5, prism: 2 };
  state.craftedLures = [1, 2];
  state.equippedLure = 2;
  state.albumNew = ['moonperch', 'auroraghost', 'eclipseel'];
  void rng;
  return state;
}

export function applyShot(view, shot) {
  const { state } = view;
  stageState(state);
  view.spot = SPOTS_BY_ID[state.spotId];
  view.t = 12.5;
  view.ambientFish = [
    { species: SPECIES_BY_ID.char, x: 620, y: 600, size: 62, flip: false },
    { species: SPECIES_BY_ID.moonlitcod, x: 1020, y: 540, size: 70, flip: true },
    { species: SPECIES_BY_ID.smelt, x: 520, y: 660, size: 40, flip: false },
  ];
  if (shot === 'cover') {
    // The systems cover: full-moon night at the Aurora Fjord, the Borealis
    // Serpent breaching huge under the northern lights, line taut to its
    // mouth — moon dial, ice sonar, bench strip, album strip, combo pill,
    // rush countdown, live leaderboard and boss panel all on screen.
    view.screen = 'play';
    view.bobber = { x: 745, y: 528 };
    const fight = newBossFight({ speciesId: 'borealis', weightKg: 24.5, lengthCm: 196, shiny: false, trophy: true, boss: true }, gearStats(state.gear));
    fight.tension = 0.68;
    fight.stamina = fight.maxStamina * 0.55;
    fight.phase = 2;
    fight.distance = 18.4;
    fight.surging = true;
    view.fight = fight;
    view.leap = { speciesId: 'borealis', x: 815, y: 415, size: 258, flip: true, shiny: false };
    view.banner = '👁 BOREALIS SERPENT — PHASE 2: FURY!';
    view.hint = '';
  } else if (shot === 'fight') {
    // Storm-front enraged phase-3 boss fight at the lake: whitecaps, rain
    // rings, Last Stand held too long — the boss has enraged.
    state.spotId = 'lake';
    view.spot = SPOTS_BY_ID.lake;
    state.minute = 17 * 60 + 40;
    state.front = { kind: 'storm', startMinute: 17 * 60, endMinute: 19 * 60 + 30 };
    state.weather = 'storm';
    state.rush = { startMinute: 9 * 60, endMinute: 10 * 60 + 15 };
    state.boss = { speciesId: 'stormking', spotId: 'lake', startMinute: 17 * 60 + 30, endMinute: 19 * 60 + 30, phases: 3 };
    state.streak = 4;
    view.screen = 'play';
    view.bobber = { x: 820, y: 515 };
    const fight = newBossFight({ speciesId: 'stormking', weightKg: 19.2, lengthCm: 164, shiny: false, trophy: true, boss: true }, gearStats(state.gear));
    fight.tension = 0.84;
    fight.stamina = fight.maxStamina * 0.22;
    fight.phase = 3;
    fight.phaseTime = 47;
    fight.distance = 11.8;
    fight.surging = true;
    view.fight = fight;
    view.leap = { speciesId: 'stormking', x: 880, y: 445, size: 205, flip: true, shiny: false };
    view.banner = '🔥 ENRAGED — FINISH IT NOW!';
  } else if (shot === 'trophy') {
    view.screen = 'trophy';
  } else if (shot === 'album') {
    // The 48-card album: rarity frames, NEW stamps on tonight's moon
    // species, per-rarity completion bars.
    view.screen = 'album';
  } else if (shot === 'craft') {
    // The crafting bench: parts wallet full, Tier-3 Aurora Prism ready.
    view.screen = 'craft';
  } else if (shot === 'aquarium') {
    view.screen = 'aquarium';
  } else if (shot === 'catch') {
    // Combo-boosted legendary catch: shiny Borealis at streak 12 (x3).
    view.screen = 'caught';
    view.bobber = { x: 700, y: 520 };
    view.leap = { speciesId: 'borealis', x: 478, y: 452, size: 150, flip: false, shiny: true };
    const fish = { speciesId: 'borealis', weightKg: 24.5, lengthCm: 196, shiny: true, trophy: true, boss: true, comboMult: 3, streak: 12, parts: { scale: 3, fin: 2, glow: 2, prism: 2 } };
    view.lastCatch = { fish, isRecord: true, isNew: true, wasBoss: true, streak: 12, comboMult: 3 };
    state.streak = 12;
    state.bestStreak = 12;
  } else if (shot === 'shop') {
    view.screen = 'shop';
    view.summary = { day: 7, earned: 1150, goal: 1100, goalMet: true, caught: 14, money: 2840, speciesKnown: 14 };
  }
  return view;
}
