// Game state: the day clock, weather, quests, logbook and save data.
// Pure functions where possible so Node tests can drive them without a browser;
// storage is an injected adapter (localStorage in the game, a Map in tests).

import { Rng, hashSeed } from './rng.js';
import { SPECIES, speciesAtSpot } from './fish-data.js';
import { SPOTS } from './spots.js';
import { dayGoal, questReward } from './economy.js';

export const DAY_START_MIN = 6 * 60;
export const DAY_END_MIN = 20 * 60;
export const WEATHERS = ['clear', 'breeze', 'cloud', 'rain', 'golden'];

export function phaseForMinute(minute) {
  if (minute < 8 * 60) return 'dawn';
  if (minute < 17 * 60) return 'day';
  if (minute < 19 * 60) return 'dusk';
  return 'night';
}

export function clockLabel(minute) {
  const h24 = Math.floor(minute / 60);
  const m = Math.floor(minute % 60);
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function weatherForDay(seed, day) {
  const rng = new Rng(hashSeed(`weather:${seed}:${day}`));
  return rng.weighted([
    { value: 'clear', weight: 34 },
    { value: 'breeze', weight: 24 },
    { value: 'cloud', weight: 18 },
    { value: 'rain', weight: 14 },
    { value: 'golden', weight: 10 },
  ]);
}

export function questsForDay(seed, day, unlockedSpots) {
  const rng = new Rng(hashSeed(`quests:${seed}:${day}`));
  const pool = SPECIES.filter((s) => s.spots.some((sp) => unlockedSpots.includes(sp)) && s.rarity <= 4);
  const picked = rng.shuffle(pool).slice(0, 3);
  return picked.map((s, i) => ({
    id: `q${day}-${i}`,
    speciesId: s.id,
    count: s.rarity >= 3 ? 1 : rng.int(2, 3),
    rarity: s.rarity,
    done: 0,
    claimed: false,
  }));
}

export function newGame(seed = 'tide-and-timber') {
  const state = {
    version: 2,
    seed,
    day: 1,
    minute: DAY_START_MIN,
    money: 40,
    spotId: 'pond',
    unlockedSpots: ['pond'],
    gear: { rod: 0, lure: 0, bait: 0, line: 0, creel: 0 },
    creel: [],
    logbook: {},
    quests: [],
    weather: 'clear',
    casts: 0,
    caught: 0,
    earnedToday: 0,
    bestDay: 0,
    totalEarned: 0,
  };
  startDay(state);
  return state;
}

export function startDay(state) {
  state.minute = DAY_START_MIN;
  state.weather = weatherForDay(state.seed, state.day);
  state.quests = questsForDay(state.seed, state.day, state.unlockedSpots);
  state.earnedToday = 0;
  return state;
}

export function advanceMinutes(state, minutes) {
  state.minute = Math.min(DAY_END_MIN, state.minute + minutes);
  return state.minute >= DAY_END_MIN;
}

export function minutesLeftInDay(state) {
  return Math.max(0, DAY_END_MIN - state.minute);
}

export function castsLeftEstimate(state) {
  return Math.floor(minutesLeftInDay(state) / 12);
}

export function recordCatch(state, catchEntry) {
  state.creel.push(catchEntry);
  state.caught += 1;
  const book = state.logbook[catchEntry.speciesId] ?? { count: 0, bestKg: 0, bestCm: 0, shiny: 0 };
  const isRecord = catchEntry.weightKg > book.bestKg;
  book.count += 1;
  book.bestKg = Math.max(book.bestKg, catchEntry.weightKg);
  book.bestCm = Math.max(book.bestCm, catchEntry.lengthCm);
  if (catchEntry.shiny) book.shiny += 1;
  state.logbook[catchEntry.speciesId] = book;
  for (const q of state.quests) {
    if (q.speciesId === catchEntry.speciesId && !q.claimed) q.done = Math.min(q.count, q.done + 1);
  }
  return { isRecord, isNew: book.count === 1 };
}

export function claimQuest(state, questId) {
  const quest = state.quests.find((q) => q.id === questId);
  if (!quest || quest.claimed || quest.done < quest.count) return 0;
  quest.claimed = true;
  const reward = questReward(quest);
  state.money += reward;
  state.earnedToday += reward;
  state.totalEarned += reward;
  return reward;
}

export function sellCreel(state, priceOf) {
  const total = state.creel.reduce((sum, c) => sum + priceOf(c), 0);
  state.creel = [];
  state.money += total;
  state.earnedToday += total;
  state.totalEarned += total;
  return total;
}

export function buyGear(state, lineId, cost) {
  if (cost === null || state.money < cost) return false;
  state.money -= cost;
  state.gear[lineId] += 1;
  return true;
}

export function unlockSpot(state, spotId) {
  const spot = SPOTS.find((s) => s.id === spotId);
  if (!spot || state.unlockedSpots.includes(spotId) || state.money < spot.unlock) return false;
  state.money -= spot.unlock;
  state.unlockedSpots.push(spotId);
  return true;
}

export function daySummary(state) {
  const goal = dayGoal(state.day);
  return {
    day: state.day,
    earned: state.earnedToday,
    goal,
    goalMet: state.earnedToday >= goal,
    caught: state.caught,
    money: state.money,
    speciesKnown: Object.keys(state.logbook).length,
  };
}

export function endDay(state) {
  const summary = daySummary(state);
  state.bestDay = Math.max(state.bestDay, state.earnedToday);
  state.day += 1;
  state.caught = 0;
  startDay(state);
  return summary;
}

export function serialize(state) {
  return JSON.stringify(state);
}

export function deserialize(text) {
  const parsed = JSON.parse(text);
  if (!parsed || parsed.version !== 2) return null;
  return parsed;
}

export function saveTo(storage, state) {
  storage.setItem('tide-and-timber-save', serialize(state));
}

export function loadFrom(storage) {
  const text = storage.getItem('tide-and-timber-save');
  if (!text) return null;
  try {
    return deserialize(text);
  } catch {
    return null;
  }
}

export function spotSpeciesCount(spotId) {
  return speciesAtSpot(spotId).length;
}
