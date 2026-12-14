// Game state: the day clock, weather, quests, logbook and save data.
// Pure functions where possible so Node tests can drive them without a browser;
// storage is an injected adapter (localStorage in the game, a Map in tests).

import { Rng, hashSeed } from './rng.js';
import { SPECIES, SPECIES_BY_ID, LEGENDARY_IDS, speciesAtSpot, guildOf, activeGuild } from './fish-data.js';
import { SPOTS, SPOTS_BY_ID, spotsByUnlockOrder, canEnterSpot } from './spots.js';
import { dayGoal, questReward, comboMultiplier, tourneyCredit, partsForCatch, CRAFT_BY_TIER, canCraft, BOATS, nextBoatCost, REGATTA_PRIZES, marketPrice, HOT_DEMAND_MULT } from './economy.js';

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

// --- Moon phase + day/night rotation (v5) -----------------------------------
// An 8-phase moon cycle rides over the whole game: the phase advances one step
// per day (seeded offset), its illumination lifts Night Owl species, and six
// moon-affinity species hunt hardest on their own phase. The HUD moon dial
// shows tonight's phase and which rotation crew is feeding right now.
export const MOON_PHASES = [
  { index: 0, name: 'New Moon', icon: '🌑', illumination: 0.04 },
  { index: 1, name: 'Waxing Crescent', icon: '🌒', illumination: 0.22 },
  { index: 2, name: 'First Quarter', icon: '🌓', illumination: 0.5 },
  { index: 3, name: 'Waxing Gibbous', icon: '🌔', illumination: 0.78 },
  { index: 4, name: 'Full Moon', icon: '🌕', illumination: 1 },
  { index: 5, name: 'Waning Gibbous', icon: '🌖', illumination: 0.78 },
  { index: 6, name: 'Last Quarter', icon: '🌗', illumination: 0.5 },
  { index: 7, name: 'Waning Crescent', icon: '🌘', illumination: 0.22 },
];

export function moonPhaseForDay(seed, day) {
  const offset = hashSeed(`moon:${seed}`) % 8;
  return MOON_PHASES[(offset + day - 1) % 8];
}

export function moonForState(state) {
  return state.moon ?? moonPhaseForDay(state.seed, state.day);
}

