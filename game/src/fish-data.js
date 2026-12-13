// The 42 species of Tide & Timber. Each fish carries its own body plan (drawn
// procedurally by the renderer), its water habits (depth band, bite speed), its
// fight profile (strength, stamina) and its market value. Rarity runs 1 (common)
// to 5 (legendary); six species are legendary, and every legendary can appear
// as a multi-phase "legendary shadow" boss during its daily shadow window. The
// Aurora Fjord adds six cold-water species that feed under the northern lights.

export const RARITY_NAMES = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];

// fields: id, name, rarity, spots[], depth [min,max] metres, bite (seconds scale),
// fight (0..1 strength), stamina, weightKg [min,max], lengthCm [min,max],
// price (coins per kg), body {len, hue, belly, pattern}, tod multipliers.
export const SPECIES = [
  { id: 'minnow', name: 'Pond Minnow', rarity: 1, spots: ['pond', 'river'], depth: [0.2, 0.8], bite: 0.7, fight: 0.08, stamina: 6, weightKg: [0.02, 0.09], lengthCm: [4, 9], price: 14, body: { len: 0.5, hue: 95, belly: '#e8f3d8', pattern: 'plain' }, tod: { dawn: 1.2, day: 1, dusk: 1.1, night: 0.4, rain: 1 } },
  { id: 'perch', name: 'Copper Perch', rarity: 1, spots: ['pond', 'river', 'lake'], depth: [0.5, 1.6], bite: 1.0, fight: 0.22, stamina: 14, weightKg: [0.1, 0.7], lengthCm: [12, 28], price: 22, body: { len: 0.8, hue: 28, belly: '#f6dfc0', pattern: 'stripes' }, tod: { dawn: 1.3, day: 1, dusk: 1.2, night: 0.5, rain: 1.1 } },
  { id: 'roach', name: 'Silver Roach', rarity: 1, spots: ['pond', 'river'], depth: [0.4, 1.2], bite: 0.9, fight: 0.18, stamina: 11, weightKg: [0.08, 0.5], lengthCm: [10, 24], price: 18, body: { len: 0.75, hue: 200, belly: '#eef4f8', pattern: 'plain' }, tod: { dawn: 1.1, day: 1, dusk: 1, night: 0.6, rain: 0.9 } },
  { id: 'gudgeon', name: 'Mud Gudgeon', rarity: 1, spots: ['pond', 'river'], depth: [0.8, 2.0], bite: 1.1, fight: 0.15, stamina: 10, weightKg: [0.05, 0.3], lengthCm: [8, 18], price: 16, body: { len: 0.65, hue: 45, belly: '#e6d9b8', pattern: 'spots' }, tod: { dawn: 1, day: 0.9, dusk: 1.2, night: 0.8, rain: 1.2 } },
  { id: 'bream', name: 'Bronze Bream', rarity: 2, spots: ['pond', 'lake'], depth: [1.2, 2.8], bite: 1.4, fight: 0.3, stamina: 22, weightKg: [0.3, 1.8], lengthCm: [20, 42], price: 30, body: { len: 0.9, hue: 35, belly: '#f2e3c2', pattern: 'plain' }, tod: { dawn: 1.2, day: 1, dusk: 1.3, night: 0.7, rain: 1 } },
  { id: 'tench', name: 'Velvet Tench', rarity: 2, spots: ['pond', 'lake'], depth: [1.0, 2.4], bite: 1.6, fight: 0.34, stamina: 26, weightKg: [0.4, 2.2], lengthCm: [22, 45], price: 36, body: { len: 0.95, hue: 80, belly: '#dfe8c8', pattern: 'plain' }, tod: { dawn: 1.4, day: 0.8, dusk: 1.4, night: 0.6, rain: 1 } },
  { id: 'pikelet', name: 'Reed Pikelet', rarity: 2, spots: ['river', 'lake'], depth: [0.6, 1.8], bite: 1.2, fight: 0.45, stamina: 20, weightKg: [0.3, 1.6], lengthCm: [25, 50], price: 40, body: { len: 1.25, hue: 110, belly: '#e4eed2', pattern: 'spots' }, tod: { dawn: 1.5, day: 1, dusk: 1.4, night: 0.4, rain: 0.8 } },
  { id: 'trout', name: 'Ember Trout', rarity: 2, spots: ['river'], depth: [0.5, 1.5], bite: 1.1, fight: 0.5, stamina: 24, weightKg: [0.2, 1.4], lengthCm: [18, 40], price: 48, body: { len: 1.0, hue: 15, belly: '#f8e2cc', pattern: 'spots' }, tod: { dawn: 1.5, day: 1, dusk: 1.3, night: 0.3, rain: 1.3 } },
  { id: 'chub', name: 'Stone Chub', rarity: 2, spots: ['river'], depth: [0.7, 2.0], bite: 1.3, fight: 0.38, stamina: 25, weightKg: [0.3, 1.9], lengthCm: [20, 44], price: 34, body: { len: 0.95, hue: 210, belly: '#e8eef2', pattern: 'plain' }, tod: { dawn: 1.2, day: 1, dusk: 1.2, night: 0.5, rain: 1 } },
  { id: 'carp', name: 'Amber Carp', rarity: 3, spots: ['pond', 'lake'], depth: [1.5, 3.4], bite: 2.0, fight: 0.52, stamina: 42, weightKg: [1.0, 6.5], lengthCm: [35, 75], price: 55, body: { len: 1.1, hue: 40, belly: '#f6e7c4', pattern: 'scales' }, tod: { dawn: 1.3, day: 0.9, dusk: 1.4, night: 0.8, rain: 1.1 } },
  { id: 'catfish', name: 'Dusk Catfish', rarity: 3, spots: ['river', 'lake'], depth: [1.8, 3.8], bite: 2.2, fight: 0.6, stamina: 55, weightKg: [1.5, 9.0], lengthCm: [40, 90], price: 62, body: { len: 1.3, hue: 250, belly: '#d8d4e8', pattern: 'plain' }, tod: { dawn: 0.8, day: 0.5, dusk: 1.6, night: 1.8, rain: 1.2 } },
  { id: 'bass', name: 'Harbor Bass', rarity: 3, spots: ['lake', 'pier'], depth: [1.0, 2.6], bite: 1.5, fight: 0.58, stamina: 38, weightKg: [0.6, 3.4], lengthCm: [28, 58], price: 70, body: { len: 1.05, hue: 190, belly: '#e2f0f4', pattern: 'stripes' }, tod: { dawn: 1.4, day: 1, dusk: 1.5, night: 0.6, rain: 0.9 } },
  { id: 'grayling', name: 'Sail Grayling', rarity: 3, spots: ['river'], depth: [0.6, 1.4], bite: 1.4, fight: 0.48, stamina: 28, weightKg: [0.3, 1.5], lengthCm: [22, 42], price: 66, body: { len: 0.95, hue: 275, belly: '#ece4f6', pattern: 'stripes' }, tod: { dawn: 1.6, day: 1.1, dusk: 1.2, night: 0.3, rain: 1.2 } },
  { id: 'zander', name: 'Night Zander', rarity: 3, spots: ['lake'], depth: [1.6, 3.2], bite: 1.8, fight: 0.55, stamina: 40, weightKg: [0.8, 4.2], lengthCm: [35, 70], price: 74, body: { len: 1.2, hue: 160, belly: '#e0eee6', pattern: 'stripes' }, tod: { dawn: 1.1, day: 0.6, dusk: 1.5, night: 1.7, rain: 1 } },
  { id: 'mackerel', name: 'Swift Mackerel', rarity: 2, spots: ['pier'], depth: [0.8, 2.2], bite: 0.9, fight: 0.42, stamina: 20, weightKg: [0.2, 1.1], lengthCm: [20, 38], price: 44, body: { len: 1.0, hue: 205, belly: '#eef6fa', pattern: 'stripes' }, tod: { dawn: 1.3, day: 1.1, dusk: 1.2, night: 0.4, rain: 0.8 } },
  { id: 'flatfish', name: 'Sand Flatfish', rarity: 2, spots: ['pier'], depth: [1.5, 3.0], bite: 1.7, fight: 0.3, stamina: 24, weightKg: [0.3, 1.7], lengthCm: [18, 40], price: 46, body: { len: 0.85, hue: 30, belly: '#f4ead2', pattern: 'spots' }, tod: { dawn: 1.1, day: 1, dusk: 1.1, night: 0.9, rain: 1 } },
  { id: 'seabream', name: 'Gilt Seabream', rarity: 3, spots: ['pier'], depth: [1.2, 2.8], bite: 1.5, fight: 0.5, stamina: 34, weightKg: [0.4, 2.4], lengthCm: [22, 46], price: 82, body: { len: 0.9, hue: 48, belly: '#f8eed0', pattern: 'plain' }, tod: { dawn: 1.4, day: 1, dusk: 1.3, night: 0.5, rain: 0.9 } },
  { id: 'eel', name: 'Glass Eel', rarity: 3, spots: ['river', 'pier'], depth: [1.4, 3.0], bite: 1.9, fight: 0.44, stamina: 30, weightKg: [0.2, 1.3], lengthCm: [30, 65], price: 88, body: { len: 1.5, hue: 170, belly: '#e2f2ec', pattern: 'plain' }, tod: { dawn: 0.7, day: 0.5, dusk: 1.4, night: 1.9, rain: 1.3 } },
  { id: 'koi', name: 'Paper Koi', rarity: 4, spots: ['pond'], depth: [0.8, 1.8], bite: 2.4, fight: 0.4, stamina: 36, weightKg: [0.5, 3.0], lengthCm: [25, 55], price: 160, body: { len: 1.0, hue: 8, belly: '#fdf3e6', pattern: 'patches' }, tod: { dawn: 1.5, day: 1.2, dusk: 1.5, night: 0.4, rain: 0.7 } },
  { id: 'pike', name: 'Old Pike', rarity: 4, spots: ['lake', 'river'], depth: [1.2, 2.6], bite: 2.1, fight: 0.72, stamina: 60, weightKg: [1.8, 8.5], lengthCm: [50, 105], price: 150, body: { len: 1.4, hue: 100, belly: '#e8f0d4', pattern: 'spots' }, tod: { dawn: 1.6, day: 0.9, dusk: 1.5, night: 0.5, rain: 0.8 } },
  { id: 'salmon', name: 'River Salmon', rarity: 4, spots: ['river'], depth: [0.8, 2.0], bite: 1.9, fight: 0.78, stamina: 58, weightKg: [1.2, 7.0], lengthCm: [45, 95], price: 190, body: { len: 1.25, hue: 350, belly: '#fbe8e4', pattern: 'spots' }, tod: { dawn: 1.7, day: 1, dusk: 1.4, night: 0.3, rain: 1.4 } },
  { id: 'sturgeon', name: 'Stone Sturgeon', rarity: 4, spots: ['lake'], depth: [2.2, 4.2], bite: 2.8, fight: 0.68, stamina: 85, weightKg: [3.0, 16.0], lengthCm: [70, 150], price: 210, body: { len: 1.45, hue: 220, belly: '#e4eaf2', pattern: 'scales' }, tod: { dawn: 1.1, day: 0.7, dusk: 1.3, night: 1.2, rain: 1 } },
  { id: 'tuna', name: 'Bluefin Runner', rarity: 4, spots: ['pier'], depth: [1.6, 3.4], bite: 1.7, fight: 0.85, stamina: 72, weightKg: [2.0, 12.0], lengthCm: [55, 120], price: 240, body: { len: 1.3, hue: 215, belly: '#e6f2fa', pattern: 'plain' }, tod: { dawn: 1.5, day: 1.1, dusk: 1.3, night: 0.4, rain: 0.7 } },
  { id: 'angler', name: 'Lantern Angler', rarity: 4, spots: ['pier', 'lake'], depth: [2.4, 4.4], bite: 2.6, fight: 0.62, stamina: 66, weightKg: [1.0, 5.5], lengthCm: [30, 70], price: 260, body: { len: 0.95, hue: 265, belly: '#e6def2', pattern: 'plain' }, tod: { dawn: 0.6, day: 0.3, dusk: 1.2, night: 2.0, rain: 1 } },
  { id: 'moonfish', name: 'Moon Opah', rarity: 4, spots: ['pier'], depth: [1.8, 3.6], bite: 2.3, fight: 0.58, stamina: 52, weightKg: [1.4, 6.8], lengthCm: [40, 80], price: 280, body: { len: 0.9, hue: 320, belly: '#f6e8f2', pattern: 'spots' }, tod: { dawn: 0.9, day: 0.6, dusk: 1.4, night: 1.8, rain: 0.9 } },
  { id: 'heronking', name: 'Heron King Salmon', rarity: 5, spots: ['river'], depth: [1.0, 2.2], bite: 3.2, fight: 0.92, stamina: 95, weightKg: [4.0, 14.0], lengthCm: [70, 130], price: 520, body: { len: 1.35, hue: 340, belly: '#fdeee8', pattern: 'patches' }, tod: { dawn: 2.0, day: 0.7, dusk: 1.2, night: 0.2, rain: 1.5 } },
  { id: 'ghostcarp', name: 'Mirror Ghost Carp', rarity: 5, spots: ['pond', 'lake'], depth: [1.6, 3.2], bite: 3.4, fight: 0.8, stamina: 110, weightKg: [3.0, 12.0], lengthCm: [55, 110], price: 560, body: { len: 1.15, hue: 190, belly: '#f2f8fa', pattern: 'scales' }, tod: { dawn: 1.2, day: 0.5, dusk: 1.6, night: 1.9, rain: 1.1 } },
  { id: 'goldmarlin', name: 'Golden Marlin', rarity: 5, spots: ['pier'], depth: [1.4, 3.0], bite: 3.0, fight: 0.97, stamina: 100, weightKg: [5.0, 20.0], lengthCm: [90, 180], price: 640, body: { len: 1.6, hue: 45, belly: '#fdf6da', pattern: 'plain' }, tod: { dawn: 1.8, day: 1.2, dusk: 1.6, night: 0.3, rain: 0.6 } },
  { id: 'dace', name: 'Dusk Dace', rarity: 1, spots: ['pond', 'river'], depth: [0.3, 1.0], bite: 0.8, fight: 0.14, stamina: 9, weightKg: [0.04, 0.35], lengthCm: [7, 20], price: 17, body: { len: 0.7, hue: 25, belly: '#f8ead0', pattern: 'plain' }, tod: { dawn: 1.1, day: 0.9, dusk: 1.7, night: 0.7, rain: 1 } },
  { id: 'sunfish', name: 'Ember Sunfish', rarity: 2, spots: ['pond', 'lake'], depth: [0.5, 1.6], bite: 1.0, fight: 0.32, stamina: 18, weightKg: [0.15, 0.9], lengthCm: [12, 30], price: 52, body: { len: 0.72, hue: 18, belly: '#fde8c8', pattern: 'spots' }, tod: { dawn: 1.4, day: 1.2, dusk: 1.6, night: 0.3, rain: 0.8 } },
  { id: 'skimmer', name: 'Silver Skimmer', rarity: 2, spots: ['river', 'pier'], depth: [0.4, 1.4], bite: 0.85, fight: 0.46, stamina: 19, weightKg: [0.12, 0.8], lengthCm: [16, 36], price: 58, body: { len: 1.15, hue: 195, belly: '#f2f8fc', pattern: 'plain' }, tod: { dawn: 1.5, day: 1.1, dusk: 1.4, night: 0.4, rain: 0.9 } },
  { id: 'walleye', name: 'Lantern Walleye', rarity: 3, spots: ['lake'], depth: [1.4, 3.0], bite: 1.7, fight: 0.57, stamina: 44, weightKg: [0.7, 4.6], lengthCm: [32, 72], price: 96, body: { len: 1.18, hue: 55, belly: '#f6ecd2', pattern: 'stripes' }, tod: { dawn: 1.2, day: 0.6, dusk: 1.8, night: 1.6, rain: 1 } },
  { id: 'grouper', name: 'Reef Grouper', rarity: 3, spots: ['pier'], depth: [1.8, 3.8], bite: 2.0, fight: 0.64, stamina: 50, weightKg: [0.9, 5.2], lengthCm: [30, 68], price: 110, body: { len: 0.98, hue: 150, belly: '#e2f0e2', pattern: 'patches' }, tod: { dawn: 1.2, day: 1, dusk: 1.3, night: 0.7, rain: 0.9 } },
  { id: 'arowana', name: 'Jade Arowana', rarity: 4, spots: ['pond', 'lake'], depth: [0.7, 1.9], bite: 2.5, fight: 0.66, stamina: 48, weightKg: [0.6, 3.6], lengthCm: [35, 80], price: 310, body: { len: 1.35, hue: 140, belly: '#eaf6e2', pattern: 'scales' }, tod: { dawn: 1.5, day: 0.9, dusk: 1.6, night: 0.5, rain: 0.8 } },
  { id: 'stormking', name: 'Storm King Sturgeon', rarity: 5, spots: ['lake', 'river'], depth: [2.0, 4.4], bite: 3.5, fight: 0.95, stamina: 130, weightKg: [6.0, 24.0], lengthCm: [90, 190], price: 720, body: { len: 1.5, hue: 230, belly: '#e8eef8', pattern: 'scales' }, tod: { dawn: 1.3, day: 0.6, dusk: 1.5, night: 1.3, rain: 2.0 } },
  { id: 'leviathan', name: 'Lantern Leviathan', rarity: 5, spots: ['pier', 'lake'], depth: [2.2, 4.6], bite: 3.6, fight: 0.99, stamina: 145, weightKg: [7.0, 28.0], lengthCm: [100, 210], price: 800, body: { len: 1.55, hue: 285, belly: '#f0e6f8', pattern: 'spots' }, tod: { dawn: 0.8, day: 0.3, dusk: 1.7, night: 2.1, rain: 1.2 } },
  { id: 'smelt', name: 'Iceglass Smelt', rarity: 1, spots: ['fjord'], depth: [0.3, 1.2], bite: 0.75, fight: 0.12, stamina: 8, weightKg: [0.03, 0.22], lengthCm: [6, 16], price: 24, body: { len: 0.62, hue: 185, belly: '#eef8fc', pattern: 'plain' }, tod: { dawn: 1.1, day: 0.8, dusk: 1.3, night: 1.6, rain: 1 } },
  { id: 'char', name: 'Aurora Char', rarity: 2, spots: ['fjord', 'river'], depth: [0.6, 1.8], bite: 1.15, fight: 0.52, stamina: 26, weightKg: [0.25, 1.6], lengthCm: [20, 44], price: 68, body: { len: 1.02, hue: 160, belly: '#f6d8c8', pattern: 'spots' }, tod: { dawn: 1.3, day: 0.9, dusk: 1.4, night: 1.7, rain: 1.1 } },
  { id: 'glacierpike', name: 'Glacier Pike', rarity: 3, spots: ['fjord'], depth: [1.2, 2.8], bite: 1.9, fight: 0.7, stamina: 52, weightKg: [1.2, 6.8], lengthCm: [42, 92], price: 128, body: { len: 1.38, hue: 195, belly: '#e8f4f8', pattern: 'stripes' }, tod: { dawn: 1.2, day: 0.7, dusk: 1.5, night: 1.6, rain: 0.9 } },
  { id: 'moonlitcod', name: 'Moonlit Cod', rarity: 3, spots: ['fjord', 'pier'], depth: [1.6, 3.4], bite: 1.8, fight: 0.56, stamina: 48, weightKg: [0.9, 5.6], lengthCm: [34, 76], price: 118, body: { len: 1.08, hue: 225, belly: '#eef2f8', pattern: 'spots' }, tod: { dawn: 0.9, day: 0.6, dusk: 1.4, night: 1.9, rain: 1 } },
  { id: 'prismsalmon', name: 'Prism Salmon', rarity: 4, spots: ['fjord', 'river'], depth: [0.9, 2.2], bite: 2.2, fight: 0.82, stamina: 68, weightKg: [1.6, 8.4], lengthCm: [48, 102], price: 265, body: { len: 1.28, hue: 300, belly: '#f4e8f8', pattern: 'scales' }, tod: { dawn: 1.5, day: 0.8, dusk: 1.6, night: 1.8, rain: 1.2 } },
  { id: 'borealis', name: 'Borealis Serpent', rarity: 5, spots: ['fjord', 'lake'], depth: [2.0, 4.8], bite: 3.7, fight: 0.99, stamina: 165, weightKg: [8.0, 32.0], lengthCm: [110, 230], price: 920, body: { len: 1.62, hue: 168, belly: '#e6f8ee', pattern: 'scales' }, tod: { dawn: 0.7, day: 0.2, dusk: 1.5, night: 2.3, rain: 1 } },
];

