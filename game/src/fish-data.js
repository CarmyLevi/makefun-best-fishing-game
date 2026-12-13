// Fish catalogue: 28 species across four spots. Each species has a rarity tier, a weight and
// length range, a base price per kilogram, how fast it bites, how hard it fights, its preferred
// depth and the time-of-day / weather multipliers that make it more likely to appear.
// Rarity tiers: common, uncommon, rare, epic, legendary. Shiny variants roll separately.

export const RARITY = {
  common:    { label: "Common",    color: "#b9c4c9", weight: 100, priceMult: 1.0 },
  uncommon:  { label: "Uncommon",  color: "#7fd08a", weight: 42,  priceMult: 1.5 },
  rare:      { label: "Rare",      color: "#5fb3e8", weight: 16,  priceMult: 2.3 },
  epic:      { label: "Epic",      color: "#c792ea", weight: 6,   priceMult: 3.4 },
  legendary: { label: "Legendary", color: "#ffd166", weight: 1.6, priceMult: 6.5 },
};

export const SHINY_CHANCE = 0.012;
export const SHINY_PRICE_MULT = 4;

// fields: id, name, spot ids, rarity, kg [min,max], cm [min,max], pricePerKg, bite (seconds scale,
// lower = faster), fight (0..1 struggle strength), stamina, depth (0 shallow .. 1 deep),
// dawn/dusk/night/rain multipliers, hue for the drawn silhouette, blurb.
export const FISH = [
  // ---- Willow Pond ----
  { id: "bluegill", name: "Bluegill", spots: ["pond"], rarity: "common", kg: [0.08, 0.6], cm: [10, 25], pricePerKg: 9, bite: 1.0, fight: 0.18, stamina: 22, depth: 0.25, dawn: 1.3, dusk: 1.2, night: 0.5, rain: 1.1, hue: 205, blurb: "A feisty little panfish that never says no to a worm." },
  { id: "pond-perch", name: "Pond Perch", spots: ["pond"], rarity: "common", kg: [0.1, 0.8], cm: [12, 30], pricePerKg: 11, bite: 1.1, fight: 0.22, stamina: 26, depth: 0.35, dawn: 1.2, dusk: 1.1, night: 0.4, rain: 1.0, hue: 95, blurb: "Striped and curious; travels in loose schools." },
  { id: "golden-carp", name: "Golden Carp", spots: ["pond"], rarity: "uncommon", kg: [0.8, 3.4], cm: [30, 62], pricePerKg: 16, bite: 1.5, fight: 0.42, stamina: 48, depth: 0.55, dawn: 1.1, dusk: 1.4, night: 0.7, rain: 1.2, hue: 42, blurb: "Slow, strong, and worth the wait by the reeds." },
  { id: "pond-catfish", name: "Pond Catfish", spots: ["pond"], rarity: "uncommon", kg: [0.6, 4.2], cm: [28, 70], pricePerKg: 14, bite: 1.7, fight: 0.5, stamina: 55, depth: 0.8, dawn: 0.8, dusk: 1.3, night: 1.9, rain: 1.3, hue: 260, blurb: "Whiskers first, questions later. Loves the dark." },
  { id: "koi", name: "Ember Koi", spots: ["pond"], rarity: "rare", kg: [0.9, 3.0], cm: [32, 58], pricePerKg: 34, bite: 2.0, fight: 0.48, stamina: 52, depth: 0.4, dawn: 1.6, dusk: 1.2, night: 0.3, rain: 0.8, hue: 18, blurb: "A living lantern. Collectors pay well for ember scales." },
  { id: "pond-pike", name: "Reed Pike", spots: ["pond"], rarity: "rare", kg: [1.2, 5.5], cm: [45, 92], pricePerKg: 26, bite: 1.4, fight: 0.68, stamina: 62, depth: 0.3, dawn: 1.4, dusk: 1.5, night: 0.6, rain: 1.0, hue: 130, blurb: "An ambush hunter hiding in the shallows." },
  { id: "moon-eel", name: "Moon Eel", spots: ["pond"], rarity: "epic", kg: [0.7, 2.8], cm: [55, 110], pricePerKg: 52, bite: 2.4, fight: 0.6, stamina: 58, depth: 0.85, dawn: 0.5, dusk: 1.2, night: 2.6, rain: 1.4, hue: 190, blurb: "Silver as moonlight; only the patient ever see one." },

  // ---- Heron River ----
  { id: "river-trout", name: "River Trout", spots: ["river"], rarity: "common", kg: [0.2, 1.4], cm: [20, 42], pricePerKg: 18, bite: 1.0, fight: 0.4, stamina: 38, depth: 0.3, dawn: 1.5, dusk: 1.3, night: 0.5, rain: 1.2, hue: 28, blurb: "Quick in the current and quicker on the hook." },
  { id: "dace", name: "Silver Dace", spots: ["river"], rarity: "common", kg: [0.05, 0.3], cm: [8, 18], pricePerKg: 8, bite: 0.8, fight: 0.12, stamina: 16, depth: 0.2, dawn: 1.2, dusk: 1.0, night: 0.3, rain: 1.0, hue: 200, blurb: "Tiny, bright, and always first to the bait." },
  { id: "grayling", name: "Grayling", spots: ["river"], rarity: "uncommon", kg: [0.3, 1.6], cm: [24, 46], pricePerKg: 24, bite: 1.2, fight: 0.45, stamina: 42, depth: 0.35, dawn: 1.3, dusk: 1.2, night: 0.4, rain: 1.1, hue: 285, blurb: "Sail-finned and elegant; the river's dancer." },
  { id: "river-salmon", name: "River Salmon", spots: ["river"], rarity: "rare", kg: [1.5, 6.5], cm: [50, 95], pricePerKg: 38, bite: 1.6, fight: 0.78, stamina: 80, depth: 0.5, dawn: 1.4, dusk: 1.4, night: 0.6, rain: 1.5, hue: 350, blurb: "Runs upstream like it owes the sea money." },
  { id: "sturgeon", name: "River Sturgeon", spots: ["river"], rarity: "epic", kg: [4, 18], cm: [80, 160], pricePerKg: 46, bite: 2.6, fight: 0.85, stamina: 110, depth: 0.9, dawn: 0.9, dusk: 1.1, night: 1.6, rain: 1.2, hue: 220, blurb: "An armoured elder from a slower age." },
  { id: "heron-king", name: "Heron King Salmon", spots: ["river"], rarity: "legendary", kg: [6, 14], cm: [85, 130], pricePerKg: 90, bite: 3.2, fight: 0.95, stamina: 135, depth: 0.55, dawn: 2.0, dusk: 1.6, night: 0.5, rain: 1.8, hue: 12, blurb: "The one the herons themselves bow to." },

  // ---- Mirror Lake ----
  { id: "lake-bass", name: "Largemouth Bass", spots: ["lake"], rarity: "common", kg: [0.4, 2.6], cm: [25, 55], pricePerKg: 20, bite: 1.1, fight: 0.55, stamina: 50, depth: 0.4, dawn: 1.4, dusk: 1.5, night: 0.6, rain: 1.1, hue: 110, blurb: "Hits like a dropped toolbox. A lake favourite." },
  { id: "crappie", name: "Black Crappie", spots: ["lake"], rarity: "common", kg: [0.15, 0.9], cm: [16, 34], pricePerKg: 13, bite: 0.9, fight: 0.25, stamina: 28, depth: 0.45, dawn: 1.1, dusk: 1.3, night: 0.9, rain: 1.0, hue: 240, blurb: "Speckled and social; where there's one, there's ten." },
  { id: "walleye", name: "Walleye", spots: ["lake"], rarity: "uncommon", kg: [0.6, 3.8], cm: [32, 68], pricePerKg: 28, bite: 1.4, fight: 0.52, stamina: 56, depth: 0.7, dawn: 1.2, dusk: 1.6, night: 1.8, rain: 1.2, hue: 70, blurb: "Glass-eyed hunter of the evening drop-offs." },
  { id: "lake-trout", name: "Lake Trout", spots: ["lake"], rarity: "rare", kg: [1.4, 7.5], cm: [48, 98], pricePerKg: 36, bite: 1.8, fight: 0.72, stamina: 84, depth: 0.85, dawn: 1.1, dusk: 1.2, night: 1.0, rain: 1.1, hue: 175, blurb: "Deep, cold, and strong enough to test any rod." },
  { id: "muskie", name: "Muskie", spots: ["lake"], rarity: "epic", kg: [3, 13], cm: [70, 130], pricePerKg: 32, bite: 2.8, fight: 0.9, stamina: 120, depth: 0.5, dawn: 1.3, dusk: 1.5, night: 0.8, rain: 1.3, hue: 150, blurb: "The fish of ten thousand casts. Today could be the day." },
  { id: "mirror-ghost", name: "Mirror Ghost Carp", spots: ["lake"], rarity: "legendary", kg: [5, 12], cm: [75, 118], pricePerKg: 85, bite: 3.4, fight: 0.88, stamina: 125, depth: 0.65, dawn: 1.8, dusk: 1.4, night: 1.2, rain: 0.9, hue: 310, blurb: "Seen in the lake's reflection before it is seen in the lake." },

  // ---- Salt Pier (coast) ----
  { id: "mackerel", name: "Mackerel", spots: ["pier"], rarity: "common", kg: [0.15, 0.7], cm: [18, 36], pricePerKg: 12, bite: 0.8, fight: 0.3, stamina: 30, depth: 0.3, dawn: 1.3, dusk: 1.2, night: 0.7, rain: 1.0, hue: 195, blurb: "A striped torpedo; the pier's bread and butter." },
  { id: "sea-bass", name: "Sea Bass", spots: ["pier"], rarity: "uncommon", kg: [0.7, 4.5], cm: [35, 75], pricePerKg: 32, bite: 1.3, fight: 0.62, stamina: 66, depth: 0.55, dawn: 1.5, dusk: 1.4, night: 1.1, rain: 1.2, hue: 210, blurb: "Silver, sleek, and prized at every dockside table." },
  { id: "flounder", name: "Flounder", spots: ["pier"], rarity: "common", kg: [0.2, 1.5], cm: [20, 45], pricePerKg: 15, bite: 1.6, fight: 0.28, stamina: 30, depth: 0.95, dawn: 0.9, dusk: 1.1, night: 1.2, rain: 1.0, hue: 35, blurb: "Flat, patient, and camouflaged on the sand." },
  { id: "snapper", name: "Red Snapper", spots: ["pier"], rarity: "rare", kg: [0.9, 5.2], cm: [38, 80], pricePerKg: 42, bite: 1.5, fight: 0.7, stamina: 76, depth: 0.7, dawn: 1.2, dusk: 1.3, night: 1.0, rain: 1.1, hue: 355, blurb: "Ruby-red and stubborn; worth every crank of the reel." },
  { id: "grouper", name: "Grouper", spots: ["pier"], rarity: "epic", kg: [3.5, 15], cm: [65, 125], pricePerKg: 50, bite: 2.5, fight: 0.92, stamina: 130, depth: 0.9, dawn: 1.0, dusk: 1.2, night: 1.4, rain: 1.1, hue: 25, blurb: "A reef boulder with fins. Hold on tight." },
  { id: "tuna", name: "Bluefin Tuna", spots: ["pier"], rarity: "epic", kg: [5, 22], cm: [90, 170], pricePerKg: 68, bite: 2.9, fight: 0.97, stamina: 150, depth: 0.45, dawn: 1.6, dusk: 1.3, night: 0.6, rain: 1.0, hue: 225, blurb: "Pure muscle and speed. The reel will sing." },
  { id: "golden-marlin", name: "Golden Marlin", spots: ["pier"], rarity: "legendary", kg: [8, 26], cm: [140, 230], pricePerKg: 110, bite: 3.6, fight: 1.0, stamina: 170, depth: 0.4, dawn: 2.2, dusk: 1.5, night: 0.4, rain: 0.8, hue: 48, blurb: "A blade of sunrise. Landing one makes the whole season." },
  // Cross-spot wanderers
  { id: "rainbow-trout", name: "Rainbow Trout", spots: ["river", "lake"], rarity: "uncommon", kg: [0.3, 2.2], cm: [24, 52], pricePerKg: 26, bite: 1.1, fight: 0.5, stamina: 46, depth: 0.4, dawn: 1.4, dusk: 1.3, night: 0.5, rain: 1.3, hue: 330, blurb: "Wears the whole sky down its side." },
  { id: "sunfish", name: "Sunfish", spots: ["pond", "lake"], rarity: "common", kg: [0.1, 0.7], cm: [12, 26], pricePerKg: 10, bite: 0.9, fight: 0.2, stamina: 24, depth: 0.3, dawn: 1.2, dusk: 1.1, night: 0.4, rain: 1.0, hue: 55, blurb: "A pocketful of sunshine with fins." },
];