// Tonight's moon forecast: the affinity species on their favoured phase, for
// the dial's "tonight: Moon Perch" line.
export function moonForecast(state) {
  const moon = moonForState(state);
  const favoured = SPECIES.filter((s) => s.moon === moon.index && s.spots.some((sp) => state.unlockedSpots.includes(sp)));
  const crew = activeGuild(phaseForMinute(state.minute));
  return { moon, favoured, crew, nightBoost: Math.round((0.75 + moon.illumination * 0.9) * 100) / 100 };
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

// --- Moving weather fronts (v6) ----------------------------------------------
// The front is no longer a single window: it is a TRACK. One front kind rolls
// across the waters in unlock order — pond first, reef last — covering each
// spot for about 70 minutes before moving on. The forecast tells you where it
// is and where it lands next, and the fish answer it (weatherMultiplier), so
// the winning move is to travel WITH the front instead of waiting for it.
export const FRONT_KINDS = {
  squall: { id: 'squall', name: 'Squall Line', icon: '🌧', bite: 'storm', blurb: 'Fast fish ride the squall line — bites surge' },
  heatwave: { id: 'heatwave', name: 'Heatwave', icon: '☀', bite: 'golden', blurb: 'Surface fish bask and swarm in the glare' },
  stormsurge: { id: 'stormsurge', name: 'Storm Surge', icon: '⛈', bite: 'storm', blurb: 'Deep trench fish stir as the surge churns' },
  fogbank: { id: 'fogbank', name: 'Fog Bank', icon: '🌫', bite: 'fog', blurb: 'Night hunters creep out under the fog' },
  goldencalm: { id: 'goldencalm', name: 'Golden Calm', icon: '🌅', bite: 'golden', blurb: 'Glass water — legends rise to look at the sky' },
  rainfront: { id: 'rainfront', name: 'Rain Front', icon: '🌦', bite: 'rain', blurb: 'Rain rings wake every rain-loving species' },
};

export function frontTrackForDay(seed, day) {
  const rng = new Rng(hashSeed(`fronttrack:${seed}:${day}`));
  const kind = rng.weighted([
    { value: 'squall', weight: 4 },
    { value: 'heatwave', weight: 3 },
    { value: 'stormsurge', weight: 3 },
    { value: 'goldencalm', weight: 3 },
    { value: 'rainfront', weight: 3 },
    { value: 'fogbank', weight: 2 },
  ]);
  const order = spotsByUnlockOrder();
  const baseStart = rng.int(7 * 60 + 30, 12 * 60 + 30);
  const legs = order.map((spot, i) => {
    const startMinute = Math.min(DAY_END_MIN - 30, baseStart + i * 50);
    return { spotId: spot.id, startMinute, endMinute: Math.min(DAY_END_MIN, startMinute + 75) };
  });
  return { kind, legs };
}

export function frontTrackForState(state) {
  return state.frontTrack ?? frontTrackForDay(state.seed, state.day);
}

// The front leg covering one spot right now, or null.
export function frontAtSpot(state, spotId) {
  const track = frontTrackForState(state);
  const leg = track.legs.find((l) => l.spotId === spotId);
  if (!leg) return null;
  return state.minute >= leg.startMinute && state.minute < leg.endMinute
    ? { kind: track.kind, spotId, startMinute: leg.startMinute, endMinute: leg.endMinute }
    : null;
}

// Forecast for the HUD: what covers you now, what lands next and when, and
// the whole day's track so the player can plan the chase.
export function frontForecast(state) {
  const track = frontTrackForState(state);
  const here = frontAtSpot(state, state.spotId);
  const nextLeg = track.legs.find((l) => l.startMinute > state.minute) ?? null;
  const activeLeg = track.legs.find((l) => state.minute >= l.startMinute && state.minute < l.endMinute) ?? null;
  return {
    kind: track.kind,
    info: FRONT_KINDS[track.kind],
    here,
    activeSpotId: activeLeg?.spotId ?? null,
    next: nextLeg ? { spotId: nextLeg.spotId, startMinute: nextLeg.startMinute, etaMin: nextLeg.startMinute - state.minute } : null,
    legs: track.legs.map((l) => ({ ...l, active: state.minute >= l.startMinute && state.minute < l.endMinute, past: state.minute >= l.endMinute })),
  };
}

// Legacy single-window fronts (state.front, set by older saves/tests) still
// win when present; otherwise the moving track decides.
export function activeFront(state) {
  if (state.front) {
    return state.minute >= state.front.startMinute && state.minute < state.front.endMinute ? state.front : null;
  }
  return frontAtSpot(state, state.spotId);
}

export function effectiveWeather(state) {
  const front = activeFront(state);
  return front ? front.kind : state.weather;
}

// The minigame's bite table speaks the old weather names; map front kinds
// onto them so a squall bites like a storm and a heatwave like a golden calm.
export function weatherBiteKind(weather) {
  return FRONT_KINDS[weather]?.bite ?? weather;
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
    moon: null,
    parts: { scale: 0, fin: 0, glow: 0, prism: 0 },
    craftedLures: [],
    equippedLure: 0,
    ice: { drilled: false, holeDepth: 0, targetDepth: 2.4, holes: 0 },
    albumNew: [],
    frontTrack: null,
    market: null,
    boat: 0,
    auction: null,
    auctionCount: 0,
    regattaDone: false,
    regattaResult: null,
    regattaWins: 0,
  };
  startDay(state);
  return state;
}

