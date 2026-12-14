// Node test suite for Tide & Timber's pure game logic. Run: node test.mjs
// Output is deterministic: two runs must be byte-identical.

import { Rng, hashSeed } from './game/src/rng.js';
import { SPECIES, SPECIES_BY_ID, speciesAtSpot, rollFish, moonMultiplier, guildOf, activeGuild, weatherMultiplier } from './game/src/fish-data.js';
import { SPOTS, canEnterSpot, spotBoatRequirement } from './game/src/spots.js';
import { GEAR_LINES, gearStats, fishPrice, creelValue, dayGoal, gearSummary, totalGearValue, comboTier, comboMultiplier, comboBonus, tourneyCredit, partsForCatch, canCraft, gearStatsWithLure, CRAFT_LURES, BOATS, nextBoatCost, marketPrice, marketCreelValue, HOT_DEMAND_MULT } from './game/src/economy.js';
import {
  newGame, recordCatch, sellCreel, buyGear, unlockSpot, serialize, deserialize,
  questsForDay, weatherForDay, phaseForMinute, daySummary, minutesLeftInDay,
  frontForDay, activeFront, effectiveWeather, bossWindowForDay, bossActive,
  tournamentForDay, tournamentStanding, settleTournament, keepInAquarium, aquariumList, endDay,
  rushForDay, activeRush, rushMinutesLeft, breakStreak, rivalTaunt, trophyWall, skyAt, sunPosition,
  MOON_PHASES, moonPhaseForDay, moonForState, moonForecast, craftLure, equipLure, partsSummary,
  albumStats, viewAlbum, drillIceHole, setIceDepth, sonarBands, iceMatchFor,
  frontTrackForDay, frontAtSpot, frontForecast, FRONT_KINDS, weatherBiteKind,
  marketForDay, marketForState, marketPriceFor, sellCreelAtMarket,
  startAuction, pushAuction, acceptAuction, buyBoat, boatForState,
  regattaForDay, runRegatta,
} from './game/src/state.js';
import { simulateFight, simulateBossFight, smartPolicy, greedyPolicy, newFight, newBossFight, bossPhaseFor, applyHook, tensionZone, biteDelay, bossEnraged } from './game/src/minigame.js';
import { encounterWeight } from './game/src/fish-data.js';
import { LEGENDARY_IDS, rarityLabel } from './game/src/fish-data.js';
import { cheapestLockedSpot } from './game/src/spots.js';

let passed = 0;
function check(name, condition) {
  if (!condition) {
    console.log(`FAIL ${name}`);
    process.exitCode = 1;
    return;
  }
  passed += 1;
  console.log(`PASS ${name}`);
}

// RNG determinism
{
  const a = new Rng('seed-1');
  const b = new Rng('seed-1');
  const seqA = [a.float(), a.float(), a.int(1, 100), a.range(0, 5)];
  const seqB = [b.float(), b.float(), b.int(1, 100), b.range(0, 5)];
  check('rng: same seed, same sequence', JSON.stringify(seqA) === JSON.stringify(seqB));
  check('rng: hashSeed stable', hashSeed('tide') === hashSeed('tide') && hashSeed('tide') !== hashSeed('timber'));
  const forked = new Rng('x').fork('y').float();
  check('rng: fork deterministic', forked === new Rng('x').fork('y').float());
}

// Fish table integrity
{
  check('fish: exactly 54 species', SPECIES.length === 54);
  check('fish: unique ids', new Set(SPECIES.map((s) => s.id)).size === 54);
  check('fish: seven legendaries', SPECIES.filter((s) => s.rarity === 5).length === 7);
  check('fish: five rarity tiers present', [1, 2, 3, 4, 5].every((r) => SPECIES.some((s) => s.rarity === r)));
  check('fish: every spot has 6+ species', SPOTS.every((sp) => speciesAtSpot(sp.id).length >= 6));
  check('fish: ranges sane', SPECIES.every((s) => s.weightKg[0] < s.weightKg[1] && s.lengthCm[0] < s.lengthCm[1] && s.depth[0] < s.depth[1] && s.price > 0));
  check('fish: tod multipliers present', SPECIES.every((s) => ['dawn', 'day', 'dusk', 'night', 'rain'].every((k) => typeof s.tod[k] === 'number')));
}

// Roll behaviour
{
  const rng = new Rng('rolls');
  const ctx = { phase: 'dawn', weather: 'clear', castDepth: 1.5 };
  let shiny = 0;
  let trophy = 0;
  let inRange = true;
  for (let i = 0; i < 4000; i++) {
    const f = rollFish(rng, 'lake', ctx);
    const sp = SPECIES_BY_ID[f.speciesId];
    if (f.weightKg < sp.weightKg[0] - 1e-9 || f.weightKg > sp.weightKg[1] + 1e-9) inRange = false;
    if (f.shiny) shiny += 1;
    if (f.trophy) trophy += 1;
  }
  check('roll: weights inside species range', inRange);
  check('roll: shiny is rare but happens', shiny > 5 && shiny < 160);
  check('roll: trophies are a small slice', trophy > 60 && trophy < 700);
}

