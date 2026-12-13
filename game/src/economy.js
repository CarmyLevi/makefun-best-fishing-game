// Money and gear. Five gear lines, four tiers each; every tier is a real,
// measurable improvement the minigame reads (cast reach, bite rate, tension
// tolerance, reel speed, creel capacity).

import { SPECIES_BY_ID } from './fish-data.js';

export const GEAR_LINES = [
  {
    id: 'rod', name: 'Rod', icon: '🎣',
    tiers: [
      { name: 'Bamboo Rod', cost: 0, castReach: 1.0 },
      { name: 'Cedar Rod', cost: 90, castReach: 1.12 },
      { name: 'Carbon Rod', cost: 260, castReach: 1.25 },
      { name: 'Heron King Rod', cost: 650, castReach: 1.4 },
    ],
  },
  {
    id: 'lure', name: 'Lure', icon: '🪝',
    tiers: [
      { name: 'Plain Hook', cost: 0, biteRate: 1.0 },
      { name: 'Feather Fly', cost: 70, biteRate: 1.15 },
      { name: 'Silver Spoon', cost: 220, biteRate: 1.32 },
      { name: 'Moon Moth Lure', cost: 540, biteRate: 1.5 },
    ],
  },
  {
    id: 'bait', name: 'Bait', icon: '🪱',
    tiers: [
      { name: 'Bread Crumb', cost: 0, rarityBias: 1.0 },
      { name: 'Garden Worm', cost: 80, rarityBias: 1.12 },
      { name: 'Shrimp Paste', cost: 240, rarityBias: 1.28 },
      { name: 'Golden Roe', cost: 600, rarityBias: 1.45 },
    ],
  },
  {
    id: 'line', name: 'Line', icon: '🧵',
    tiers: [
      { name: 'Cotton Line', cost: 0, tensionCap: 1.0 },
      { name: 'Braided Line', cost: 100, tensionCap: 1.18 },
      { name: 'Steel Leader', cost: 300, tensionCap: 1.38 },
      { name: 'Ghost Silk Line', cost: 720, tensionCap: 1.6 },
    ],
  },
  {
    id: 'creel', name: 'Creel', icon: '🧺',
    tiers: [
      { name: 'Cloth Sack', cost: 0, capacity: 8 },
      { name: 'Wicker Creel', cost: 85, capacity: 14 },
      { name: 'Iced Chest', cost: 250, capacity: 22 },
      { name: 'Marlin Vault', cost: 620, capacity: 34 },
    ],
  },
];

export const GEAR_BY_ID = Object.fromEntries(GEAR_LINES.map((g) => [g.id, g]));

export function gearStats(gear) {
  const stats = { castReach: 1, biteRate: 1, rarityBias: 1, tensionCap: 1, capacity: 8, reelSpeed: 1 };
  for (const line of GEAR_LINES) {
    const tier = line.tiers[gear[line.id] ?? 0];
    for (const key of Object.keys(stats)) {
      if (tier[key] !== undefined) stats[key] = tier[key];
    }
  }
  stats.reelSpeed = 0.9 + 0.12 * (gear.rod ?? 0);
  return stats;
}

export function nextTierCost(gear, lineId) {
  const line = GEAR_BY_ID[lineId];
  const tier = gear[lineId] ?? 0;
  if (tier >= line.tiers.length - 1) return null;
  return line.tiers[tier + 1].cost;
}

// Streak combo: consecutive landed fish build a hot streak. The combo tier
// multiplies the sale price of every fish caught while the streak is alive,
// so a long run of clean landings is worth far more than the same fish
// caught one at a time. A snapped line or an escape breaks the streak.
export const COMBO_TIERS = [
  { minStreak: 0, mult: 1, label: 'x1' },
  { minStreak: 3, mult: 1.5, label: 'x1.5' },
  { minStreak: 5, mult: 2, label: 'x2' },
  { minStreak: 8, mult: 2.5, label: 'x2.5' },
  { minStreak: 12, mult: 3, label: 'x3' },
];

export function comboTier(streak) {
  let tier = 0;
  COMBO_TIERS.forEach((t, i) => { if (streak >= t.minStreak) tier = i; });
  return tier;
}

export function comboMultiplier(streak) {
  return COMBO_TIERS[comboTier(streak)].mult;
}

export function comboLabel(streak) {
  return COMBO_TIERS[comboTier(streak)].label;
}

export function nextComboAt(streak) {
  const next = COMBO_TIERS.find((t) => t.minStreak > streak);
  return next ? next.minStreak : null;
}

export function fishPrice(catchEntry) {
  const species = SPECIES_BY_ID[catchEntry.speciesId];
  let price = species.price * catchEntry.weightKg;
  if (catchEntry.shiny) price *= 4;
  if (catchEntry.trophy) price *= 1.25;
  if (catchEntry.comboMult) price *= catchEntry.comboMult;
  return Math.round(price);
}

// The combo bonus alone, for the catch card's "+$X combo" line.
export function comboBonus(catchEntry) {
  if (!catchEntry.comboMult || catchEntry.comboMult <= 1) return 0;
  const base = fishPrice({ ...catchEntry, comboMult: 1 });
  return fishPrice(catchEntry) - base;
}

export function creelValue(creel) {
  return creel.reduce((sum, c) => sum + fishPrice(c), 0);
}

export function dayGoal(day) {
  return 260 + (day - 1) * 140;
}

export function questReward(quest) {
  return 40 + quest.count * 25 + quest.rarity * 20;
}

// Weigh-In credit for a catch: combo tiers add bonus kg on top of the real
// weight, so a hot streak climbs the leaderboard faster than raw kilos do.
export function tourneyCredit(catchEntry, streak) {
  return catchEntry.weightKg * (1 + comboTier(streak) * 0.1);
}

// One-line gear summary for HUDs and test output, e.g. "Rod 2 · Lure 1".
export function gearSummary(gear) {
  return GEAR_LINES.map((line) => `${line.name} ${gear[line.id] ?? 0}`).join(' · ');
}

export function totalGearValue(gear) {
  return GEAR_LINES.reduce((sum, line) => {
    const tier = gear[line.id] ?? 0;
    return sum + line.tiers.slice(1, tier + 1).reduce((s, t) => s + t.cost, 0);
  }, 0);
}