export function startDay(state) {
  state.minute = DAY_START_MIN;
  state.weather = weatherForDay(state.seed, state.day);
  state.quests = questsForDay(state.seed, state.day, state.unlockedSpots);
  state.front = null; // v6: the moving frontTrack replaces the single window
  state.boss = bossWindowForDay(state.seed, state.day, state.unlockedSpots);
  state.tournament = tournamentForDay(state.seed, state.day);
  state.rush = rushForDay(state.seed, state.day);
  state.moon = moonPhaseForDay(state.seed, state.day);
  state.ice = { drilled: false, holeDepth: 0, targetDepth: state.ice?.targetDepth ?? 2.4, holes: 0 };
  state.frontTrack = frontTrackForDay(state.seed, state.day);
  state.market = marketForDay(state.seed, state.day, state.unlockedSpots);
  state.auction = null;
  state.regattaDone = false;
  state.regattaResult = null;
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
  // v5: every landed fish drops crafting parts, and a first-ever species
  // earns a NEW stamp in the fish-card album until the player views it.
  const parts = partsForCatch(catchEntry);
  state.parts = state.parts ?? { scale: 0, fin: 0, glow: 0, prism: 0 };
  for (const id of Object.keys(parts)) state.parts[id] = (state.parts[id] ?? 0) + parts[id];
  catchEntry.parts = parts;
  if (book.count === 1) {
    state.albumNew = state.albumNew ?? [];
    if (!state.albumNew.includes(catchEntry.speciesId)) state.albumNew.push(catchEntry.speciesId);
  }
  // v6: stamp today's harbor-market value on the catch for the catch card
  catchEntry.marketPrice = marketPriceFor(state, catchEntry);
  catchEntry.hotDemand = marketForState(state).hotSpeciesId === catchEntry.speciesId;
  return { isRecord, isNew: book.count === 1, wasBoss, streak: state.streak, comboMult: catchEntry.comboMult, inRush: !!rush, parts, marketPrice: catchEntry.marketPrice, hotDemand: catchEntry.hotDemand };
}

// --- Tackle crafting bench (v5) ---------------------------------------------
export function craftLure(state, tier) {
  const lure = CRAFT_BY_TIER[tier];
  if (!lure) return false;
  state.craftedLures = state.craftedLures ?? [];
  if (state.craftedLures.includes(tier)) return false;
  state.parts = state.parts ?? { scale: 0, fin: 0, glow: 0, prism: 0 };
  if (!canCraft(state.parts, tier)) return false;
  for (const [id, n] of Object.entries(lure.cost)) state.parts[id] -= n;
  state.craftedLures.push(tier);
  state.equippedLure = tier;
  return true;
}

export function equipLure(state, tier) {
  if (tier === 0) { state.equippedLure = 0; return true; }
  if (!(state.craftedLures ?? []).includes(tier)) return false;
  state.equippedLure = tier;
  return true;
}

export function partsSummary(state) {
  const p = state.parts ?? { scale: 0, fin: 0, glow: 0, prism: 0 };
  return { ...p, total: (p.scale ?? 0) + (p.fin ?? 0) + (p.glow ?? 0) + (p.prism ?? 0) };
}

// --- Fish-card album (v5) ----------------------------------------------------
// The album turns the logbook into a collectible card set: every species is a
// card with a rarity frame, shiny/trophy stars and a NEW stamp, and the album
// tracks completion overall and per rarity tier.
export const RARITY_FRAMES = ['#9aa7b1', '#5fbf77', '#4aa8e0', '#b07fe8', '#ffd166'];

export function albumStats(state) {
  const byRarity = [1, 2, 3, 4, 5].map((r) => {
    const total = SPECIES.filter((s) => s.rarity === r).length;
    const known = SPECIES.filter((s) => s.rarity === r && state.logbook[s.id]).length;
    return { rarity: r, known, total, pct: total ? Math.round((known / total) * 100) : 0 };
  });
  const known = Object.keys(state.logbook).length;
  const shinies = Object.values(state.logbook).reduce((n, e) => n + (e.shiny ?? 0), 0);
  const cards = SPECIES.map((s) => ({
    species: s,
    entry: state.logbook[s.id] ?? null,
    frame: RARITY_FRAMES[s.rarity - 1],
    isNew: (state.albumNew ?? []).includes(s.id),
    guild: guildOf(s),
  }));
  return {
    known,
    total: SPECIES.length,
    pct: Math.round((known / SPECIES.length) * 100),
    byRarity,
    shinies,
    newCount: (state.albumNew ?? []).length,
    cards,
  };
}