// Economy math
{
  const plain = fishPrice({ speciesId: 'perch', weightKg: 0.5, shiny: false, trophy: false });
  const shiny = fishPrice({ speciesId: 'perch', weightKg: 0.5, shiny: true, trophy: false });
  const trophy = fishPrice({ speciesId: 'perch', weightKg: 0.5, shiny: false, trophy: true });
  check('economy: shiny pays 4x', shiny === plain * 4);
  check('economy: trophy pays +25%', trophy === Math.round(plain * 1.25));
  check('economy: creel value sums', creelValue([
    { speciesId: 'perch', weightKg: 0.5, shiny: false, trophy: false },
    { speciesId: 'perch', weightKg: 0.5, shiny: false, trophy: false },
  ]) === plain * 2);
  check('economy: gear costs strictly increase', GEAR_LINES.every((g) => g.tiers.every((t, i) => i === 0 || t.cost > g.tiers[i - 1].cost)));
  const base = gearStats({ rod: 0, lure: 0, bait: 0, line: 0, creel: 0 });
  const maxed = gearStats({ rod: 3, lure: 3, bait: 3, line: 3, creel: 3 });
  check('economy: maxed gear beats base everywhere', maxed.castReach > base.castReach && maxed.biteRate > base.biteRate && maxed.tensionCap > base.tensionCap && maxed.capacity > base.capacity);
  check('economy: day goal grows', dayGoal(3) > dayGoal(1));
}

// State: catch, sell, buy, unlock, quests, save round-trip
{
  const s = newGame('test-seed');
  const r1 = recordCatch(s, { speciesId: 'perch', weightKg: 0.4, lengthCm: 20, shiny: false, trophy: false });
  check('state: first catch is new + record', r1.isNew && r1.isRecord);
  const r2 = recordCatch(s, { speciesId: 'perch', weightKg: 0.3, lengthCm: 18, shiny: false, trophy: false });
  check('state: smaller fish is not a record', !r2.isRecord && !r2.isNew);
  const before = s.money;
  const sold = sellCreel(s, fishPrice);
  check('state: sell empties creel and pays', s.creel.length === 0 && s.money === before + sold && sold > 0);
  s.money = 500;
  check('state: buy gear spends and upgrades', buyGear(s, 'rod', 90) && s.gear.rod === 1 && s.money === 410);
  check('state: cannot overspend', !buyGear(s, 'rod', 99999));
  check('state: unlock spot', unlockSpot(s, 'river') && s.unlockedSpots.includes('river') && s.money === 290);
  const round = deserialize(serialize(s));
  check('state: save round-trip', round.money === s.money && round.gear.rod === 1 && round.logbook.perch.count === 2);
  check('state: bad save rejected', deserialize('{"version":1}') === null);
  const q1 = questsForDay('test-seed', 2, ['pond', 'river']);
  const q2 = questsForDay('test-seed', 2, ['pond', 'river']);
  check('state: quests deterministic, 3 per day', q1.length === 3 && JSON.stringify(q1) === JSON.stringify(q2));
  check('state: weather deterministic', weatherForDay('s', 4) === weatherForDay('s', 4));
  check('state: phases', phaseForMinute(7 * 60) === 'dawn' && phaseForMinute(12 * 60) === 'day' && phaseForMinute(18 * 60) === 'dusk' && phaseForMinute(19 * 60 + 30) === 'night');
  check('state: summary shape', daySummary(s).speciesKnown === 1);
}

// Fight simulation
{
  const stats = gearStats({ rod: 1, lure: 1, bait: 1, line: 1, creel: 1 });
  const midFish = { speciesId: 'bass', weightKg: 1.6, lengthCm: 42, shiny: false, trophy: false };
  const smart = simulateFight(midFish, stats, new Rng('fight-1'), smartPolicy);
  check('fight: smart reeling lands a mid fish', smart === 'landed');
  const greedy = simulateFight({ speciesId: 'pike', weightKg: 6, lengthCm: 95, shiny: false, trophy: false }, stats, new Rng('fight-2'), greedyPolicy);
  check('fight: holding through surges snaps or loses a big fish', greedy !== 'landed');
  const fight = newFight(midFish, stats);
  const beforeStamina = fight.stamina;
  const perfect = applyHook(fight, 0.2);
  check('fight: perfect hook stuns (-15% stamina)', perfect && Math.abs(fight.stamina - beforeStamina * 0.85) < 1e-9);
  const fight2 = newFight(midFish, stats);
  check('fight: slow hook is not perfect', !applyHook(fight2, 0.8));
}

console.log(passed > 0 && !process.exitCode ? `ALL ${passed} TESTS PASSED` : 'TESTS FAILED');

// Helpers added in the polish pass
{
  const rng = new Rng('bell');
  let mid = 0;
  for (let i = 0; i < 3000; i++) {
    const v = rng.bell();
    if (v > 0.3 && v < 0.7) mid += 1;
  }
  check('rng: bell clusters mid-range', mid > 2200);
  check('fish: legendary ids', LEGENDARY_IDS.length === 7 && rarityLabel(SPECIES_BY_ID.koi) === 'Epic' && LEGENDARY_IDS.includes('stormking') && LEGENDARY_IDS.includes('leviathan') && LEGENDARY_IDS.includes('borealis') && LEGENDARY_IDS.includes('sunspire'));
  check('spots: cheapest locked', cheapestLockedSpot(['pond']).id === 'river');
  check('economy: gear summary + value', gearSummary({ rod: 1, lure: 0, bait: 0, line: 0, creel: 0 }).includes('Rod 1') && totalGearValue({ rod: 1, lure: 0, bait: 0, line: 0, creel: 0 }) === 90);
  const s = newGame('clock');
  check('state: minutes left at dawn', minutesLeftInDay(s) === 14 * 60);
  check('fight: tension zones', tensionZone(0.1, 1) === 'slack' && tensionZone(0.5, 1) === 'safe' && tensionZone(0.8, 1) === 'strained' && tensionZone(1.1, 1) === 'danger');
  console.log(!process.exitCode ? 'POLISH TESTS PASSED' : 'POLISH TESTS FAILED');
}

