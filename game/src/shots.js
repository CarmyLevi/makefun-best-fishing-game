// Screenshot scenes. When the page opens with ?shot=<name>, the game boots
// straight into a staged, deterministic moment so the four entry screenshots
// are real renders of the game's own code. The v6 cover flips the v5 night
// scene to blazing daylight: the Sunspire Marlin breaches over the turquoise
// Sunlit Reef under a heatwave sun, regatta sails race the horizon, a squall
// front wall rolls in from the right, and the front-track forecast, harbor
// market strip, moon dial, bench, album, combo, rush, leaderboard and boss
// panel all read at a glance. Then a storm-surge enraged phase-3 fight, the
// harbor auction mid-bid, and the regatta results with the boat yard.
// Ambient motion uses a fixed clock in shot mode.

import { Rng } from './rng.js';
import { SPECIES_BY_ID } from './fish-data.js';
import { SPOTS_BY_ID } from './spots.js';
import { newBossFight } from './minigame.js';
import { gearStats } from './economy.js';
import { recordCatch, keepInAquarium, tournamentForDay, MOON_PHASES, startAuction, pushAuction } from './state.js';

export function shotFromUrl(search) {
  const params = new URLSearchParams(search);
  return params.get('shot');
}

function stageState(state) {
  state.day = 9;
  state.minute = 11 * 60 + 20; // blazing late morning on the Sunlit Reef
  state.money = 3420;
  state.weather = 'heatwave';
  state.spotId = 'reef';
  state.unlockedSpots = ['pond', 'river', 'lake', 'pier', 'fjord', 'reef'];
  state.gear = { rod: 3, lure: 2, bait: 2, line: 3, creel: 2 };
  state.earnedToday = 1480;
  state.front = null;
  // the squall is covering the Salt Pier and lands on the reef at 11:45 —
  // its rain wall shows on the horizon behind the heatwave glare
  state.frontTrack = {
    kind: 'squall',
    legs: [
      { spotId: 'pond', startMinute: 7 * 60 + 45, endMinute: 9 * 60 },
      { spotId: 'river', startMinute: 8 * 60 + 35, endMinute: 9 * 60 + 50 },
      { spotId: 'lake', startMinute: 9 * 60 + 25, endMinute: 10 * 60 + 40 },
      { spotId: 'pier', startMinute: 10 * 60 + 15, endMinute: 11 * 60 + 30 },
      { spotId: 'fjord', startMinute: 11 * 60 + 5, endMinute: 12 * 60 + 20 },
      { spotId: 'reef', startMinute: 11 * 60 + 55, endMinute: 13 * 60 + 10 },
    ],
  };
  state.market = { rarityMult: [1.1, 1.25, 1.42, 1.6, 1.85], hotSpeciesId: 'sailfish', hotMult: 2.4, trend: 'Epic fish are fetching top coin today' };
  state.boat = 2;
  state.boss = { speciesId: 'sunspire', spotId: 'reef', startMinute: 10 * 60 + 30, endMinute: 12 * 60 + 30, phases: 3 };
  state.rush = { startMinute: 11 * 60, endMinute: 12 * 60 + 15 };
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
    { speciesId: 'reefdamsel', weightKg: 0.22, lengthCm: 14, shiny: true, trophy: false },
    { speciesId: 'parrotfish', weightKg: 1.6, lengthCm: 42, shiny: false, trophy: true },
    { speciesId: 'trevally', weightKg: 4.7, lengthCm: 72, shiny: false, trophy: true },
    { speciesId: 'moray', weightKg: 5.4, lengthCm: 104, shiny: false, trophy: false },
    { speciesId: 'sailfish', weightKg: 11.4, lengthCm: 138, shiny: false, trophy: true },
    { speciesId: 'sunspire', weightKg: 21.8, lengthCm: 188, shiny: false, trophy: true, boss: true },
  ];
  for (const c of staged) recordCatch(state, c);
  // the staged legendaries live in the logbook/aquarium, not today's creel;
  // creel prices read at base and only the day's last 14 fish ride in the
  // livewell, so the HUD totals stay believable
  state.creel = state.creel.filter((c) => SPECIES_BY_ID[c.speciesId].rarity < 5).slice(-14);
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
  for (const id of ['koi', 'arowana', 'prismsalmon', 'glacierpike', 'moonlitcod', 'borealis', 'sunspire']) keepInAquarium(state, id);
  // v5 systems stay staged (full moon tonight, Tier-2 lure equipped with
  // Tier-3 ready, NEW stamps) while v6 adds the reef day: a hot market for
  // Sun Sailfish, a Regatta Sloop under you, and a live auction on the
  // sailfish lot for the market shot
  state.moon = MOON_PHASES[4];
  state.ice = { drilled: true, holeDepth: 4.2, targetDepth: 2.6, holes: 1 };
  state.parts = { scale: 16, fin: 11, glow: 5, prism: 2 };
  state.craftedLures = [1, 2];
  state.equippedLure = 2;
  state.albumNew = ['sailfish', 'sunspire', 'trevally'];
  state.regattaWins = 2;
  startAuction(state);
  pushAuction(state);
  pushAuction(state);
  void rng;
  return state;
}