export function viewAlbum(state) {
  state.albumNew = [];
  return albumStats(state);
}

// --- Ice fishing at the Aurora Fjord (v5) ------------------------------------
// At the fjord the angler drills a hole through the ice sheet, then fishes
// vertically: the sonar readout shows depth bands with fish blips, and the
// player sets a target depth. A cast whose depth lands on a blip band gets
// the ice-match encounter bonus — depth choice becomes the skill.
export function drillIceHole(state) {
  if (state.spotId !== 'fjord') return false;
  const spot = SPOTS_BY_ID.fjord;
  const rng = new Rng(hashSeed(`ice:${state.seed}:${state.day}:${(state.ice?.holes ?? 0) + 1}`));
  state.ice = state.ice ?? { drilled: false, holeDepth: 0, targetDepth: 2.4, holes: 0 };
  state.ice.drilled = true;
  state.ice.holes += 1;
  state.ice.holeDepth = Math.round(rng.range(spot.depthRange[0] + 0.6, spot.depthRange[1]) * 10) / 10;
  return true;
}

export function setIceDepth(state, depth) {
  const spot = SPOTS_BY_ID[state.spotId] ?? SPOTS_BY_ID.fjord;
  const clamped = Math.min(spot.depthRange[1], Math.max(spot.depthRange[0], depth));
  state.ice = state.ice ?? { drilled: false, holeDepth: 0, targetDepth: 2.4, holes: 0 };
  state.ice.targetDepth = Math.round(clamped * 10) / 10;
  return state.ice.targetDepth;
}

// Sonar bands: five depth rows; each row's blips are the fjord species whose
// depth band covers that row, sized by how strongly they feed right now.
export function sonarBands(state) {
  const spot = SPOTS_BY_ID[state.spotId];
  if (!spot) return [];
  const [lo, hi] = spot.depthRange;
  const rows = 5;
  const pool = speciesAtSpot(state.spotId);
  const moon = moonForState(state);
  return Array.from({ length: rows }, (_, i) => {
    const depth = Math.round((lo + ((hi - lo) * (i + 0.5)) / rows) * 10) / 10;
    const blips = pool
      .filter((s) => depth >= s.depth[0] && depth <= s.depth[1])
      .map((s) => ({ speciesId: s.id, strength: Math.round((s.tod[phaseForMinute(state.minute)] ?? 1) * (s.moon === moon.index ? 1.6 : 1) * 100) / 100 }))
      .sort((a, b) => b.strength - a.strength)
      .slice(0, 3);
    return { depth, blips, active: Math.abs(depth - (state.ice?.targetDepth ?? -99)) <= (hi - lo) / rows / 2 + 0.01 };
  });
}

export function iceMatchFor(state, castDepth) {
  if (state.spotId !== 'fjord' || !state.ice?.drilled) return false;
  // The match is about YOUR chosen depth: the cast must land on the sonar
  // target band, and that band must actually hold fish right now.
  if (Math.abs(castDepth - state.ice.targetDepth) > 0.45) return false;
  const active = sonarBands(state).find((b) => b.active);
  return !!active && active.blips.length > 0;
}

// --- Harbor market, auction, boats + regatta (v6) ----------------------------
// The harbor stall reprices the whole creel every day: one multiplier per
// rarity tier and one hot-demand species at 2.4x. Selling at the stall beats
// the tackle shop on a good day; the auction beats both for your single best
// fish — three buyers bid it up round by round, and you choose when to take
// the money or push for one more raise. Boats open the reef and race the
// daily regatta for a prize purse.
export function marketForDay(seed, day, unlockedSpots = ['pond']) {
  const rng = new Rng(hashSeed(`market:${seed}:${day}`));
  const rarityMult = [1, 2, 3, 4, 5].map(() => Math.round(rng.range(0.8, 1.55) * 100) / 100);
  const pool = SPECIES.filter((s) => s.rarity >= 2 && s.spots.some((sp) => unlockedSpots.includes(sp)));
  const hot = pool.length ? rng.pick(pool) : SPECIES_BY_ID.perch;
  const bestTier = rarityMult.indexOf(Math.max(...rarityMult)) + 1;
  return {
    rarityMult,
    hotSpeciesId: hot.id,
    hotMult: HOT_DEMAND_MULT,
    trend: `${['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'][bestTier - 1]} fish are fetching top coin today`,
  };
}

