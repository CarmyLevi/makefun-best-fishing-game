// Game state: one plain object the renderer reads and the loop mutates. Save/load is pure JSON
// shaping so tests can round-trip it without a browser.

import { createRng } from "./rng.js";
import { deriveStats, generateQuests, dayGoal } from "./economy.js";
import { WEATHERS, phaseForHour } from "./spots.js";

export const SAVE_KEY = "tide-and-timber-save-v1";
export const DAY_START_MIN = 6 * 60;   // 6:00 AM
export const DAY_END_MIN = 20 * 60;    // 8:00 PM

export function createState(seed) {
  const rng = createRng(seed);
  const s = {
    seed,
    rng,
    screen: "title",        // title | play | paused | help
    phase: "aim",           // aim | casting | waiting | bite | fight | caught | shop | log | dayend
    day: 1,
    clockMin: DAY_START_MIN,
    weatherIndex: 0,
    money: 40,
    spotId: "pond",
    unlockedSpots: ["pond"],
    owned: { rod: 0, line: 0, lure: 0, bait: 0, creel: 0 },
    creel: [],              // today's unsold catches
    dayCatches: [],         // every catch today (for the day summary)
    dayEarnings: 0,
    lifetimeCatches: 0,
    lifetimeEarnings: 0,
    castsToday: 0,
    perfectHook: false,
    chargeGate: false,      // true until the reel input is released after a screen change
    logbook: {},            // speciesId -> { count, bestKg, bestCm, shiny }
    quests: [],
    aimAngle: -0.7,         // radians from horizontal, negative = up
    power: 0,               // 0..1 while charging
    charging: false,
    cast: null,             // { x, y, vx, vy, t } while the lure flies
    bobber: null,           // { x, y, depth, biteAt, nibbleAt }
    hooked: null,           // rolled fish while waiting/biting/fighting
    fight: null,            // minigame state while fighting
    lastCatch: null,
    message: "",
    messageT: 0,
    time: 0,                // total elapsed seconds (animation clock)
    shopSelection: 0,
    logScroll: 0,
    particles: [],
    ambientFish: [],
    biteFlash: 0,
    snapFlash: 0,
  };
  s.quests = generateQuests(createRng(seed ^ 0x9e3779b9), s.unlockedSpots);
  seedAmbient(s);
  return s;
}

export function statsOf(s) { return deriveStats(s.owned); }
export function weatherOf(s) { return WEATHERS[s.weatherIndex % WEATHERS.length]; }
export function phaseOf(s) { return phaseForHour(s.clockMin / 60); }
export function goalOf(s) { return dayGoal(s.day); }

export function seedAmbient(s) {
  s.ambientFish = [];
  for (let i = 0; i < 7; i++) {
    s.ambientFish.push({
      x: s.rng.range(320, 1240), y: s.rng.range(470, 720),
      vx: s.rng.range(-14, 14) || 8, size: s.rng.range(14, 34),
      hue: s.rng.int(0, 360), wob: s.rng.range(0, 6.28),
    });
  }
}

export function advanceClock(s, minutes) {
  s.clockMin += minutes;
  // Weather drifts roughly every two in-game hours.
  if (s.rng.chance(minutes / 130)) s.weatherIndex = s.rng.int(0, WEATHERS.length - 1);
  return s.clockMin >= DAY_END_MIN;
}

export function recordCatch(s, rec) {
  s.creel.push(rec);
  s.dayCatches.push(rec);
  s.lifetimeCatches += 1;
  const entry = s.logbook[rec.speciesId] || { count: 0, bestKg: 0, bestCm: 0, shiny: false };
  entry.count += 1;
  entry.bestKg = Math.max(entry.bestKg, rec.kg);
  entry.bestCm = Math.max(entry.bestCm, rec.cm);
  entry.shiny = entry.shiny || rec.shiny;
  s.logbook[rec.speciesId] = entry;
  return entry;
}

export function sellCreel(s, valueOf) {
  let total = 0;
  for (const rec of s.creel) total += valueOf(rec);
  s.money += total;
  s.dayEarnings += total;
  s.lifetimeEarnings += total;
  const n = s.creel.length;
  s.creel = [];
  return { total, count: n };
}

export function startNextDay(s) {
  s.day += 1;
  s.clockMin = DAY_START_MIN;
  s.dayCatches = [];
  s.dayEarnings = 0;
  s.castsToday = 0;
  s.lastCatch = null;
  s.phase = "aim";
  s.quests = generateQuests(createRng((s.seed ^ (s.day * 2654435761)) >>> 0), s.unlockedSpots);
  s.weatherIndex = s.rng.int(0, WEATHERS.length - 1);
  seedAmbient(s);
}

// ---- persistence (pure shaping; storage access lives in main.js) ----
export function serializeSave(s) {
  return {
    v: 1, seed: s.seed, day: s.day, money: s.money, spotId: s.spotId,
    unlockedSpots: s.unlockedSpots.slice(), owned: { ...s.owned },
    logbook: JSON.parse(JSON.stringify(s.logbook)),
    lifetimeCatches: s.lifetimeCatches, lifetimeEarnings: s.lifetimeEarnings,
  };
}

export function applySave(s, data) {
  if (!data || data.v !== 1) return false;
  s.day = Math.max(1, data.day | 0);
  s.money = Math.max(0, data.money | 0);
  s.spotId = data.spotId || "pond";
  s.unlockedSpots = Array.isArray(data.unlockedSpots) && data.unlockedSpots.length ? data.unlockedSpots.slice() : ["pond"];
  s.owned = { rod: 0, line: 0, lure: 0, bait: 0, creel: 0, ...(data.owned || {}) };
  s.logbook = data.logbook || {};
  s.lifetimeCatches = data.lifetimeCatches | 0;
  s.lifetimeEarnings = data.lifetimeEarnings | 0;
  s.quests = generateQuests(createRng((s.seed ^ (s.day * 2654435761)) >>> 0), s.unlockedSpots);
  return true;
}
