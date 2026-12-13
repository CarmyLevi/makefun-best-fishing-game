// Screenshot scenes. When the page opens with ?shot=<name>, the game boots
// straight into a staged, deterministic moment so the four entry screenshots
// are real renders of the game's own code: a cast with a fish under the bobber,
// a mid-fight reel-in, a catch card over the logbook, and the shop with the
// day summary. Ambient motion uses a fixed clock in shot mode.

import { Rng } from './rng.js';
import { SPECIES_BY_ID } from './fish-data.js';
import { SPOTS_BY_ID } from './spots.js';
import { newFight } from './minigame.js';
import { gearStats } from './economy.js';
import { recordCatch } from './state.js';

export function shotFromUrl(search) {
  const params = new URLSearchParams(search);
  return params.get('shot');
}

function stageState(state) {
  state.day = 3;
  state.minute = 9 * 60 + 24;
  state.money = 486;
  state.weather = 'golden';
  state.spotId = 'lake';
  state.unlockedSpots = ['pond', 'river', 'lake'];
  state.gear = { rod: 2, lure: 2, bait: 1, line: 2, creel: 1 };
  state.earnedToday = 214;
  const rng = new Rng('shot-stage');
  const staged = [
    { speciesId: 'perch', weightKg: 0.42, lengthCm: 21, shiny: false, trophy: false },
    { speciesId: 'carp', weightKg: 3.8, lengthCm: 58, shiny: false, trophy: true },
    { speciesId: 'bass', weightKg: 1.9, lengthCm: 44, shiny: true, trophy: false },
    { speciesId: 'bream', weightKg: 1.1, lengthCm: 33, shiny: false, trophy: false },
    { speciesId: 'tench', weightKg: 1.6, lengthCm: 38, shiny: false, trophy: false },
    { speciesId: 'minnow', weightKg: 0.05, lengthCm: 6, shiny: false, trophy: false },
    { speciesId: 'roach', weightKg: 0.3, lengthCm: 16, shiny: false, trophy: false },
    { speciesId: 'pikelet', weightKg: 0.9, lengthCm: 36, shiny: false, trophy: false },
    { speciesId: 'zander', weightKg: 2.2, lengthCm: 52, shiny: false, trophy: false },
  ];
  for (const c of staged) recordCatch(state, c);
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
    view.screen = 'play';
    view.bobber = { x: 830, y: 512 };
    view.ambientFish.push({ species: SPECIES_BY_ID.carp, x: 842, y: 552, size: 66, flip: true });
    view.hint = 'A carp is circling the bobber…';
    view.message = 'Mirror Lake · cast 18m · depth 2.6m';
  } else if (shot === 'fight') {
    view.screen = 'play';
    view.bobber = { x: 860, y: 520 };
    const fight = newFight({ speciesId: 'pike', weightKg: 4.6, lengthCm: 82, shiny: false, trophy: true }, gearStats(state.gear));
    fight.tension = 0.58;
    fight.stamina = fight.maxStamina * 0.46;
    fight.distance = 14.5;
    fight.surging = true;
    view.fight = fight;
  } else if (shot === 'catch') {
    view.screen = 'caught';
    view.bobber = { x: 830, y: 512 };
    const fish = { speciesId: 'koi', weightKg: 2.4, lengthCm: 49, shiny: true, trophy: true };
    view.lastCatch = { fish, isRecord: true, isNew: true };
  } else if (shot === 'shop') {
    view.screen = 'shop';
    view.summary = { day: 3, earned: 214, goal: 540, goalMet: false, caught: 5, money: 486, speciesKnown: 9 };
  }
  return view;
}
