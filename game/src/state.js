// Game state: the day clock, weather, quests, logbook and save data.
// Pure functions where possible so Node tests can drive them without a browser;
// storage is an injected adapter (localStorage in the game, a Map in tests).

import { Rng, hashSeed } from './rng.js';
import { SPECIES, SPECIES_BY_ID, LEGENDARY_IDS, speciesAtSpot } from './fish-data.js';
import { SPOTS } from './spots.js';
import { dayGoal, questReward } from './economy.js';

export const DAY_START_MIN = 6 * 60;
export const DAY_END_MIN = 20 * 60;
export const WEATHERS = ['clear', 'breeze', 'cloud', 'rain', 'golden', 'storm', 'fog'];
export const AQUARIUM_CAP = 12;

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
    { value: 'clear', weight: 28 },
    { value: 'breeze', weight: 20 },
    { value: 'cloud', weight: 14 },
    { value: 'rain', weight: 12 },
    { value: 'golden', weight: 10 },
    { value: 'storm', weight: 8 },
    { value: 'fog', weight: 8 },
  ]);
}

// Dynamic weather fronts: one front rolls through most days, visibly changing
// the scene (storm waves + rain rings, fog banks, or a golden calm) and bending
// bite rates while it lasts. Deterministic per seed+day.
export function frontForDay(seed, day) {
  const rng = new Rng(hashSeed(`front:${seed}:${day}`));
  if (!rng.chance(0.8)) return null;
  const kind = rng.weighted([
    { value: 'storm', weight: 4 },
    { value: 'fog', weight: 3 },
    { value: 'golden', weight: 3 },
  ]);
  const startMinute = rng.int(8 * 60, 16 * 60);
  const durationMin = rng.int(60, 150);
  return { kind, startMinute, endMinute: Math.min(DAY_END_MIN, startMinute + durationMin) };
}

export function activeFront(state) {
  const front = state.front ?? frontForDay(state.seed, state.day);
  if (!front) return null;
  return state.minute >= front.startMinute && state.minute < front.endMinute ? front : null;
}

export function effectiveWeather(state) {
  const front = activeFront(state);
  return front ? front.kind : state.weather;
}

// Legendary shadow window: one legendary stalks one of its spots for a daily
// window. Hooking it inside the window starts a 3-phase boss fight.
export function bossWindowForDay(seed, day, unlockedSpots = ['pond']) {
  const rng = new Rng(hashSeed(`boss:${seed}:${day}`));
  const candidates = LEGENDARY_IDS.filter((id) => SPECIES_BY_ID[id].spots.some((sp) => unlockedSpots.includes(sp)));
  const pool = candidates.length ? candidates : LEGENDARY_IDS;
  const speciesId = rng.pick(pool);
  const spots = SPECIES_BY_ID[speciesId].spots.filter((sp) => unlockedSpots.includes(sp));
  const spotId = spots.length ? rng.pick(spots) : SPECIES_BY_ID[speciesId].spots[0];
  const startMinute = rng.int(9 * 60, 17 * 60);
  return { speciesId, spotId, startMinute, endMinute: Math.min(DAY_END_MIN, startMinute + 120), phases: 3 };
}

export function bossActive(state) {
  const boss = state.boss ?? bossWindowForDay(state.seed, state.day, state.unlockedSpots);
  if (!boss || state.spotId !== boss.spotId) return null;
  return state.minute >= boss.startMinute && state.minute < boss.endMinute ? boss : null;
}

// Daily tournament: a timed weigh-in against five AI anglers. Every fish you
// land adds its weight; the leaderboard ranks total kg at day end.
const RIVAL_NAMES = ['Mara the Patient', 'Old Bram', 'Sister Wren', 'Captain Ivo', 'Little Fen', 'Dame Sorrel', 'Tomas Reel', 'Aunt Petal'];

export function tournamentForDay(seed, day) {
  const rng = new Rng(hashSeed(`tourney:${seed}:${day}`));
  const names = rng.shuffle(RIVAL_NAMES.slice()).slice(0, 5);
  const rivals = names.map((name) => ({ name, kg: Math.round(rng.range(4, 26) * 10) / 10, bestKg: Math.round(rng.range(1, 7) * 100) / 100 }));
  return { id: `t${day}`, name: `Day ${day} Weigh-In`, rivals, prize: 150 + day * 40, targetKg: Math.max(...rivals.map((r) => r.kg)) };
}

