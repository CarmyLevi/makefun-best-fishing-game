// The four fishing spots. Each spot changes the skyline, the water, the depth profile the cast
// can reach, and which species live there. Unlock costs keep the economy loop moving: the pond is
// free, the pier is the expensive endgame.

export const SPOTS = [
  {
    id: "pond", name: "Willow Pond", unlockCost: 0, key: "1",
    tagline: "Calm water, eager panfish, perfect for learning the ropes.",
    skyTop: "#7ec8e3", skyBottom: "#dff3e8", waterTop: "#3f9db8", waterDeep: "#1d5f78",
    bank: "#5d8a4a", accent: "#ffd166", depthMax: 0.7, castBonus: 0,
    scenery: "willow", biteSpeed: 1.05, bestPhase: "dawn",
    tip: "Cast short near the reeds for panfish; catfish wake at night.",
  },
  {
    id: "river", name: "Heron River", unlockCost: 120, key: "2",
    tagline: "Fast current, bright trout, and salmon on the run.",
    skyTop: "#6fb7e8", skyBottom: "#e8f6ff", waterTop: "#2f8fc4", waterDeep: "#144f73",
    bank: "#6a9a52", accent: "#ff9f6e", depthMax: 0.85, castBonus: 0.05,
    scenery: "rapids", biteSpeed: 1.0, bestPhase: "dawn",
    tip: "Trout strike at dawn; salmon run hardest in the rain.",
  },
  {
    id: "lake", name: "Mirror Lake", unlockCost: 350, key: "3",
    tagline: "Deep, still, and hiding the fish of ten thousand casts.",
    skyTop: "#5aa7dd", skyBottom: "#fdeeda", waterTop: "#2a7fa8", waterDeep: "#0f3f5c",
    bank: "#4e7d45", accent: "#c792ea", depthMax: 1.0, castBonus: 0.1,
    scenery: "mountains", biteSpeed: 0.92, bestPhase: "dusk",
    tip: "Fish the deep drop-offs at dusk for walleye and lake trout.",
  },
  {
    id: "pier", name: "Salt Pier", unlockCost: 800, key: "4",
    tagline: "Open sea, heavy reels, and a golden legend offshore.",
    skyTop: "#4f9fd8", skyBottom: "#ffe9c9", waterTop: "#1f7aa8", waterDeep: "#0a3350",
    bank: "#8a6f4d", accent: "#ff6b6b", depthMax: 1.0, castBonus: 0.15,
    scenery: "pier", biteSpeed: 0.95, bestPhase: "dawn",
    tip: "Bring your strongest line: tuna and marlin test everything.",
  },
];

export function spotById(id) { return SPOTS.find((s) => s.id === id) || SPOTS[0]; }

// Weather states cycle through the day; rain lifts bite rates for most species.
export const WEATHERS = [
  { id: "clear", label: "Clear skies", biteMult: 1.0, icon: "sun" },
  { id: "cloudy", label: "Overcast", biteMult: 1.08, icon: "cloud" },
  { id: "breeze", label: "Light breeze", biteMult: 1.12, icon: "wind" },
  { id: "rain", label: "Rain shower", biteMult: 1.3, icon: "rain" },
  { id: "golden", label: "Golden hour glow", biteMult: 1.2, icon: "sun" },
];

export function phaseForHour(hour) {
  if (hour >= 5 && hour < 8) return "dawn";
  if (hour >= 8 && hour < 17) return "day";
  if (hour >= 17 && hour < 20) return "dusk";
  return "night";
}

export function phaseLabel(phase) {
  return { dawn: "Dawn bite", day: "Midday", dusk: "Dusk bite", night: "Night fishing" }[phase] || phase;
}