export function marketForState(state) {
  return state.market ?? marketForDay(state.seed, state.day, state.unlockedSpots);
}

export function marketPriceFor(state, catchEntry) {
  return marketPrice(catchEntry, marketForState(state));
}

export function sellCreelAtMarket(state) {
  const total = state.creel.reduce((sum, c) => sum + marketPriceFor(state, c), 0);
  state.creel = [];
  state.money += total;
  state.earnedToday += total;
  state.totalEarned += total;
  state.auction = null;
  return total;
}

const AUCTION_BUYERS = ['Chef Marisol', 'Collector Bram', 'Sushi Master Ken', 'Hotel Buyer Ana', 'Trophy Hunter Vale'];

// Open an auction on the creel's most valuable fish at today's market price.
// Buyers carry hidden ceilings (1.2x–2.4x the lot value); each push asks the
// next buyer to beat the standing bid. Three passes in a row — or nine
// pushes — and the hammer falls.
export function startAuction(state) {
  if (!state.creel.length || state.auction) return null;
  let lotIndex = 0;
  let lotValue = -1;
  state.creel.forEach((c, i) => {
    const v = marketPriceFor(state, c);
    if (v > lotValue) { lotValue = v; lotIndex = i; }
  });
  state.auctionCount = (state.auctionCount ?? 0) + 1;
  const rng = new Rng(hashSeed(`auction:${state.seed}:${state.day}:${state.auctionCount}`));
  const buyers = rng.shuffle(AUCTION_BUYERS.slice()).slice(0, 3).map((name) => ({
    name,
    ceiling: Math.round(lotValue * rng.range(1.2, 2.4)),
    passed: false,
  }));
  state.auction = {
    lotIndex,
    speciesId: state.creel[lotIndex].speciesId,
    lotValue,
    bid: Math.round(lotValue * 0.9),
    leader: null,
    buyers,
    round: 0,
    pushes: 0,
    passes: 0,
    log: [`The ${SPECIES_BY_ID[state.creel[lotIndex].speciesId].name} goes on the block at $${Math.round(lotValue * 0.9)}`],
  };
  return state.auction;
}

function settleAuction(state, price, buyerName) {
  const lot = state.creel[state.auction.lotIndex];
  state.creel.splice(state.auction.lotIndex, 1);
  state.money += price;
  state.earnedToday += price;
  state.totalEarned += price;
  const result = { sold: true, price, buyer: buyerName, speciesId: lot.speciesId, lotValue: state.auction.lotValue, premium: Math.round((price / Math.max(1, state.auction.lotValue)) * 100) / 100 };
  state.auction = null;
  return result;
}

export function pushAuction(state) {
  const a = state.auction;
  if (!a) return null;
  const buyer = a.buyers[a.round % a.buyers.length];
  a.round += 1;
  a.pushes += 1;
  if (a.bid < buyer.ceiling) {
    a.bid = Math.min(buyer.ceiling, Math.round(a.bid * 1.15) + 1);
    a.leader = buyer.name;
    a.passes = 0;
    a.log.push(`${buyer.name} raises to $${a.bid}!`);
  } else {
    buyer.passed = true;
    a.passes += 1;
    a.log.push(`${buyer.name} passes.`);
  }
  if (a.passes >= 3 || a.pushes >= 9) {
    return settleAuction(state, a.bid, a.leader ?? 'the harbor stall');
  }
  return { sold: false, bid: a.bid, leader: a.leader, log: a.log[a.log.length - 1] };
}

export function acceptAuction(state) {
  const a = state.auction;
  if (!a) return null;
  return settleAuction(state, a.bid, a.leader ?? 'the harbor stall');
}