export function tournamentStanding(state) {
  const tourney = state.tournament ?? tournamentForDay(state.seed, state.day);
  const mine = { name: 'You', kg: Math.round((state.tourneyKg ?? 0) * 10) / 10, bestKg: Math.round((state.tourneyBest ?? 0) * 100) / 100, you: true };
  const rows = [...tourney.rivals.map((r) => ({ ...r, you: false })), mine].sort((a, b) => b.kg - a.kg || b.bestKg - a.bestKg);
  return { rows, rank: rows.findIndex((r) => r.you) + 1, prize: tourney.prize, name: tourney.name };
}

export function settleTournament(state) {
  const standing = tournamentStanding(state);
  const won = standing.rank === 1;
  if (won && !state.tourneyClaimed) {
    state.tourneyClaimed = true;
    state.money += standing.prize;
    state.earnedToday += standing.prize;
    state.totalEarned += standing.prize;
  }
  return { ...standing, won, prizePaid: won ? standing.prize : 0 };
}

// Aquarium: keep up to 12 caught species as swimming trophies (key A).
export function keepInAquarium(state, speciesId) {
  if (!state.logbook[speciesId]) return false;
  state.aquarium = state.aquarium ?? [];
  if (state.aquarium.includes(speciesId)) return false;
  if (state.aquarium.length >= AQUARIUM_CAP) return false;
  state.aquarium.push(speciesId);
  return true;
}

export function aquariumList(state) {
  return (state.aquarium ?? []).map((id) => ({ species: SPECIES_BY_ID[id], entry: state.logbook[id] })).filter((x) => x.species && x.entry);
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
    front: null,
    boss: null,
    tournament: null,
    tourneyKg: 0,
    tourneyBest: 0,
    tourneyClaimed: false,
    tourneyWins: 0,
    bossWins: 0,
    aquarium: [],
  };
  startDay(state);
  return state;
}

export function startDay(state) {
  state.minute = DAY_START_MIN;
  state.weather = weatherForDay(state.seed, state.day);
  state.quests = questsForDay(state.seed, state.day, state.unlockedSpots);
  state.front = frontForDay(state.seed, state.day);
  state.boss = bossWindowForDay(state.seed, state.day, state.unlockedSpots);
  state.tournament = tournamentForDay(state.seed, state.day);
  state.tourneyKg = 0;
  state.tourneyBest = 0;
  state.tourneyClaimed = false;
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
  state.tourneyKg = (state.tourneyKg ?? 0) + catchEntry.weightKg;
  state.tourneyBest = Math.max(state.tourneyBest ?? 0, catchEntry.weightKg);
  const wasBoss = catchEntry.boss === true;
  if (wasBoss) {
    state.bossWins = (state.bossWins ?? 0) + 1;
    keepInAquarium(state, catchEntry.speciesId);
  }
  return { isRecord, isNew: book.count === 1, wasBoss };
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
  const tourney = settleTournament(state);
  if (tourney.won) state.tourneyWins = (state.tourneyWins ?? 0) + 1;
  const summary = { ...daySummary(state), tourneyRank: tourney.rank, tourneyPrize: tourney.prizePaid, bossWins: state.bossWins ?? 0 };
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
  // v3 fields migrate in with safe defaults so older saves keep working.
  parsed.aquarium = parsed.aquarium ?? [];
  parsed.tourneyKg = parsed.tourneyKg ?? 0;
  parsed.tourneyBest = parsed.tourneyBest ?? 0;
  parsed.tourneyClaimed = parsed.tourneyClaimed ?? false;
  parsed.tourneyWins = parsed.tourneyWins ?? 0;
  parsed.bossWins = parsed.bossWins ?? 0;
  parsed.front = parsed.front ?? frontForDay(parsed.seed, parsed.day);
  parsed.boss = parsed.boss ?? bossWindowForDay(parsed.seed, parsed.day, parsed.unlockedSpots);
  parsed.tournament = parsed.tournament ?? tournamentForDay(parsed.seed, parsed.day);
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
