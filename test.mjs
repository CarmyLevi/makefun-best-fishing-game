// Node test suite for Tide & Timber's pure game logic. Run: node test.mjs
// Output is deterministic: two runs must be byte-identical.

import { Rng, hashSeed } from './game/src/rng.js';
import { SPECIES, SPECIES_BY_ID, speciesAtSpot, rollFish } from './game/src/fish-data.js';
import { SPOTS } from './game/src/spots.js';
import { GEAR_LINES, gearStats, fishPrice, creelValue, dayGoal, gearSummary, totalGearValue } from './game/src/economy.js';
import {
  newGame, recordCatch, sellCreel, buyGear, unlockSpot, serialize, deserialize,
  questsForDay, weatherForDay, phaseForMinute, daySummary, minutesLeftInDay,
  frontForDay, activeFront, effectiveWeather, bossWindowForDay, bossActive,
  tournamentForDay, tournamentStanding, settleTournament, keepInAquarium, aquariumList, endDay,
} from './game/src/state.js';
import { simulateFight, simulateBossFight, smartPolicy, greedyPolicy, newFight, newBossFight, bossPhaseFor, applyHook, tensionZone } from './game/src/minigame.js';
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
  check('fish: exactly 36 species', SPECIES.length === 36);
  check('fish: unique ids', new Set(SPECIES.map((s) => s.id)).size === 36);
  check('fish: five legendaries', SPECIES.filter((s) => s.rarity === 5).length === 5);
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
  check('fish: legendary ids', LEGENDARY_IDS.length === 5 && rarityLabel(SPECIES_BY_ID.koi) === 'Epic' && LEGENDARY_IDS.includes('stormking') && LEGENDARY_IDS.includes('leviathan'));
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
