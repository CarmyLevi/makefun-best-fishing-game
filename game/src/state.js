// Game state: the day clock, weather, quests, logbook and save data.
// Pure functions where possible so Node tests can drive them without a browser;
// storage is an injected adapter (localStorage in the game, a Map in tests).

import { Rng, hashSeed } from './rng.js';
import { SPECIES, SPECIES_BY_ID, LEGENDARY_IDS, speciesAtSpot } from './fish-data.js';
import { SPOTS } from './spots.js';
import { dayGoal, questReward, comboMultiplier, tourneyCredit } from './economy.js';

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

// Continuous day-night sky: the sun (or moon) position for any minute of the
// fishing day. The renderer lerps sky colours between dawn/day/dusk/night
// keyframes and places the sun on this arc, so the light visibly moves as
// the clock runs instead of snapping between four fixed phases.
export function sunPosition(minute) {
  const dayFrac = Math.min(1, Math.max(0, (minute - DAY_START_MIN) / (DAY_END_MIN - DAY_START_MIN)));
  const arc = Math.sin(dayFrac * Math.PI); // 0 at dawn/dusk edges, 1 at midday
  return {
    x: 140 + dayFrac * 1000,
    y: 300 - arc * 215,
    dayFrac,
    elevation: arc,
  };
}

// Sky keyframes the renderer blends by minute: [minute, top, horizon, dark].
export const SKY_KEYS = [
  [360, '#3a4a8e', '#ffb98a', 0.12],
  [480, '#5ea8d8', '#d9ecf7', 0],
  [1020, '#5ea8d8', '#d9ecf7', 0],
  [1140, '#3b3a6e', '#ffb35c', 0.1],
  [1200, '#0a1430', '#2a3a6e', 0.35],
];

function hexLerp(a, b, k) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const mixed = pa.map((v, i) => Math.round(v + (pb[i] - v) * k));
  return `rgb(${mixed[0]},${mixed[1]},${mixed[2]})`;
}

