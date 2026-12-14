// Six fishing spots, each with its own scenery palette, water depth profile and
// unlock price. The renderer reads these palettes; the economy reads the prices.
// The Aurora Fjord is the night endgame: a glacier inlet under the northern
// lights. v6 adds its daylight mirror — the Sunlit Reef, a turquoise coral
// flat under a blazing sun where the harbor regatta sails and the Sunspire
// Marlin breaches. The reef is boat-gated: you need a Harbor Skiff (boat
// tier 1) before its $2000 unlock key will turn, so the boat yard matters.

export const SPOTS = [
  {
    id: 'pond',
    name: 'Willow Pond',
    unlock: 0,
    blurb: 'Still water under the willows. Gentle fish, honest prices.',
    depthRange: [0.3, 2.2],
    palette: {
      skyTop: '#7ec8e3', skyBottom: '#dff3e4', sun: '#fff3b0',
      far: '#8fbf7f', near: '#5d9c59', waterTop: '#7fd4c1', waterDeep: '#2e7d6b',
      bank: '#8a6f4d', wood: '#a67c52', accent: '#ffd166',
    },
    scenery: { trees: 5, reeds: 14, dock: false, rocks: 3, boat: false },
  },
  {
    id: 'river',
    name: 'Heron River',
    unlock: 120,
    blurb: 'A quick green current. Trout and salmon run at dawn.',
    depthRange: [0.4, 2.6],
    palette: {
      skyTop: '#6fb7de', skyBottom: '#e6f2d8', sun: '#fff3b0',
      far: '#7fae6e', near: '#4c8a4f', waterTop: '#6fc7b8', waterDeep: '#256d5e',
      bank: '#7d6244', wood: '#96684a', accent: '#ff9f68',
    },
    scenery: { trees: 7, reeds: 10, dock: false, rocks: 6, boat: false },
  },
  {
    id: 'lake',
    name: 'Mirror Lake',
    unlock: 350,
    blurb: 'Deep, dark and patient. Big carp and older things live here.',
    depthRange: [0.8, 4.4],
    palette: {
      skyTop: '#5ea8d8', skyBottom: '#d9ecf7', sun: '#fff3b0',
      far: '#6d9bb8', near: '#3f7d5c', waterTop: '#5fb8d4', waterDeep: '#1d5a78',
      bank: '#6e5a40', wood: '#8a6547', accent: '#c3a6ff',
    },
    scenery: { trees: 6, reeds: 8, dock: true, rocks: 4, boat: true },
  },
  {
    id: 'pier',
    name: 'Salt Pier',
    unlock: 800,
    blurb: 'Open sea off the timber pier. Fast fish, faster weather.',
    depthRange: [1.0, 4.6],
    palette: {
      skyTop: '#4f9fd0', skyBottom: '#e8f4e0', sun: '#fff3b0',
      far: '#5b8fb0', near: '#7a6248', waterTop: '#4fb3cf', waterDeep: '#14506e',
      bank: '#6b5138', wood: '#7c5a3c', accent: '#ffd166',
    },
    scenery: { trees: 1, reeds: 2, dock: true, rocks: 5, boat: true },
  },
  {
    id: 'fjord',
    name: 'Aurora Fjord',
    unlock: 1500,
    blurb: 'Glacier water under the northern lights. The Borealis Serpent hunts here.',
    depthRange: [1.2, 5.0],
    palette: {
      skyTop: '#0a1e3e', skyBottom: '#1d4a5e', sun: '#eaf6ff',
      far: '#9fc4d8', near: '#1c3a3a', waterTop: '#1e6a7a', waterDeep: '#081e33',
      bank: '#cfe4ee', wood: '#5e4630', accent: '#6ef2c0',
    },
    scenery: { trees: 4, reeds: 0, dock: true, rocks: 3, boat: false, aurora: true, ice: true, glacier: true },
  },
  {
    id: 'reef',
    name: 'Sunlit Reef',
    unlock: 2000,
    requiresBoat: 1,
    blurb: 'Blazing turquoise over coral. Regatta sails, Sunspire Marlin.',
    depthRange: [0.4, 6.0],
    palette: {
      skyTop: '#2fb3ec', skyBottom: '#eafbe7', sun: '#fff7ae',
      far: '#7fd8c8', near: '#2e9e7b', waterTop: '#3fe0c8', waterDeep: '#0b5e8a',
      bank: '#f2d492', wood: '#96684a', accent: '#ff7a59',
    },
    scenery: { trees: 2, reeds: 0, dock: true, rocks: 4, boat: true, reef: true, regatta: true },
  },
];

export const SPOTS_BY_ID = Object.fromEntries(SPOTS.map((s) => [s.id, s]));

export function spotDepthAt(spot, castPower01) {
  const [lo, hi] = spot.depthRange;
  return lo + (hi - lo) * Math.min(1, Math.max(0, castPower01));
}

// Spots in the order a player unlocks them; the shop lists travel keys
// Q/W/E/R/F/G. Weather fronts roll across the waters in this same order, so
// the unlock ladder doubles as the front's road map.
export function spotsByUnlockOrder() {
  return SPOTS.slice().sort((a, b) => a.unlock - b.unlock);
}

export function cheapestLockedSpot(unlockedSpots) {
  return spotsByUnlockOrder().find((s) => !unlockedSpots.includes(s.id)) ?? null;
}

// Boat gate: the Sunlit Reef needs a real boat under you. Returns the boat
// tier a spot demands (0 = walk-in water).
export function spotBoatRequirement(spotId) {
  return SPOTS_BY_ID[spotId]?.requiresBoat ?? 0;
}

export function canEnterSpot(spotId, boatTier) {
  return (boatTier ?? 0) >= spotBoatRequirement(spotId);
}
