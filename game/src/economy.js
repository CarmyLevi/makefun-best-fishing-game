// Shop catalogue and quest generation. Gear tiers change real numbers the minigame reads:
// rod tension tolerance, lure bite speed, bait luck, line strength, creel capacity.

export const GEAR = [
  { id: "rod", name: "Rod", icon: "rod", tiers: [
    { name: "Bamboo Rod", cost: 0, desc: "Trusty bamboo. Tension tolerance 1.0x." },
    { name: "Graphite Rod", cost: 150, desc: "Stiffer blank. Tension tolerance 1.25x, faster reel." },
    { name: "Carbon Pro Rod", cost: 450, desc: "Tournament carbon. Tolerance 1.5x, quick reel." },
    { name: "Titanium Master Rod", cost: 1200, desc: "Feather-light titanium. Tolerance 1.85x." },
  ]},
  { id: "line", name: "Line", icon: "line", tiers: [
    { name: "8 lb Mono", cost: 0, desc: "Everyday monofilament." },
    { name: "14 lb Braid", cost: 90, desc: "Braided line resists snap-outs." },
    { name: "22 lb Fluorocarbon", cost: 280, desc: "Nearly invisible, very strong." },
    { name: "32 lb Pro Braid", cost: 700, desc: "Built for marlin-class fights." },
  ]},
  { id: "lure", name: "Lure", icon: "lure", tiers: [
    { name: "Worm & Bobber", cost: 0, desc: "The classic. Bites at normal speed." },
    { name: "Spinner Lure", cost: 110, desc: "Flash draws strikes 20% faster." },
    { name: "Glow Jig", cost: 320, desc: "Glows deep; bites 40% faster, better at night." },
    { name: "Hologram Swimbait", cost: 850, desc: "Lifelike action; bites 65% faster." },
  ]},
  { id: "bait", name: "Bait & Luck", icon: "bait", tiers: [
    { name: "Garden Worms", cost: 0, desc: "Honest worms, honest fish." },
    { name: "Scented Dough", cost: 80, desc: "A whiff of luck for rarer fish." },
    { name: "Shrimp Mix", cost: 240, desc: "Rare fish notice. Luck up." },
    { name: "Golden Bait", cost: 650, desc: "Legendaries sniff the air. Max luck." },
  ]},
  { id: "creel", name: "Creel", icon: "creel", tiers: [
    { name: "Wicker Creel", cost: 0, desc: "Holds 8 fish before you must sell." },
    { name: "Insulated Box", cost: 100, desc: "Holds 14 fish." },
    { name: "Pro Livewell", cost: 300, desc: "Holds 22 fish, keeps them fresh." },
    { name: "Tournament Livewell", cost: 750, desc: "Holds 34 fish." },
  ]},
];

export function gearById(id) { return GEAR.find((g) => g.id === id); }

// Derived stats from owned tiers. Pure function so tests can pin the math.
export function deriveStats(owned) {
  const rod = owned.rod || 0, line = owned.line || 0, lure = owned.lure || 0, bait = owned.bait || 0, creel = owned.creel || 0;
  return {
    tensionTolerance: [1.0, 1.25, 1.5, 1.85][rod],
    reelSpeed: [1.0, 1.15, 1.3, 1.5][rod],
    lineStrength: [1.0, 1.3, 1.65, 2.1][line],
    biteSpeed: [1.0, 1.2, 1.4, 1.65][lure],
    nightBite: [1.0, 1.05, 1.3, 1.45][lure],
    luck: [0, 0.18, 0.38, 0.65][bait],
    creelCapacity: [8, 14, 22, 34][creel],
  };
}

export function nextTierCost(owned, gearId) {
  const g = gearById(gearId);
  const tier = owned[gearId] || 0;
  if (!g || tier >= g.tiers.length - 1) return null;
  return g.tiers[tier + 1].cost;
}

// Daily quests: three orders generated from the day seed. Each wants N fish of a species (or any
// fish of a rarity) and pays a bonus on completion. Pure + seeded so tests can verify them.
import { FISH } from "./fish-data.js";

export function generateQuests(rng, unlockedSpotIds) {
  const pool = FISH.filter((f) => f.spots.some((s) => unlockedSpotIds.includes(s)) && f.rarity !== "legendary");
  const quests = [];
  const used = new Set();
  for (let i = 0; i < 3; i++) {
    let sp = rng.pick(pool);
    let guard = 0;
    while (used.has(sp.id) && guard++ < 20) sp = rng.pick(pool);
    used.add(sp.id);
    const count = sp.rarity === "common" ? rng.int(2, 4) : sp.rarity === "uncommon" ? rng.int(1, 3) : rng.int(1, 2);
    const base = sp.pricePerKg * ((sp.kg[0] + sp.kg[1]) / 2);
    const reward = Math.round(base * count * 1.6) + 15;
    quests.push({ speciesId: sp.id, speciesName: sp.name, count, progress: 0, reward, done: false });
  }
  return quests;
}

export function questProgress(quests, catchRecord) {
  let completedReward = 0;
  for (const q of quests) {
    if (q.done) continue;
    if (q.speciesId === catchRecord.speciesId) {
      q.progress += 1;
      if (q.progress >= q.count) { q.done = true; completedReward += q.reward; }
    }
  }
  return completedReward;
}

export const DAY_GOAL_BASE = 260;
export function dayGoal(day) { return DAY_GOAL_BASE + (day - 1) * 140; }