export function skyAt(minute) {
  const keys = SKY_KEYS;
  if (minute <= keys[0][0]) return { top: keys[0][1], horizon: keys[0][2], dark: keys[0][3] };
  for (let i = 1; i < keys.length; i++) {
    if (minute <= keys[i][0]) {
      const [m1, t1, h1, d1] = keys[i - 1];
      const [m2, t2, h2, d2] = keys[i];
      const k = (minute - m1) / (m2 - m1);
      return { top: hexLerp(t1, t2, k), horizon: hexLerp(h1, h2, k), dark: d1 + (d2 - d1) * k };
    }
  }
  const last = keys[keys.length - 1];
  return { top: last[1], horizon: last[2], dark: last[3] };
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

// Feeding Rush: one 75-minute window a day when the whole water feeds at
// once — bites come fast, big fish rise, and every landed fish builds the
// combo streak twice as fast. Deterministic per seed+day; the HUD counts
// down the remaining minutes so the rush is a race, not a secret.
export function rushForDay(seed, day) {
  const rng = new Rng(hashSeed(`rush:${seed}:${day}`));
  const startMinute = rng.int(9 * 60, 17 * 60);
  return { startMinute, endMinute: Math.min(DAY_END_MIN, startMinute + 75) };
}

export function activeRush(state) {
  const rush = state.rush ?? rushForDay(state.seed, state.day);
  if (!rush) return null;
  return state.minute >= rush.startMinute && state.minute < rush.endMinute ? rush : null;
}

export function rushMinutesLeft(state) {
  const rush = activeRush(state);
  return rush ? Math.max(0, rush.endMinute - state.minute) : 0;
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

// Rival personalities: every Weigh-In rival talks. The line depends on where
// you stand against them right now — ahead, behind, or neck-and-neck — and
// is deterministic per seed+day so the trophy wall and toasts agree.
const RIVAL_LINES = {
  'Mara the Patient': {
    ahead: ['"Patience, friend. The big one always comes to me last."', '"You fish like the river is in a hurry."'],
    behind: ['"Hmm. The water favours you today."', '"I shall simply wait longer tomorrow."'],
    close: ['"One fish between us. Choose your cast well."', '"The scales are watching us both."'],
  },
  'Old Bram': {
    ahead: ['"In my day we caught fish uphill, both ways!"', '"That\'s a fine minnow you\'ve got there."'],
    behind: ['"Bah! Beginner\'s luck, that\'s all!"', '"My back hurts. That\'s why you\'re winning."'],
    close: ['"Careful now. Old Bram still has one cast left."', '"Heh. Race you to the scales."'],
  },
  'Sister Wren': {
    ahead: ['"The herons told me where they hide."', '"Sing soft, cast far."'],
    behind: ['"The herons did not warn me about you."', '"Well caught. The lake approves."'],
    close: ['"The herons are holding their breath."', '"One ripple decides it."'],
  },
  'Captain Ivo': {
    ahead: ['"Full sail, full creel. As it should be."', '"You fish like a landlubber, friend."'],
    behind: ['"You\'ve out-sailed me today. Respect."', '"I\'ll chart a better course tomorrow."'],
    close: ['"Dead heat on the tide line!"', '"One good gust decides this."'],
  },
  'Little Fen': {
    ahead: ['"I\'m winning! I\'m actually winning!"', '"Did you see that one? HUGE!"'],
    behind: ['"No fair, you\'re too good!"', '"Teach me that trick? Please?"'],
    close: ['"So close! One more fish, one more!"', '"My heart is going splash-splash!"'],
  },
  'Dame Sorrel': {
    ahead: ['"Elegance, darling. That is the secret."', '"One does not splash. One glides."'],
    behind: ['"How... rustic of you to win."', '"I shall pretend this never happened."'],
    close: ['"A duel, then. How thrilling."', '"Mind you don\'t wrinkle my lead."'],
  },
  'Tomas Reel': {
    ahead: ['"Reel it in, reel it in — that\'s the song!"', '"You\'re reeling in the wrong direction!"'],
    behind: ['"You out-reeled Tomas Reel?!"', '"My reel sings a sad song today."'],
    close: ['"One crank of the reel decides it!"', '"Listen — the reel is humming for us both."'],
  },
  'Aunt Petal': {
    ahead: ['"Tea first, trophies second, dear."', '"Your creel looks hungry, sweetie."'],
    behind: ['"Oh my. Have a biscuit, champion."', '"You\'ve earned a slice of pie."'],
    close: ['"One fish, dear. Shall I put the kettle on?"', '"The scales wobble like jelly!"'],
  },
};

export function rivalTaunt(state) {
  const standing = tournamentStanding(state);
  const myKg = state.tourneyKg ?? 0;
  const rivals = standing.rows.filter((r) => !r.you);
  if (!rivals.length) return null;
  // The rival nearest to you in kg is the one who speaks.
  const nearest = rivals.slice().sort((a, b) => Math.abs(a.kg - myKg) - Math.abs(b.kg - myKg))[0];
  const gap = nearest.kg - myKg;
  const mood = Math.abs(gap) <= 1.5 ? 'close' : gap > 0 ? 'ahead' : 'behind';
  const lines = RIVAL_LINES[nearest.name]?.[mood] ?? ['"..."'];
  const rng = new Rng(hashSeed(`taunt:${state.seed}:${state.day}:${nearest.name}:${mood}`));
  return { name: nearest.name, line: rng.pick(lines), mood, gapKg: Math.round(gap * 10) / 10, rank: standing.rank };
}

// Trophy wall: the permanent record — boss trophies in gold, personal-best
// plaques per species, and the career numbers (best streak, titles won).
export function trophyWall(state) {
  const plaques = Object.entries(state.logbook ?? {})
    .map(([speciesId, entry]) => ({ species: SPECIES_BY_ID[speciesId], entry }))
    .filter((p) => p.species)
    .sort((a, b) => b.entry.bestKg - a.entry.bestKg);
  const heaviest = plaques[0] ?? null;
  return {
    plaques,
    heaviest,
    bossTrophies: plaques.filter((p) => p.species.rarity === 5),
    speciesKnown: plaques.length,
    speciesTotal: SPECIES.length,
    bossWins: state.bossWins ?? 0,
    tourneyWins: state.tourneyWins ?? 0,
    bestStreak: state.bestStreak ?? 0,
    totalEarned: state.totalEarned ?? 0,
  };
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
    rush: null,
    streak: 0,
    bestStreak: 0,
    perfectHooks: 0,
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
  state.rush = rushForDay(state.seed, state.day);
  state.streak = 0;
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

// Streak bookkeeping: a landed fish extends the streak (twice as fast in a
// Feeding Rush, +1 more for a perfect hook); a snap or escape breaks it.
// The combo multiplier from the new streak is stamped onto the catch so the
// shop pays the hot-streak price, and the Weigh-In credits bonus kg.
export function breakStreak(state) {
  const lost = state.streak ?? 0;
  state.streak = 0;
  return lost;
}

export function recordCatch(state, catchEntry) {
  const rush = activeRush(state);
  state.streak = (state.streak ?? 0) + (rush ? 2 : 1) + (catchEntry.perfect ? 1 : 0);
  if (catchEntry.perfect) state.perfectHooks = (state.perfectHooks ?? 0) + 1;
  state.bestStreak = Math.max(state.bestStreak ?? 0, state.streak);
  catchEntry.comboMult = comboMultiplier(state.streak);
  catchEntry.streak = state.streak;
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
  const credit = tourneyCredit(catchEntry, state.streak);
  catchEntry.tourneyKg = credit;
  state.tourneyKg = (state.tourneyKg ?? 0) + credit;
  state.tourneyBest = Math.max(state.tourneyBest ?? 0, catchEntry.weightKg);
  const wasBoss = catchEntry.boss === true;
  if (wasBoss) {
    state.bossWins = (state.bossWins ?? 0) + 1;
    keepInAquarium(state, catchEntry.speciesId);
  }
  return { isRecord, isNew: book.count === 1, wasBoss, streak: state.streak, comboMult: catchEntry.comboMult, inRush: !!rush };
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
  const summary = { ...daySummary(state), tourneyRank: tourney.rank, tourneyPrize: tourney.prizePaid, bossWins: state.bossWins ?? 0, bestStreak: state.bestStreak ?? 0, perfectHooks: state.perfectHooks ?? 0 };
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
  // v4 fields migrate in the same way.
  parsed.rush = parsed.rush ?? rushForDay(parsed.seed, parsed.day);
  parsed.streak = parsed.streak ?? 0;
  parsed.bestStreak = parsed.bestStreak ?? 0;
  parsed.perfectHooks = parsed.perfectHooks ?? 0;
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