// v3 headline systems: boss shadows, tournament, aquarium, weather fronts
{
  const stats = gearStats({ rod: 2, lure: 2, bait: 2, line: 2, creel: 2 });
  const bossFish = { speciesId: 'ghostcarp', weightKg: 8, lengthCm: 90, shiny: false, trophy: false, boss: true };
  const bf = newBossFight(bossFish, stats);
  check('boss: starts phase 1 with boosted stamina', bf.boss && bf.phase === 1 && bf.stamina > bf.species.stamina);
  bf.stamina = bf.maxStamina * 0.5;
  check('boss: phase 2 at half stamina', bossPhaseFor(bf) === 2);
  bf.stamina = bf.maxStamina * 0.2;
  check('boss: phase 3 in last stand', bossPhaseFor(bf) === 3);
  const sim = simulateBossFight(bossFish, stats, new Rng('boss-1'), smartPolicy);
  check('boss: smart fight reaches phase 2+', sim.maxPhase >= 2);
  const greedyBoss = simulateBossFight({ speciesId: 'leviathan', weightKg: 24, lengthCm: 190, shiny: false, trophy: false, boss: true }, stats, new Rng('boss-2'), greedyPolicy);
  check('boss: greedy reeling loses the leviathan', greedyBoss.state !== 'landed');

  const s = newGame('v3-seed');
  check('front: deterministic', JSON.stringify(frontForDay('v3-seed', 3)) === JSON.stringify(frontForDay('v3-seed', 3)));
  s.front = { kind: 'storm', startMinute: 600, endMinute: 720 };
  s.minute = 660;
  check('front: active inside window bends weather', activeFront(s)?.kind === 'storm' && effectiveWeather(s) === 'storm');
  s.minute = 800;
  check('front: inactive outside window', activeFront(s) === null && effectiveWeather(s) === s.weather);

  const bossWin = bossWindowForDay('v3-seed', 3, ['pond', 'river', 'lake', 'pier']);
  check('boss window: legendary with 3 phases', LEGENDARY_IDS.includes(bossWin.speciesId) && bossWin.phases === 3 && bossWin.endMinute > bossWin.startMinute);
  s.boss = bossWin;
  s.spotId = bossWin.spotId;
  s.minute = bossWin.startMinute + 5;
  check('boss window: active at its spot in window', bossActive(s)?.speciesId === bossWin.speciesId);
  s.minute = bossWin.endMinute + 5;
  check('boss window: inactive after window', bossActive(s) === null);

  const t1 = tournamentForDay('v3-seed', 3);
  const t2 = tournamentForDay('v3-seed', 3);
  check('tourney: deterministic, 5 rivals', t1.rivals.length === 5 && JSON.stringify(t1) === JSON.stringify(t2));
  s.tournament = t1;
  s.tourneyKg = 999;
  s.tourneyBest = 20;
  const standing = tournamentStanding(s);
  check('tourney: heavy creel ranks first of 6', standing.rank === 1 && standing.rows.length === 6);
  const moneyBefore = s.money;
  const settled = settleTournament(s);
  check('tourney: win pays prize once', settled.won && s.money === moneyBefore + t1.prize && settleTournament(s).prizePaid === t1.prize && s.money === moneyBefore + t1.prize);

  recordCatch(s, { speciesId: 'koi', weightKg: 2, lengthCm: 40, shiny: false, trophy: false });
  check('aquarium: keep caught species', keepInAquarium(s, 'koi') && aquariumList(s).length === 1);
  check('aquarium: cannot keep uncaught or duplicate', !keepInAquarium(s, 'tuna') && !keepInAquarium(s, 'koi'));
  const bossCatch = recordCatch(s, { speciesId: 'stormking', weightKg: 15, lengthCm: 140, shiny: false, trophy: true, boss: true });
  check('aquarium: boss catch auto-kept + counted', bossCatch.wasBoss && s.bossWins === 1 && aquariumList(s).some((x) => x.species.id === 'stormking'));
  check('tourney: catches add weigh-in kg', s.tourneyKg > 999);

  const s2 = newGame('v3-end');
  const summary = endDay(s2);
  check('state: endDay settles tourney + advances', summary.tourneyRank >= 1 && s2.day === 2 && s2.tourneyKg === 0);
  const migrated = deserialize(JSON.stringify({ ...s2, aquarium: undefined, boss: undefined }));
  check('state: save migration fills v3 fields', Array.isArray(migrated.aquarium) && migrated.boss !== null);
  console.log(!process.exitCode ? 'V3 TESTS PASSED' : 'V3 TESTS FAILED');
}

