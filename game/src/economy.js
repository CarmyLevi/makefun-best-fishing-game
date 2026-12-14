// Money, gear and tackle crafting. Five gear lines, four tiers each; every
// tier is a real, measurable improvement the minigame reads (cast reach, bite
// rate, tension tolerance, reel speed, creel capacity). v5 adds the crafting
// bench: landed fish drop parts (scales, fins, glow glands, prism shards) and
// three craftable lure tiers turn those parts into bite speed, rarity bias and
// shiny glint that stack on top of the bought gear. v6 adds the harbor
// economy: a boat ladder (skiff → regatta sloop → sun cutter) whose livewell
// grows your creel and whose hull unlocks the Sunlit Reef and the daily
// regatta, plus dynamic market pricing — every rarity tier trades at its own
// daily multiplier and one hot-demand species pays 2.4x at the harbor stall.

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

// --- Tackle crafting (v5) ---------------------------------------------------
// Fish parts: every landed fish yields parts by rarity. Commons give scales,
// mid fish fins, epics glow glands, legendaries prism shards. The bench turns
// parts into three lure tiers; each tier is a permanent craft, one equipped
// at a time, and its bonuses multiply the bought gear in gearStatsWithLure.
export const PART_TYPES = [
  { id: 'scale', name: 'Scales', icon: '🐚' },
  { id: 'fin', name: 'Fins', icon: '🪶' },
  { id: 'glow', name: 'Glow Glands', icon: '✨' },
  { id: 'prism', name: 'Prism Shards', icon: '🔷' },
];

export function partsForCatch(catchEntry) {
  const sp = SPECIES_BY_ID[catchEntry.speciesId];
  const parts = { scale: 1 + (sp.rarity >= 2 ? 1 : 0), fin: 0, glow: 0, prism: 0 };
  if (sp.rarity >= 2) parts.fin = 1;
  if (sp.rarity >= 3) parts.fin += 1;
  if (sp.rarity >= 4) parts.glow = 1;
  if (sp.rarity >= 5) parts.prism = 1;
  if (catchEntry.shiny) parts.glow += 1;
  if (catchEntry.trophy) parts.scale += 1;
  if (catchEntry.boss) parts.prism += 1;
  return parts;
}

export const CRAFT_LURES = [
  { tier: 1, id: 'featherjig', name: 'Feather Jig', icon: '🪶', cost: { scale: 6, fin: 2 }, biteRate: 1.2, rarityBias: 1.08, shinyBonus: 0, blurb: 'Hand-tied jig. Bites 20% faster.' },
  { tier: 2, id: 'glowspoon', name: 'Glow Spoon', icon: '🥄', cost: { scale: 8, fin: 6, glow: 2 }, biteRate: 1.38, rarityBias: 1.28, shinyBonus: 0.006, blurb: 'Glows at night. Rare fish rise, shinies glint.' },
  { tier: 3, id: 'auroraprism', name: 'Aurora Prism', icon: '🌌', cost: { fin: 8, glow: 5, prism: 2 }, biteRate: 1.6, rarityBias: 1.55, shinyBonus: 0.014, blurb: 'Prism-cut legend lure. The water cannot resist it.' },
];

export const CRAFT_BY_TIER = Object.fromEntries(CRAFT_LURES.map((l) => [l.tier, l]));

export function canCraft(parts, tier) {
  const lure = CRAFT_BY_TIER[tier];
  if (!lure) return false;
  return Object.entries(lure.cost).every(([id, n]) => (parts[id] ?? 0) >= n);
}

export function craftCostLabel(tier) {
  const lure = CRAFT_BY_TIER[tier];
  return Object.entries(lure.cost).map(([id, n]) => `${n} ${PART_TYPES.find((p) => p.id === id).name}`).join(' + ');
}

// Effective stats with the equipped crafted lure stacked on bought gear, and
// the boat's livewell added to creel capacity (v6).
export function gearStatsWithLure(gear, equippedTier, boatTier = 0) {
  const stats = gearStats(gear);
  const boat = BOATS[boatTier ?? 0] ?? BOATS[0];
  const withBoat = { ...stats, capacity: stats.capacity + boat.livewell, boatName: boat.name };
  const lure = equippedTier ? CRAFT_BY_TIER[equippedTier] : null;
  if (!lure) return { ...withBoat, lureRarity: 1, lureShiny: 0, lureName: 'No crafted lure' };
  return {
    ...withBoat,
    biteRate: stats.biteRate * lure.biteRate,
    rarityBias: stats.rarityBias * lure.rarityBias,
    lureRarity: lure.rarityBias,
    lureShiny: lure.shinyBonus,
    lureName: lure.name,
  };
}

// --- Boats + regatta (v6) ----------------------------------------------------
// The boat ladder: a skiff opens the Sunlit Reef, the sloop and cutter add
// livewell room and regatta speed. Regatta speed is the boat's hull speed;
// the daily race adds seeded luck on top (state.runRegatta).
export const BOATS = [
  { tier: 0, id: 'rowboat', name: 'Rowboat', icon: '🛶', cost: 0, livewell: 0, speed: 58, blurb: 'Two oars and optimism. Reef water is beyond her.' },
  { tier: 1, id: 'skiff', name: 'Harbor Skiff', icon: '⛵', cost: 450, livewell: 6, speed: 70, blurb: 'Opens the Sunlit Reef. Livewell +6.' },
  { tier: 2, id: 'sloop', name: 'Regatta Sloop', icon: '⛵', cost: 1300, livewell: 12, speed: 82, blurb: 'Built to race. Livewell +12, regatta favourite.' },
  { tier: 3, id: 'cutter', name: 'Sun Cutter', icon: '🚤', cost: 2800, livewell: 20, speed: 94, blurb: 'The harbor legend. Livewell +20, fastest hull on the water.' },
];

export function nextBoatCost(boatTier) {
  const next = BOATS[(boatTier ?? 0) + 1];
  return next ? next.cost : null;
}

export const REGATTA_PRIZES = [400, 220, 120, 60, 25];

// --- Harbor market pricing (v6) ----------------------------------------------
// A market day carries one multiplier per rarity tier plus one hot-demand
// species at 2.4x. The state module seeds the market; this prices a catch
// against it. The combo streak bonus inside fishPrice still stacks — a hot
// fish landed on a hot streak is the harbor's best payday.
export const HOT_DEMAND_MULT = 2.4;

export function marketPrice(catchEntry, market) {
  const base = fishPrice(catchEntry);
  if (!market) return base;
  const sp = SPECIES_BY_ID[catchEntry.speciesId];
  const rarityMult = market.rarityMult?.[sp.rarity - 1] ?? 1;
  const hot = market.hotSpeciesId === catchEntry.speciesId ? HOT_DEMAND_MULT : 1;
  return Math.round(base * rarityMult * hot);
}

export function marketCreelValue(creel, market) {
  return creel.reduce((sum, c) => sum + marketPrice(c, market), 0);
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
