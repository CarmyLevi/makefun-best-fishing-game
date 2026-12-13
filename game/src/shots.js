// Deterministic screenshot scenes behind ?shot=cover|fight|catch|shop&seed=N. Each scene stages
// a rich, honest game state — real catches in the creel, a real fish on the line, real shop rows —
// so the four marketing frames show exactly what playing looks like.

import { fishById, fishValue } from "./fish-data.js";
import { recordCatch } from "./state.js";
import { WATER_Y } from "./minigame.js";
import { questProgress } from "./economy.js";

function mkCatch(speciesId, kg, cm, shiny = false) {
  return { speciesId, kg, cm, shiny };
}

function stageBase(s) {
  s.screen = "play";
  s.day = 3;
  s.clockMin = 17 * 60 + 24; // dusk bite
  s.weatherIndex = 2;        // light breeze
  s.money = 486;
  s.spotId = "lake";
  s.unlockedSpots = ["pond", "river", "lake"];
  s.owned = { rod: 1, line: 1, lure: 1, bait: 1, creel: 1 };
  s.creel = [];
  s.dayCatches = [];
  s.dayEarnings = 212;
  s.lifetimeCatches = 47;
  s.lifetimeEarnings = 1830;
  s.castsToday = 14;
  s.logbook = {};
  // A believable history so the logbook and records look lived-in.
  const history = [
    mkCatch("bluegill", 0.42, 21), mkCatch("golden-carp", 2.6, 54), mkCatch("river-trout", 1.1, 38),
    mkCatch("grayling", 1.3, 42), mkCatch("river-salmon", 4.8, 82), mkCatch("lake-bass", 2.1, 50),
    mkCatch("walleye", 2.9, 60), mkCatch("koi", 2.2, 49), mkCatch("rainbow-trout", 1.8, 47),
    mkCatch("sunfish", 0.5, 23), mkCatch("crappie", 0.7, 30), mkCatch("pond-catfish", 3.1, 63),
  ];
  for (const rec of history) {
    const e = s.logbook[rec.speciesId] || { count: 0, bestKg: 0, bestCm: 0, shiny: false };
    e.count += 2; e.bestKg = Math.max(e.bestKg, rec.kg); e.bestCm = Math.max(e.bestCm, rec.cm);
    s.logbook[rec.speciesId] = e;
  }
  // Today's creel: five fish already caught.
  const today = [
    mkCatch("lake-bass", 1.84, 47), mkCatch("crappie", 0.66, 29), mkCatch("walleye", 2.44, 56),
    mkCatch("sunfish", 0.38, 20), mkCatch("rainbow-trout", 1.52, 44),
  ];
  for (const rec of today) recordCatch(s, rec);
  // Quests with visible progress.
  s.quests = [
    { speciesId: "walleye", speciesName: "Walleye", count: 2, progress: 1, reward: 96, done: false },
    { speciesId: "lake-bass", speciesName: "Largemouth Bass", count: 3, progress: 2, reward: 88, done: false },
    { speciesId: "crappie", speciesName: "Black Crappie", count: 2, progress: 2, reward: 41, done: true },
  ];
  s.time = 12.4;
  s.message = "";
  s.messageT = 0;
  s.particles = [];
}

export function stageShot(name, s) {
  stageBase(s);
  if (name === "fight") {
    s.phase = "fight";
    const sp = fishById("lake-trout");
    s.hooked = { species: sp, kg: 5.6, cm: 88, shiny: false };
    s.fight = {
      stamina: 46, maxStamina: 92, distance: 0.52, tension: 0.64,
      slack: 0, strain: 0, struggleT: 0.6, struggling: true,
      fishX: 655, fishY: WATER_Y + 92, t: 4.2,
    };
    s.bobber = null;
    return;
  }
  if (name === "catch") {
    const rec = mkCatch("muskie", 8.4, 112, false);
    recordCatch(s, rec);
    const bonus = questProgress(s.quests, rec);
    s.lastCatch = rec;
    s.questBonusNote = bonus > 0 ? "Order complete! Bonus +" + bonus : "New logbook record — sell it at the shop (S)!";
    s.phase = "caught";
    s.hooked = null; s.fight = null; s.bobber = null;
    return;
  }
  if (name === "shop") {
    s.phase = "shop";
    s.shopSelection = 2; // highlight the rod upgrade row
    s.money = 486;
    return;
  }
  // cover: lure just splashed down, a salmon circling the bobber, dusk light on the lake.
  s.phase = "waiting";
  const sp = fishById("river-salmon");
  s.hooked = { species: sp, kg: 4.9, cm: 84, shiny: false };
  s.bobber = { x: 880, y: WATER_Y, depth: 0.6, biteAt: s.time + 3.4, nibbleAt: s.time + 1.2, nibbled: true, splashT: 1.4 };
  // Fresh splash droplets frozen mid-air for life.
  for (let i = 0; i < 14; i++) {
    s.particles.push({
      x: 880 + (i - 7) * 6, y: WATER_Y - 6 - (i % 4) * 9,
      vx: (i - 7) * 9, vy: -60, life: 0.8, t: 0.2, size: 3.4, kind: "drop",
    });
  }
  s.message = "Something big is circling the bobber...";
  s.messageT = 2.6;
}