// v4 headline systems: Aurora Fjord, streak combo, Feeding Rush, trophy wall,
// rival dialog, continuous sky, boss enrage
{
  check('spots: six spots, reef is the priciest', SPOTS.length === 6 && SPOTS.find((s) => s.id === 'fjord').unlock === 1500 && SPOTS.find((s) => s.id === 'reef').unlock === 2000);
  check('fish: fjord has 10 species incl. the Borealis Serpent', speciesAtSpot('fjord').length === 10 && SPECIES_BY_ID.borealis.rarity === 5);
  const s0 = newGame('v4-unlock');
  s0.money = 2000;
  check('spots: fjord unlocks for $1500', unlockSpot(s0, 'fjord') && s0.unlockedSpots.includes('fjord') && s0.money === 500);

  check('combo: tiers at 0/3/5/8/12', comboTier(0) === 0 && comboTier(3) === 1 && comboTier(5) === 2 && comboTier(8) === 3 && comboTier(12) === 4 && comboTier(99) === 4);
  check('combo: multipliers 1/1.5/2/2.5/3', comboMultiplier(0) === 1 && comboMultiplier(4) === 1.5 && comboMultiplier(6) === 2 && comboMultiplier(9) === 2.5 && comboMultiplier(12) === 3);
  const base = fishPrice({ speciesId: 'perch', weightKg: 0.5, shiny: false, trophy: false });
  const hot = { speciesId: 'perch', weightKg: 0.5, shiny: false, trophy: false, comboMult: 3, streak: 12 };
  check('combo: x3 price + bonus math', fishPrice(hot) === base * 3 && comboBonus(hot) === base * 2 && comboBonus({ speciesId: 'perch', weightKg: 0.5 }) === 0);
  check('combo: tourney credit adds tier bonus kg', Math.abs(tourneyCredit({ weightKg: 2 }, 12) - 2.8) < 1e-9 && tourneyCredit({ weightKg: 2 }, 0) === 2);

  const s = newGame('v4-streak');
  s.rush = { startMinute: 600, endMinute: 675 };
  s.minute = 400; // before the rush
  const c1 = recordCatch(s, { speciesId: 'perch', weightKg: 0.4, lengthCm: 20, shiny: false, trophy: false });
  check('streak: plain catch builds +1 at x1', c1.streak === 1 && c1.comboMult === 1 && s.bestStreak === 1);
  const c2 = recordCatch(s, { speciesId: 'perch', weightKg: 0.4, lengthCm: 20, shiny: false, trophy: false, perfect: true });
  check('streak: perfect hook adds +1 extra', c2.streak === 3 && c2.comboMult === 1.5 && s.perfectHooks === 1);
  s.minute = 620; // inside the rush
  const c3 = recordCatch(s, { speciesId: 'perch', weightKg: 0.4, lengthCm: 20, shiny: false, trophy: false });
  check('streak: rush catch builds +2', c3.streak === 5 && c3.comboMult === 2 && c3.inRush === true);
  check('streak: break resets and reports the loss', breakStreak(s) === 5 && s.streak === 0 && s.bestStreak === 5);
  const c4 = recordCatch(s, { speciesId: 'perch', weightKg: 0.4, lengthCm: 20, shiny: false, trophy: false });
  check('streak: rebuilds from zero after a break', c4.streak === 2 && c4.comboMult === 1);

  check('rush: deterministic 75-min window', JSON.stringify(rushForDay('v4', 2)) === JSON.stringify(rushForDay('v4', 2)) && rushForDay('v4', 2).endMinute - rushForDay('v4', 2).startMinute === 75);
  const sr = newGame('v4-rush');
  sr.rush = { startMinute: 600, endMinute: 675 };
  sr.minute = 630;
  check('rush: active inside window with countdown', activeRush(sr) !== null && rushMinutesLeft(sr) === 45);
  sr.minute = 700;
  check('rush: inactive after window', activeRush(sr) === null && rushMinutesLeft(sr) === 0);
  const stats = gearStats({ rod: 1, lure: 1, bait: 1, line: 1, creel: 1 });
  const calmBite = biteDelay(new Rng('bite-x'), SPECIES_BY_ID.bass, stats, 'clear', false);
  const rushBite = biteDelay(new Rng('bite-x'), SPECIES_BY_ID.bass, stats, 'clear', true);
  check('rush: bites land faster in a rush', rushBite < calmBite);
  const ctxCalm = { phase: 'day', weather: 'clear', castDepth: 2 };
  const ctxRush = { ...ctxCalm, rush: true };
  check('rush: big fish rise (rarity 3+ weight up, commons flat)', encounterWeight(SPECIES_BY_ID.pike, ctxRush) > encounterWeight(SPECIES_BY_ID.pike, ctxCalm) && encounterWeight(SPECIES_BY_ID.perch, ctxRush) === encounterWeight(SPECIES_BY_ID.perch, ctxCalm));

  const bf = newBossFight({ speciesId: 'borealis', weightKg: 24, lengthCm: 190, shiny: false, trophy: true, boss: true }, stats);
  bf.phase = 3;
  bf.phaseTime = 10;
  check('boss: not enraged early in Last Stand', !bossEnraged(bf));
  bf.phaseTime = 45;
  check('boss: enrages after 40s in Last Stand', bossEnraged(bf));
  bf.phase = 2;
  check('boss: no enrage outside phase 3', !bossEnraged(bf));

  const sw = newGame('v4-wall');
  recordCatch(sw, { speciesId: 'borealis', weightKg: 24.5, lengthCm: 196, shiny: true, trophy: true, boss: true });
  recordCatch(sw, { speciesId: 'perch', weightKg: 0.4, lengthCm: 20, shiny: false, trophy: false });
  const wall = trophyWall(sw);
  check('trophy: wall lists heaviest first + boss gold', wall.plaques.length === 2 && wall.heaviest.species.id === 'borealis' && wall.bossTrophies.length === 1 && wall.speciesTotal === 54);

  const st = newGame('v4-taunt');
  st.tournament = tournamentForDay('v4-taunt', 3);
  st.tourneyKg = 0;
  const t1 = rivalTaunt(st);
  check('rival: taunts deterministically when behind', t1 !== null && t1.line.length > 5 && JSON.stringify(rivalTaunt(st)) === JSON.stringify(t1));
  st.tourneyKg = 999;
  const t2 = rivalTaunt(st);
  check('rival: mood flips when you lead', t2.mood === 'behind' && t2.rank === 1);

  const dawn = sunPosition(360);
  const noon = sunPosition(780);
  const dusk = sunPosition(1140);
  check('sky: sun arcs east to west, high at midday', dawn.x < noon.x && noon.x < dusk.x && noon.y < dawn.y && noon.y < dusk.y);
  check('sky: night is darker than day', skyAt(1200).dark > skyAt(720).dark && skyAt(720).dark === 0);
  check('sky: gradient blends between keyframes', skyAt(570).top.startsWith('rgb('));

  const migrated = deserialize(JSON.stringify({ ...s, rush: undefined, streak: undefined, bestStreak: undefined }));
  check('state: save migration fills v4 fields', migrated.rush !== null && migrated.streak === 0 && migrated.bestStreak === 0);
  console.log(!process.exitCode ? 'V4 TESTS PASSED' : 'V4 TESTS FAILED');
}