export function applyShot(view, shot) {
  const { state } = view;
  stageState(state);
  view.spot = SPOTS_BY_ID[state.spotId];
  view.t = 12.5;
  view.ambientFish = [
    { species: SPECIES_BY_ID.parrotfish, x: 620, y: 600, size: 62, flip: false },
    { species: SPECIES_BY_ID.trevally, x: 1020, y: 540, size: 70, flip: true },
    { species: SPECIES_BY_ID.reefdamsel, x: 520, y: 660, size: 40, flip: false },
  ];
  if (shot === 'cover') {
    // The daylight systems cover: blazing heatwave noon on the Sunlit Reef,
    // the Sunspire Marlin breaching huge over turquoise water and coral,
    // regatta sails on the horizon, a squall wall rolling in — front-track
    // forecast, harbor market strip, moon dial, bench, album, combo pill,
    // rush countdown, live leaderboard and boss panel all on screen.
    view.screen = 'play';
    view.bobber = { x: 745, y: 528 };
    const fight = newBossFight({ speciesId: 'sunspire', weightKg: 21.8, lengthCm: 188, shiny: false, trophy: true, boss: true }, gearStats(state.gear));
    fight.tension = 0.68;
    fight.stamina = fight.maxStamina * 0.55;
    fight.phase = 2;
    fight.distance = 18.4;
    fight.surging = true;
    view.fight = fight;
    view.leap = { speciesId: 'sunspire', x: 815, y: 415, size: 258, flip: true, shiny: false };
    view.banner = '☀ SUNSPIRE MARLIN — PHASE 2: FURY!';
    view.hint = '';
  } else if (shot === 'fight') {
    // Storm-surge enraged phase-3 boss fight on the reef: the surge front is
    // covering the reef, whitecaps and downpour over the coral, Last Stand
    // held too long — the Sunspire has enraged.
    state.minute = 15 * 60 + 40;
    state.weather = 'stormsurge';
    state.frontTrack = {
      kind: 'stormsurge',
      legs: [
        { spotId: 'pond', startMinute: 10 * 60, endMinute: 11 * 60 + 15 },
        { spotId: 'river', startMinute: 10 * 60 + 50, endMinute: 12 * 60 + 5 },
        { spotId: 'lake', startMinute: 11 * 60 + 40, endMinute: 12 * 60 + 55 },
        { spotId: 'pier', startMinute: 12 * 60 + 30, endMinute: 13 * 60 + 45 },
        { spotId: 'fjord', startMinute: 13 * 60 + 20, endMinute: 14 * 60 + 35 },
        { spotId: 'reef', startMinute: 14 * 60 + 10, endMinute: 16 * 60 + 30 },
      ],
    };
    state.rush = { startMinute: 9 * 60, endMinute: 10 * 60 + 15 };
    state.boss = { speciesId: 'sunspire', spotId: 'reef', startMinute: 15 * 60, endMinute: 17 * 60, phases: 3 };
    state.streak = 4;
    view.screen = 'play';
    view.bobber = { x: 820, y: 515 };
    const fight = newBossFight({ speciesId: 'sunspire', weightKg: 21.8, lengthCm: 188, shiny: false, trophy: true, boss: true }, gearStats(state.gear));
    fight.tension = 0.84;
    fight.stamina = fight.maxStamina * 0.22;
    fight.phase = 3;
    fight.phaseTime = 47;
    fight.distance = 11.8;
    fight.surging = true;
    view.fight = fight;
    view.leap = { speciesId: 'sunspire', x: 880, y: 445, size: 205, flip: true, shiny: false };
    view.banner = '🔥 ENRAGED — FINISH IT NOW!';
  } else if (shot === 'market') {
    // The harbor auction mid-bid: hot-demand sailfish on the block, price
    // board up, buyers raising.
    view.screen = 'market';
  } else if (shot === 'regatta') {
    // Regatta results: your sloop takes the harbor cup, boat yard below.
    state.regattaDone = true;
    state.regattaResult = {
      rank: 1,
      prize: 400,
      playerSpeed: 97,
      boatName: 'Regatta Sloop',
      rows: [
        { name: 'You', speed: 97, you: true },
        { name: 'Captain Ivo', speed: 91, you: false },
        { name: 'Dame Sorrel', speed: 85, you: false },
        { name: 'Sister Wren', speed: 78, you: false },
        { name: 'Little Fen', speed: 69, you: false },
      ],
    };
    view.screen = 'regatta';
  } else if (shot === 'trophy') {
    view.screen = 'trophy';
  } else if (shot === 'album') {
    // The 54-card album: rarity frames, NEW stamps on today's reef species,
    // per-rarity completion bars.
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
    view.summary = { day: 9, earned: 1480, goal: 1380, goalMet: true, caught: 16, money: 3420, speciesKnown: 32 };
  }
  return view;
}