export function fishById(id) { return FISH.find((f) => f.id === id) || null; }
export function speciesAtSpot(spotId) { return FISH.filter((f) => f.spots.includes(spotId)); }

// Roll one hooked fish for a spot given time-of-day phase and weather.
// ctx: { spotId, phase: 'dawn'|'day'|'dusk'|'night', raining, luck (0..1 bonus to rare weight), castDepth }
export function rollFish(rng, ctx) {
  const pool = speciesAtSpot(ctx.spotId);
  const entries = pool.map((f) => {
    let w = RARITY[f.rarity].weight;
    if (ctx.phase === "dawn") w *= f.dawn;
    else if (ctx.phase === "dusk") w *= f.dusk;
    else if (ctx.phase === "night") w *= f.night;
    if (ctx.raining) w *= f.rain;
    // Depth match: casting deep favours deep species and vice versa.
    const depthGap = Math.abs((ctx.castDepth ?? 0.5) - f.depth);
    w *= 1.25 - depthGap * 0.7;
    // Luck gear lifts rarer tiers.
    if (f.rarity === "rare") w *= 1 + (ctx.luck || 0) * 0.9;
    if (f.rarity === "epic") w *= 1 + (ctx.luck || 0) * 1.4;
    if (f.rarity === "legendary") w *= 1 + (ctx.luck || 0) * 2.2;
    return { item: f, weight: Math.max(0.05, w) };
  });
  const species = rng.weighted(entries);
  const t = rng.bell();
  const kg = species.kg[0] + (species.kg[1] - species.kg[0]) * Math.pow(t, 1.15);
  const cm = species.cm[0] + (species.cm[1] - species.cm[0]) * t;
  const shiny = rng.chance(SHINY_CHANCE + (ctx.luck || 0) * 0.006);
  return { species, kg: Math.round(kg * 100) / 100, cm: Math.round(cm), shiny };
}

export function fishValue(catchRecord) {
  const sp = fishById(catchRecord.speciesId);
  if (!sp) return 0;
  let v = catchRecord.kg * sp.pricePerKg * RARITY[sp.rarity].priceMult;
  if (catchRecord.shiny) v *= SHINY_PRICE_MULT;
  // Trophy bonus: top-decile weight for the species earns 25% more.
  const span = sp.kg[1] - sp.kg[0];
  if (span > 0 && catchRecord.kg >= sp.kg[0] + span * 0.9) v *= 1.25;
  return Math.max(1, Math.round(v));
}