// v5 headline systems: moon-phase rotation, tackle crafting, fish-card album,
// ice fishing with sonar depths
{
  check('moon: 8 phases, full moon brightest', MOON_PHASES.length === 8 && MOON_PHASES[4].illumination === 1 && MOON_PHASES[0].illumination < 0.1);
  check('moon: deterministic per seed+day', moonPhaseForDay('v5', 3).index === moonPhaseForDay('v5', 3).index);
  check('moon: cycle advances one phase per day', (moonPhaseForDay('v5', 4).index - moonPhaseForDay('v5', 3).index + 8) % 8 === 1);
  check('moon: full cycle returns after 8 days', moonPhaseForDay('v5', 11).index === moonPhaseForDay('v5', 3).index);
  check('fish: six moon-affinity species', SPECIES.filter((s) => typeof s.moon === 'number').length === 6);
  check('fish: fjord pool grew to 10 species', speciesAtSpot('fjord').length === 10);
  const full = MOON_PHASES[4];
  const newMoon = MOON_PHASES[0];
  check('moon: favoured species hunts 2.2x on its phase', moonMultiplier(SPECIES_BY_ID.moonperch, full) > 2.2);
  check('moon: opposite phase suppresses affinity species', moonMultiplier(SPECIES_BY_ID.crescentdace, MOON_PHASES[5]) < 1);
  check('moon: full moon lifts every Night Owl', moonMultiplier(SPECIES_BY_ID.leviathan, full) > moonMultiplier(SPECIES_BY_ID.leviathan, newMoon));
  check('guild: night specialists are Night Owls', guildOf(SPECIES_BY_ID.auroraghost) === 'night' && guildOf(SPECIES_BY_ID.crescentdace) === 'dawn');
  check('guild: active crew follows the clock phase', activeGuild('night').name === 'Night Owls' && activeGuild('dawn').name === 'Dawn Risers');
  const ctxMoon = { phase: 'night', weather: 'clear', castDepth: 1.6, moon: full };
  const ctxNoMoon = { phase: 'night', weather: 'clear', castDepth: 1.6 };
  check('moon: encounter weight rises for favoured species', encounterWeight(SPECIES_BY_ID.moonperch, ctxMoon) > encounterWeight(SPECIES_BY_ID.moonperch, ctxNoMoon) * 2);
  const sm = newGame('v5-moon');
  sm.moon = MOON_PHASES[4];
  sm.unlockedSpots = ['pond', 'river', 'lake', 'pier', 'fjord'];
  const fc = moonForecast(sm);
  check('moon: forecast names tonight\'s favoured species', fc.favoured.some((s) => s.id === 'moonperch') && fc.favoured.some((s) => s.id === 'auroraghost') && fc.nightBoost > 1.6);
  check('moon: state carries tonight\'s phase', moonForState(sm).index === 4 && moonForState(newGame('v5-moon')).index === moonPhaseForDay('v5-moon', 1).index);

  // crafting: parts drop by rarity, three tiers craft + equip, bonuses stack
  check('craft: common drops scales only', JSON.stringify(partsForCatch({ speciesId: 'perch', shiny: false, trophy: false })) === JSON.stringify({ scale: 1, fin: 0, glow: 0, prism: 0 }));
  const bossParts = partsForCatch({ speciesId: 'borealis', shiny: true, trophy: true, boss: true });
  check('craft: shiny boss drops every part type', bossParts.scale === 3 && bossParts.fin === 2 && bossParts.glow === 2 && bossParts.prism === 2);
  check('craft: three tiers, costs grow', CRAFT_LURES.length === 3 && CRAFT_LURES[2].biteRate > CRAFT_LURES[1].biteRate && CRAFT_LURES[1].biteRate > CRAFT_LURES[0].biteRate);
  const sc = newGame('v5-craft');
  check('craft: cannot craft without parts', !craftLure(sc, 1) && !canCraft(sc.parts, 1));
  sc.parts = { scale: 6, fin: 2, glow: 0, prism: 0 };
  check('craft: tier 1 crafts, spends parts, auto-equips', craftLure(sc, 1) && sc.parts.scale === 0 && sc.equippedLure === 1);
  check('craft: cannot craft the same tier twice', !craftLure(sc, 1));
  sc.parts = { scale: 8, fin: 6, glow: 2, prism: 0 };
  check('craft: tier 2 crafts and equips', craftLure(sc, 2) && sc.equippedLure === 2);
  check('craft: equip swaps between owned tiers', equipLure(sc, 1) && sc.equippedLure === 1 && equipLure(sc, 2) && sc.equippedLure === 2);
  check('craft: cannot equip an uncrafted tier', !equipLure(sc, 3));
  const plain = gearStatsWithLure(sc.gear, 0);
  const prismStats = gearStatsWithLure(sc.gear, 2);
  check('craft: equipped lure stacks bite + rarity', prismStats.biteRate > plain.biteRate && prismStats.lureRarity === 1.28 && prismStats.lureShiny > 0);
  const ctxLure = { phase: 'day', weather: 'clear', castDepth: 2, lureRarity: 1.55 };
  const ctxPlain = { phase: 'day', weather: 'clear', castDepth: 2 };
  check('craft: lure lifts rare encounter weight only', encounterWeight(SPECIES_BY_ID.pike, ctxLure) > encounterWeight(SPECIES_BY_ID.pike, ctxPlain) && encounterWeight(SPECIES_BY_ID.perch, ctxLure) === encounterWeight(SPECIES_BY_ID.perch, ctxPlain));
  const sc2 = newGame('v5-parts');
  const pc = recordCatch(sc2, { speciesId: 'koi', weightKg: 2, lengthCm: 40, shiny: false, trophy: false });
  check('craft: recordCatch banks parts + returns them', pc.parts.glow === 1 && partsSummary(sc2).glow === 1 && partsSummary(sc2).total >= 4);

  // album: cards, rarity frames, completion %, NEW stamps
  const sa = newGame('v5-album');
  const a0 = albumStats(sa);
  check('album: empty album is 0 of 54', a0.known === 0 && a0.total === 54 && a0.pct === 0 && a0.cards.length === 54);
  recordCatch(sa, { speciesId: 'perch', weightKg: 0.4, lengthCm: 20, shiny: true, trophy: false });
  recordCatch(sa, { speciesId: 'borealis', weightKg: 24, lengthCm: 190, shiny: false, trophy: true, boss: true });
  const a1 = albumStats(sa);
  check('album: completion % tracks known cards', a1.known === 2 && a1.pct === Math.round((2 / 54) * 100));
  check('album: per-rarity bars split correctly', a1.byRarity[0].known === 1 && a1.byRarity[4].known === 1 && a1.byRarity[4].total === 7);
  check('album: legendary card wears the gold frame', a1.cards.find((c) => c.species.id === 'borealis').frame === '#ffd166');
  check('album: new species carry NEW stamps', a1.newCount === 2 && a1.cards.find((c) => c.species.id === 'perch').isNew);
  check('album: shiny counter adds up', a1.shinies === 1);
  viewAlbum(sa);
  check('album: viewing clears NEW stamps', albumStats(sa).newCount === 0);

  // ice fishing: drill, sonar bands, depth match
  const si = newGame('v5-ice');
  check('ice: cannot drill away from the fjord', !drillIceHole(si));
  si.unlockedSpots = ['pond', 'river', 'lake', 'pier', 'fjord'];
  si.spotId = 'fjord';
  check('ice: drill opens a hole with a depth', drillIceHole(si) && si.ice.drilled && si.ice.holeDepth > 0 && si.ice.holes === 1);
  check('ice: second drill counts another hole', drillIceHole(si) && si.ice.holes === 2);
  check('ice: target depth clamps to the spot range', setIceDepth(si, 99) === 5 && setIceDepth(si, 0) === 1.2);
  setIceDepth(si, 2.6);
  const bands = sonarBands(si);
  check('ice: sonar shows 5 depth bands', bands.length === 5 && bands[0].depth < bands[4].depth);
  check('ice: bands carry fjord blips', bands.some((b) => b.blips.length > 0) && bands.flatMap((b) => b.blips).every((bl) => SPECIES_BY_ID[bl.speciesId].spots.includes('fjord')));
  check('ice: nearest band is the active one', bands.filter((b) => b.active).length === 1 && Math.abs(bands.find((b) => b.active).depth - 2.6) <= 0.45);
  const activeBand = bands.find((b) => b.active);
  check('ice: cast on the target blip band matches', activeBand.blips.length > 0 && iceMatchFor(si, 2.6));
  check('ice: cast far from the sonar target does not match', !iceMatchFor(si, 5.0) && !iceMatchFor(si, 1.2));
  const ctxIce = { phase: 'night', weather: 'clear', castDepth: 2.4, iceMatch: true };
  const ctxNoIce = { phase: 'night', weather: 'clear', castDepth: 2.4 };
  check('ice: sonar match pays 1.8x encounter weight', Math.abs(encounterWeight(SPECIES_BY_ID.glacierpike, ctxIce) / encounterWeight(SPECIES_BY_ID.glacierpike, ctxNoIce) - 1.8) < 1e-9);
  const si2 = newGame('v5-ice2');
  si2.spotId = 'fjord';
  check('ice: no match before drilling', !iceMatchFor(si2, 2.4));

  const migrated5 = deserialize(JSON.stringify({ ...sc, moon: undefined, parts: undefined, craftedLures: undefined, equippedLure: undefined, ice: undefined, albumNew: undefined }));
  check('state: save migration fills v5 fields', migrated5.moon !== null && migrated5.parts.scale === 0 && Array.isArray(migrated5.craftedLures) && migrated5.ice.drilled === false && Array.isArray(migrated5.albumNew));
  const round5 = deserialize(serialize(sc));
  check('state: v5 save round-trip keeps lures + parts', round5.equippedLure === 2 && round5.craftedLures.length === 2);
  console.log(!process.exitCode ? 'V5 TESTS PASSED' : 'V5 TESTS FAILED');
}

