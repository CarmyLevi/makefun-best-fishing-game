// Screenshot scenes. When the page opens with ?shot=<name>, the game boots
// straight into a staged, deterministic moment so the four entry screenshots
// are real renders of the game's own code: a golden-hour boss breach on the
// cover, a storm-front phase-3 boss fight, the aquarium with the tournament
// leaderboard, and a legendary boss catch card. Ambient motion uses a fixed
// clock in shot mode.

import { Rng } from './rng.js';
import { SPECIES_BY_ID } from './fish-data.js';
import { SPOTS_BY_ID } from './spots.js';
import { newBossFight } from './minigame.js';
import { gearStats } from './economy.js';
import { recordCatch, keepInAquarium, tournamentForDay } from './state.js';

export function shotFromUrl(search) {
  const params = new URLSearchParams(search);
  return params.get('shot');
}

function stageState(state) {
  state.day = 5;
  state.minute = 18 * 60 + 12; // golden-hour dusk: lanterns lit, sun on the water
  state.money = 1240;
  state.weather = 'golden';
  state.spotId = 'lake';
  state.unlockedSpots = ['pond', 'river', 'lake', 'pier'];
  state.gear = { rod: 2, lure: 2, bait: 2, line: 2, creel: 2 };
  state.earnedToday = 486;
  state.front = { kind: 'golden', startMinute: 17 * 60, endMinute: 19 * 60 + 30 };
  state.boss = { speciesId: 'ghostcarp', spotId: 'lake', startMinute: 17 * 60 + 30, endMinute: 19 * 60 + 30, phases: 3 };
  state.tournament = tournamentForDay(state.seed, state.day);
  state.tourneyKg = 18.4;
  state.tourneyBest = 4.6;
  state.bossWins = 2;
  state.tourneyWins = 1;
  const rng = new Rng('shot-stage');
  const staged = [
    { speciesId: 'perch', weightKg: 0.42, lengthCm: 21, shiny: false, trophy: false },
    { speciesId: 'carp', weightKg: 3.8, lengthCm: 58, shiny: false, trophy: true },
    { speciesId: 'bass', weightKg: 1.9, lengthCm: 44, shiny: true, trophy: false },
    { speciesId: 'bream', weightKg: 1.1, lengthCm: 33, shiny: false, trophy: false },
    { speciesId: 'tench', weightKg: 1.6, lengthCm: 38, shiny: false, trophy: false },
    { speciesId: 'koi', weightKg: 2.4, lengthCm: 49, shiny: true, trophy: true },
    { speciesId: 'pike', weightKg: 4.6, lengthCm: 82, shiny: false, trophy: true },
    { speciesId: 'zander', weightKg: 2.2, lengthCm: 52, shiny: false, trophy: false },
    { speciesId: 'walleye', weightKg: 3.1, lengthCm: 58, shiny: false, trophy: false },
    { speciesId: 'arowana', weightKg: 2.8, lengthCm: 66, shiny: false, trophy: true },
    { speciesId: 'sunfish', weightKg: 0.7, lengthCm: 24, shiny: true, trophy: false },
    { speciesId: 'sturgeon', weightKg: 9.4, lengthCm: 118, shiny: false, trophy: false },
  ];
  for (const c of staged) recordCatch(state, c);
  state.tourneyKg = 18.4;
  state.tourneyBest = 4.6;
  state.bossWins = 2;
  for (const id of ['koi', 'arowana', 'pike', 'sturgeon', 'walleye', 'sunfish']) keepInAquarium(state, id);
  void rng;
  return state;
}

export function applyShot(view, shot) {
  const { state } = view;
  stageState(state);
  view.spot = SPOTS_BY_ID[state.spotId];
  view.t = 12.5;
  view.ambientFish = [
    { species: SPECIES_BY_ID.carp, x: 760, y: 560, size: 74, flip: false },
    { species: SPECIES_BY_ID.perch, x: 980, y: 500, size: 46, flip: true },
    { species: SPECIES_BY_ID.bass, x: 560, y: 620, size: 60, flip: false },
  ];
  if (shot === 'cover') {
    // Golden-hour boss breach: the Mirror Ghost Carp launches clear of the
    // water at dusk, lanterns lit, tension panel + banner + orders on screen.
    view.screen = 'play';
    view.bobber = { x: 790, y: 505 };
    const fight = newBossFight({ speciesId: 'ghostcarp', weightKg: 9.8, lengthCm: 98, shiny: false, trophy: true, boss: true }, gearStats(state.gear));
    fight.tension = 0.66;
    fight.stamina = fight.maxStamina * 0.58;
    fight.phase = 2;
    fight.distance = 16.2;
    fight.surging = true;
    view.fight = fight;
    view.leap = { speciesId: 'ghostcarp', x: 845, y: 438, size: 185, flip: true, shiny: false };
    view.banner = '👁 LEGENDARY SHADOW — MIRROR GHOST CARP!';
    view.hint = '';
  } else if (shot === 'fight') {
    // Storm-front phase-3 boss fight: whitecaps, rain rings, Last Stand.
    state.front = { kind: 'storm', startMinute: 17 * 60, endMinute: 19 * 60 + 30 };
    state.weather = 'storm';
    state.boss = { speciesId: 'stormking', spotId: 'lake', startMinute: 17 * 60 + 30, endMinute: 19 * 60 + 30, phases: 3 };
    view.screen = 'play';
    view.bobber = { x: 820, y: 515 };
    const fight = newBossFight({ speciesId: 'stormking', weightKg: 17.5, lengthCm: 152, shiny: false, trophy: true, boss: true }, gearStats(state.gear));
    fight.tension = 0.82;
    fight.stamina = fight.maxStamina * 0.24;
    fight.phase = 3;
    fight.distance = 11.8;
    fight.surging = true;
    view.fight = fight;
    view.leap = { speciesId: 'stormking', x: 880, y: 452, size: 160, flip: true, shiny: false };
    view.banner = '👁 PHASE 3: LAST STAND!';
  } else if (shot === 'aquarium') {
    view.screen = 'aquarium';
  } else if (shot === 'catch') {
    view.screen = 'caught';
    view.bobber = { x: 760, y: 512 };
    view.leap = { speciesId: 'ghostcarp', x: 430, y: 470, size: 120, flip: false, shiny: true };
    const fish = { speciesId: 'ghostcarp', weightKg: 9.8, lengthCm: 98, shiny: true, trophy: true, boss: true };
    view.lastCatch = { fish, isRecord: true, isNew: true, wasBoss: true };
  } else if (shot === 'shop') {
    view.screen = 'shop';
    view.summary = { day: 5, earned: 486, goal: 820, goalMet: false, caught: 12, money: 1240, speciesKnown: 12 };
  }
  return view;
}