export function buyBoat(state) {
  const cost = nextBoatCost(state.boat ?? 0);
  if (cost === null || state.money < cost) return false;
  state.money -= cost;
  state.boat = (state.boat ?? 0) + 1;
  return true;
}

export function boatForState(state) {
  return BOATS[state.boat ?? 0] ?? BOATS[0];
}

const REGATTA_RIVALS = ['Captain Ivo', 'Sister Wren', 'Dame Sorrel', 'Tomas Reel', 'Little Fen', 'Mara the Patient'];

export function regattaForDay(seed, day) {
  const rng = new Rng(hashSeed(`regatta:${seed}:${day}`));
  const rivals = rng.shuffle(REGATTA_RIVALS.slice()).slice(0, 4).map((name) => ({ name, speed: rng.int(64, 92) }));
  return { rivals, prizes: REGATTA_PRIZES };
}

// The daily harbor regatta: your hull speed plus seeded luck against four
// rival sails. One race a day; the prize lands immediately.
export function runRegatta(state) {
  if (state.regattaDone) return null;
  const regatta = regattaForDay(state.seed, state.day);
  const rng = new Rng(hashSeed(`regatta-run:${state.seed}:${state.day}`));
  const boat = boatForState(state);
  const playerSpeed = boat.speed + rng.int(0, 18);
  const rows = [...regatta.rivals.map((r) => ({ ...r, you: false })), { name: 'You', speed: playerSpeed, you: true }]
    .sort((a, b) => b.speed - a.speed);
  const rank = rows.findIndex((r) => r.you) + 1;
  const prize = regatta.prizes[rank - 1] ?? 0;
  state.money += prize;
  state.earnedToday += prize;
  state.totalEarned += prize;
  if (rank === 1) state.regattaWins = (state.regattaWins ?? 0) + 1;
  state.regattaDone = true;
  state.regattaResult = { rank, prize, playerSpeed, boatName: boat.name, rows };
  return state.regattaResult;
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
  state.auction = null; // v6: a sold creel cannot keep an auction lot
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
  // v6: the Sunlit Reef is boat-gated — no skiff, no reef, whatever the purse
  if (!canEnterSpot(spotId, state.boat ?? 0)) return false;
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
  const summary = { ...daySummary(state), tourneyRank: tourney.rank, tourneyPrize: tourney.prizePaid, bossWins: state.bossWins ?? 0, bestStreak: state.bestStreak ?? 0, perfectHooks: state.perfectHooks ?? 0, albumPct: albumStats(state).pct, moonName: moonForState(state).name, partsTotal: partsSummary(state).total, marketHot: SPECIES_BY_ID[marketForState(state).hotSpeciesId]?.name ?? '', boatName: boatForState(state).name, regattaRank: state.regattaResult?.rank ?? null, frontKind: frontTrackForState(state).kind };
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
  // v5 fields: moon cycle, crafting parts/lures, ice hole, album NEW stamps.
  parsed.moon = parsed.moon ?? moonPhaseForDay(parsed.seed, parsed.day);
  parsed.parts = parsed.parts ?? { scale: 0, fin: 0, glow: 0, prism: 0 };
  parsed.craftedLures = parsed.craftedLures ?? [];
  parsed.equippedLure = parsed.equippedLure ?? 0;
  parsed.ice = parsed.ice ?? { drilled: false, holeDepth: 0, targetDepth: 2.4, holes: 0 };
  parsed.albumNew = parsed.albumNew ?? [];
  // v6 fields: moving front track, harbor market, boat, auction, regatta.
  parsed.frontTrack = parsed.frontTrack ?? frontTrackForDay(parsed.seed, parsed.day);
  parsed.market = parsed.market ?? marketForDay(parsed.seed, parsed.day, parsed.unlockedSpots);
  parsed.boat = parsed.boat ?? 0;
  parsed.auction = parsed.auction ?? null;
  parsed.auctionCount = parsed.auctionCount ?? 0;
  parsed.regattaDone = parsed.regattaDone ?? false;
  parsed.regattaResult = parsed.regattaResult ?? null;
  parsed.regattaWins = parsed.regattaWins ?? 0;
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