export const SPECIES_BY_ID = Object.fromEntries(SPECIES.map((s) => [s.id, s]));

export const LEGENDARY_IDS = SPECIES.filter((s) => s.rarity === 5).map((s) => s.id);

export function rarityLabel(species) {
  return RARITY_NAMES[species.rarity - 1];
}

export function speciesAtSpot(spotId) {
  return SPECIES.filter((s) => s.spots.includes(spotId));
}

// Relative encounter weight: rarer fish are scarcer; time-of-day and weather
// bend the table; deeper casts favour deep species. During a Feeding Rush the
// big fish come up to feed: rarity 3+ weights nearly double.
export function encounterWeight(species, ctx) {
  const rarityBase = [0, 100, 55, 26, 10, 3][species.rarity];
  const tod = species.tod[ctx.phase] ?? 1;
  const rain = ctx.weather === 'rain' ? (species.tod.rain ?? 1) : 1;
  const depthMid = (species.depth[0] + species.depth[1]) / 2;
  const depthFit = Math.max(0.25, 1.35 - Math.abs(depthMid - ctx.castDepth) * 0.35);
  const rush = ctx.rush && species.rarity >= 3 ? 1.9 : 1;
  return rarityBase * tod * rain * depthFit * rush;
}

// Legendary shadow bosses: each legendary has a home spot and a signature
// shadow window flavour. The state module schedules the daily window; the
// minigame turns a hooked legendary inside its window into a 3-phase boss.
export const BOSS_LORE = {
  heronking: 'The Heron King runs the dawn current, crown flashing red.',
  ghostcarp: 'A pale mirror slides under the moonlit dock, bigger than the boat.',
  goldmarlin: 'A spear of sunset gold breaches beyond the pier lanterns.',
  stormking: 'Thunder walks the lake bottom. The Storm King is feeding.',
  leviathan: 'A lantern the size of a barrel drifts up from the black water.',
  borealis: 'The northern lights bend down to the ice — and something bends back.',
};

export function isLegendary(speciesId) {
  return LEGENDARY_IDS.includes(speciesId);
}

export function rollFish(rng, spotId, ctx) {
  const pool = speciesAtSpot(spotId);
  const species = rng.weighted(pool.map((s) => ({ value: s, weight: encounterWeight(s, ctx) })));
  const sizeRoll = Math.pow(rng.float(), 1.6); // most fish are modest, trophies are rare
  const weightKg = species.weightKg[0] + sizeRoll * (species.weightKg[1] - species.weightKg[0]);
  const lengthCm = species.lengthCm[0] + sizeRoll * (species.lengthCm[1] - species.lengthCm[0]);
  // shinies flash twice as often while the water is in a Feeding Rush
  const shiny = rng.chance(ctx.rush ? 0.024 : 0.012);
  const trophy = sizeRoll > 0.92;
  return { speciesId: species.id, weightKg, lengthCm, shiny, trophy };
}