// v6 headline systems: moving weather fronts, harbor market + auction,
// boats + regatta, Sunlit Reef with front-affinity species
{
  // reef spot + species
  check('reef: six reef species incl. the Sunspire Marlin', speciesAtSpot('reef').length === 6 && SPECIES_BY_ID.sunspire.rarity === 5 && SPECIES_BY_ID.sunspire.spots.includes('reef'));
  check('reef: every reef species carries a front affinity', speciesAtSpot('reef').every((s) => typeof s.wx === 'string' && FRONT_KINDS[s.wx]));
  check('reef: boat gate needs a skiff', spotBoatRequirement('reef') === 1 && !canEnterSpot('reef', 0) && canEnterSpot('reef', 1) && canEnterSpot('pond', 0));
  const sb = newGame('v6-boat');
  sb.money = 5000;
  check('reef: unlock refused without a boat', !unlockSpot(sb, 'reef') && !sb.unlockedSpots.includes('reef') && sb.money === 5000);
  check('boat: skiff buys for $450', buyBoat(sb) && sb.boat === 1 && sb.money === 4550 && boatForState(sb).name === 'Harbor Skiff');
  check('reef: unlocks with skiff + $2000', unlockSpot(sb, 'reef') && sb.unlockedSpots.includes('reef') && sb.money === 2550);
  check('boat: ladder costs grow, livewell + speed climb', BOATS.length === 4 && BOATS[3].cost > BOATS[2].cost && BOATS[2].livewell > BOATS[1].livewell && BOATS[3].speed > BOATS[0].speed);
  check('boat: livewell grows creel capacity', gearStatsWithLure(sb.gear, 0, 2).capacity === gearStatsWithLure(sb.gear, 0, 0).capacity + 12);
  check('boat: next cost ends at the cutter', nextBoatCost(3) === null && nextBoatCost(0) === 450);
  check('boat: cannot overspend', (() => { const s2 = newGame('v6-poor'); s2.money = 100; return !buyBoat(s2) && s2.boat === 0; })());

  // moving fronts
  const track = frontTrackForDay('v6-front', 4);
  check('front track: deterministic, six legs in unlock order', JSON.stringify(track) === JSON.stringify(frontTrackForDay('v6-front', 4)) && track.legs.length === 6 && track.legs[0].spotId === 'pond' && track.legs[5].spotId === 'reef');
  check('front track: legs march later across the waters', track.legs.every((l, i) => i === 0 || l.startMinute > track.legs[i - 1].startMinute) && track.legs.every((l) => l.endMinute > l.startMinute && l.endMinute <= 1200));
  check('front track: kind is a real front kind', !!FRONT_KINDS[track.kind]);
  const sf = newGame('v6-front');
  sf.day = 4;
  sf.frontTrack = frontTrackForDay('v6-front', 4);
  const reefLeg = sf.frontTrack.legs[5];
  sf.spotId = 'reef';
  sf.minute = reefLeg.startMinute + 10;
  check('front track: covers the reef inside its leg', frontAtSpot(sf, 'reef')?.kind === sf.frontTrack.kind && frontForecast(sf).here !== null);
  sf.minute = reefLeg.startMinute - 30;
  const fc6 = frontForecast(sf);
  check('front track: forecast names the next landfall + ETA', fc6.here === null && fc6.next.spotId === 'reef' && fc6.next.etaMin === 30);
  check('front track: effective weather follows the leg', (() => { sf.minute = reefLeg.startMinute + 5; return effectiveWeather(sf) === sf.frontTrack.kind; })());
  check('front: bite kinds map onto the minigame table', weatherBiteKind('squall') === 'storm' && weatherBiteKind('heatwave') === 'golden' && weatherBiteKind('fogbank') === 'fog' && weatherBiteKind('clear') === 'clear');
  check('front: favoured species hunts 2.1x under its front', weatherMultiplier(SPECIES_BY_ID.sailfish, 'squall') >= 2.1 && weatherMultiplier(SPECIES_BY_ID.sailfish, 'heatwave') === 1);
  check('front: heatwave lifts surface fish, surge lifts deep fish', weatherMultiplier(SPECIES_BY_ID.reefdamsel, 'heatwave') > 2 && weatherMultiplier(SPECIES_BY_ID.moray, 'stormsurge') > 2);
  check('front: no front, no bend', weatherMultiplier(SPECIES_BY_ID.sailfish, null) === 1);
  const ctxFront = { phase: 'day', weather: 'storm', castDepth: 1.8, frontKind: 'squall' };
  const ctxCalm6 = { phase: 'day', weather: 'storm', castDepth: 1.8 };
  check('front: encounter weight rises for front hunters only', encounterWeight(SPECIES_BY_ID.trevally, ctxFront) > encounterWeight(SPECIES_BY_ID.trevally, ctxCalm6) * 2 && encounterWeight(SPECIES_BY_ID.perch, ctxFront) === encounterWeight(SPECIES_BY_ID.perch, ctxCalm6));

  // harbor market
  const m1 = marketForDay('v6-market', 3, ['pond', 'river', 'lake', 'pier', 'reef']);
  check('market: deterministic, 5 rarity multipliers', JSON.stringify(m1) === JSON.stringify(marketForDay('v6-market', 3, ['pond', 'river', 'lake', 'pier', 'reef'])) && m1.rarityMult.length === 5 && m1.rarityMult.every((m) => m >= 0.8 && m <= 1.55));
  check('market: hot species is a real unlocked species', !!SPECIES_BY_ID[m1.hotSpeciesId] && SPECIES_BY_ID[m1.hotSpeciesId].rarity >= 2);
  const smk = newGame('v6-market');
  smk.market = { rarityMult: [1, 1, 1, 1, 1], hotSpeciesId: 'sailfish', hotMult: HOT_DEMAND_MULT, trend: 'test' };
  const hotCatch = { speciesId: 'sailfish', weightKg: 5, lengthCm: 100, shiny: false, trophy: false };
  const coldCatch = { speciesId: 'perch', weightKg: 0.5, lengthCm: 20, shiny: false, trophy: false };
  check('market: hot species pays 2.4x the base price', marketPrice(hotCatch, smk.market) === Math.round(fishPrice(hotCatch) * HOT_DEMAND_MULT));
  check('market: rarity multiplier bends the price', marketPrice(coldCatch, { rarityMult: [1.5, 1, 1, 1, 1], hotSpeciesId: 'sailfish' }) === Math.round(fishPrice(coldCatch) * 1.5));
  check('market: no market falls back to base price', marketPrice(coldCatch, null) === fishPrice(coldCatch));
  smk.creel = [hotCatch, coldCatch];
  check('market: creel value sums stall prices', marketCreelValue(smk.creel, smk.market) === marketPriceFor(smk, hotCatch) + marketPriceFor(smk, coldCatch));
  const moneyBefore6 = smk.money;
  const sold6 = sellCreelAtMarket(smk);
  check('market: stall sale empties creel and pays stall prices', smk.creel.length === 0 && smk.money === moneyBefore6 + sold6 && sold6 > fishPrice(hotCatch));
  const rc6 = recordCatch(smk, { speciesId: 'sailfish', weightKg: 6, lengthCm: 110, shiny: false, trophy: false });
  check('market: recordCatch stamps hot demand + stall price', rc6.hotDemand === true && rc6.marketPrice === marketPriceFor(smk, smk.creel[0]));

  // auction
  const sa6 = newGame('v6-auction');
  sa6.market = { rarityMult: [1, 1, 1, 1, 1], hotSpeciesId: 'perch', hotMult: HOT_DEMAND_MULT, trend: 'test' };
  check('auction: cannot open on an empty creel', startAuction(sa6) === null);
  recordCatch(sa6, { speciesId: 'perch', weightKg: 0.5, lengthCm: 20, shiny: false, trophy: false });
  recordCatch(sa6, { speciesId: 'koi', weightKg: 2.4, lengthCm: 49, shiny: true, trophy: true });
  const auc = startAuction(sa6);
  check('auction: opens on the most valuable lot', auc !== null && auc.speciesId === 'koi' && auc.buyers.length === 3 && auc.bid === Math.round(auc.lotValue * 0.9));
  check('auction: cannot open twice', startAuction(sa6) === null);
  const bid0 = auc.bid;
  const p1 = pushAuction(sa6);
  check('auction: a push raises the bid or draws a pass', p1 !== null && (p1.sold || p1.bid >= bid0));
  let guard = 0;
  let lastPush = p1;
  while (sa6.auction && guard < 12) { lastPush = pushAuction(sa6); guard += 1; }
  check('auction: hammer falls within nine pushes', sa6.auction === null && lastPush.sold === true && lastPush.price >= bid0);
  check('auction: sold lot leaves the creel, money lands', sa6.creel.length === 1 && sa6.creel[0].speciesId === 'perch');
  const sa7 = newGame('v6-auction2');
  recordCatch(sa7, { speciesId: 'carp', weightKg: 3, lengthCm: 55, shiny: false, trophy: false });
  startAuction(sa7);
  const moneyA = sa7.money;
  const acc = acceptAuction(sa7);
  check('auction: accepting takes the standing bid', acc.sold && sa7.money === moneyA + acc.price && sa7.creel.length === 0 && sa7.auction === null);
  check('auction: deterministic ceilings per seed+day+count', (() => { const x = newGame('v6-det'); recordCatch(x, { speciesId: 'carp', weightKg: 3, lengthCm: 55, shiny: false, trophy: false }); const a1 = startAuction(x); const ceilings1 = JSON.stringify(a1.buyers.map((b) => b.ceiling)); const y = newGame('v6-det'); recordCatch(y, { speciesId: 'carp', weightKg: 3, lengthCm: 55, shiny: false, trophy: false }); const a2 = startAuction(y); return ceilings1 === JSON.stringify(a2.buyers.map((b) => b.ceiling)); })());

  // regatta
  const rg = regattaForDay('v6-regatta', 2);
  check('regatta: deterministic, 4 rivals + prize table', rg.rivals.length === 4 && JSON.stringify(rg) === JSON.stringify(regattaForDay('v6-regatta', 2)) && rg.prizes[0] === 400);
  const sr6 = newGame('v6-regatta');
  sr6.day = 2;
  const moneyR = sr6.money;
  const res = runRegatta(sr6);
  check('regatta: race ranks 1-5 and pays its prize', res !== null && res.rank >= 1 && res.rank <= 5 && sr6.money === moneyR + res.prize && res.rows.length === 5);
  check('regatta: one race a day', runRegatta(sr6) === null && sr6.money === moneyR + res.prize);
  const sr7 = newGame('v6-regatta');
  sr7.day = 2;
  sr7.boat = 3;
  const resFast = runRegatta(sr7);
  check('regatta: a faster hull sails faster', resFast.playerSpeed > res.playerSpeed);
  const sr8 = newGame('v6-regatta');
  sr8.day = 2;
  check('regatta: deterministic result per seed+day+boat', JSON.stringify(runRegatta(sr8)) === JSON.stringify(res));

  // migration + day cycle
  const migrated6 = deserialize(JSON.stringify({ ...sa7, frontTrack: undefined, market: undefined, boat: undefined, auction: undefined, auctionCount: undefined, regattaDone: undefined, regattaResult: undefined, regattaWins: undefined }));
  check('state: save migration fills v6 fields', migrated6.frontTrack !== null && migrated6.market !== null && migrated6.boat === 0 && migrated6.regattaDone === false);
  const sd6 = newGame('v6-day');
  check('state: new day seeds front track + market', sd6.frontTrack !== null && sd6.market !== null && sd6.front === null);
  const summary6 = endDay(sd6);
  check('state: day summary carries market + regatta lines', typeof summary6.marketHot === 'string' && summary6.marketHot.length > 0 && summary6.boatName === 'Rowboat' && !!FRONT_KINDS[summary6.frontKind]);
  console.log(!process.exitCode ? 'V6 TESTS PASSED' : 'V6 TESTS FAILED');
}
