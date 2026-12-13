// Node tests for Tide & Timber's pure logic: RNG determinism, fish table integrity, economy
// math, quest generation, fight simulation sanity, and save/load round-trip.
// Run: node test.mjs   (prints PASS lines; exits non-zero on any failure)

import assert from "node:assert/strict";
import { createRng } from "./game/src/rng.js";
import { FISH, RARITY, rollFish, fishValue, speciesAtSpot } from "./game/src/fish-data.js";
import { SPOTS } from "./game/src/spots.js";
import { GEAR, deriveStats, nextTierCost, generateQuests, questProgress, dayGoal } from "./game/src/economy.js";
import { createState, serializeSave, applySave, recordCatch, sellCreel } from "./game/src/state.js";
import { stepFight, tryHook, beginCharge, releaseCast, HOOK_WINDOW } from "./game/src/minigame.js";

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log("PASS " + name);
}

check("rng determinism: same seed, same stream", () => {
  const a = createRng(42), b = createRng(42);
  for (let i = 0; i < 200; i++) assert.equal(a.next(), b.next());
  const c = createRng(43), d = createRng(42);
  assert.notEqual(c.next(), d.next());
});

check("rng helpers stay in range", () => {
  const rng = createRng(7);
  for (let i = 0; i < 500; i++) {
    const v = rng.int(2, 5);
    assert.ok(v >= 2 && v <= 5 && Number.isInteger(v));
    const r = rng.range(-1, 1);
    assert.ok(r >= -1 && r < 1);
    const bell = rng.bell();
    assert.ok(bell >= 0 && bell <= 1);
  }
  const pick = rng.weighted([{ item: "a", weight: 1 }, { item: "b", weight: 3 }]);
  assert.ok(pick === "a" || pick === "b");
});

check("fish table: 28 species, unique ids, sane ranges", () => {
  assert.equal(FISH.length, 28);
  const ids = new Set(FISH.map((f) => f.id));
  assert.equal(ids.size, FISH.length);
  const spotIds = new Set(SPOTS.map((s) => s.id));
  for (const f of FISH) {
    assert.ok(RARITY[f.rarity], f.id + " rarity");
    assert.ok(f.kg[0] > 0 && f.kg[1] > f.kg[0], f.id + " kg");
    assert.ok(f.cm[0] > 0 && f.cm[1] > f.cm[0], f.id + " cm");
    assert.ok(f.pricePerKg > 0 && f.fight > 0 && f.fight <= 1 && f.stamina > 0, f.id + " stats");
    assert.ok(f.depth >= 0 && f.depth <= 1, f.id + " depth");
    assert.ok(f.spots.length >= 1 && f.spots.every((s) => spotIds.has(s)), f.id + " spots");
  }
  for (const spot of SPOTS) {
    assert.ok(speciesAtSpot(spot.id).length >= 6, spot.id + " has at least 6 species");
  }
  const legendaries = FISH.filter((f) => f.rarity === "legendary");
  assert.equal(legendaries.length, 3);
});

check("rollFish: deterministic per seed, values in range", () => {
  const ctx = { spotId: "lake", phase: "dusk", raining: false, luck: 0.38, castDepth: 0.6 };
  const a = rollFish(createRng(99), ctx);
  const b = rollFish(createRng(99), ctx);
  assert.equal(a.species.id, b.species.id);
  assert.equal(a.kg, b.kg);
  assert.equal(a.shiny, b.shiny);
  const rng = createRng(1234);
  for (let i = 0; i < 300; i++) {
    const r = rollFish(rng, { spotId: "pier", phase: "dawn", raining: true, luck: 0.65, castDepth: 0.4 });
    assert.ok(r.species.spots.includes("pier"));
    assert.ok(r.kg >= r.species.kg[0] - 0.01 && r.kg <= r.species.kg[1] + 0.01);
    assert.ok(r.cm >= r.species.cm[0] - 1 && r.cm <= r.species.cm[1] + 1);
  }
});

check("economy: fishValue math incl. shiny and trophy", () => {
  // Bluegill: common (x1), $9/kg. 0.5 kg -> $5 (rounded, min $1).
  assert.equal(fishValue({ speciesId: "bluegill", kg: 0.5, cm: 20, shiny: false }), 5);
  // Shiny multiplies by 4.
  assert.equal(fishValue({ speciesId: "bluegill", kg: 0.5, cm: 20, shiny: true }), 18);
  // Trophy (top decile weight) adds 25%: golden carp 3.3kg of [0.8,3.4], $16/kg, uncommon x1.5.
  const trophy = fishValue({ speciesId: "golden-carp", kg: 3.3, cm: 60, shiny: false });
  assert.equal(trophy, Math.round(3.3 * 16 * 1.5 * 1.25));
  assert.equal(fishValue({ speciesId: "nope", kg: 1, cm: 1, shiny: false }), 0);
  assert.ok(fishValue({ speciesId: "bluegill", kg: 0.08, cm: 10, shiny: false }) >= 1);
});

check("economy: gear stats and tier costs", () => {
  const base = deriveStats({ rod: 0, line: 0, lure: 0, bait: 0, creel: 0 });
  assert.equal(base.tensionTolerance, 1.0);
  assert.equal(base.creelCapacity, 8);
  assert.equal(base.luck, 0);
  const maxed = deriveStats({ rod: 3, line: 3, lure: 3, bait: 3, creel: 3 });
  assert.equal(maxed.tensionTolerance, 1.85);
  assert.equal(maxed.lineStrength, 2.1);
  assert.equal(maxed.creelCapacity, 34);
  assert.ok(maxed.biteSpeed > base.biteSpeed);
  assert.equal(nextTierCost({ rod: 0 }, "rod"), 150);
  assert.equal(nextTierCost({ rod: 3 }, "rod"), null);
  for (const g of GEAR) {
    for (let i = 1; i < g.tiers.length; i++) assert.ok(g.tiers[i].cost > g.tiers[i - 1].cost, g.id + " costs rise");
  }
  assert.equal(dayGoal(1), 260);
  assert.equal(dayGoal(3), 540);
});

check("quests: seeded generation and progress payout", () => {
  const q1 = generateQuests(createRng(555), ["pond"]);
  const q2 = generateQuests(createRng(555), ["pond"]);
  assert.deepEqual(q1, q2);
  assert.equal(q1.length, 3);
  for (const q of q1) {
    assert.ok(q.count >= 1 && q.reward > 0);
    const sp = FISH.find((f) => f.id === q.speciesId);
    assert.ok(sp.spots.includes("pond"), "quest species reachable at unlocked spots");
  }
  const quests = [{ speciesId: "bluegill", speciesName: "Bluegill", count: 2, progress: 0, reward: 30, done: false }];
  assert.equal(questProgress(quests, { speciesId: "bluegill" }), 0);
  assert.equal(questProgress(quests, { speciesId: "bluegill" }), 30);
  assert.equal(questProgress(quests, { speciesId: "bluegill" }), 0);
  assert.ok(quests[0].done);
});

check("state: recordCatch, sellCreel, save round-trip", () => {
  const s = createState(20261213);
  recordCatch(s, { speciesId: "bluegill", kg: 0.5, cm: 20, shiny: false });
  recordCatch(s, { speciesId: "bluegill", kg: 0.55, cm: 22, shiny: true });
  assert.equal(s.creel.length, 2);
  assert.equal(s.logbook.bluegill.count, 2);
  assert.equal(s.logbook.bluegill.bestKg, 0.55);
  assert.ok(s.logbook.bluegill.shiny);
  const moneyBefore = s.money;
  const { total, count } = sellCreel(s, fishValue);
  assert.equal(count, 2);
  assert.equal(s.money, moneyBefore + total);
  assert.equal(s.creel.length, 0);
  const saved = serializeSave(s);
  const restored = createState(999);
  assert.ok(applySave(restored, JSON.parse(JSON.stringify(saved))));
  assert.equal(restored.money, s.money);
  assert.equal(restored.logbook.bluegill.count, 2);
  assert.equal(restored.lifetimeCatches, s.lifetimeCatches);
  assert.equal(applySave(restored, { v: 99 }), false);
});

check("fight sim: smart reeling lands a mid fish; red-line holding snaps", () => {
  // Smart play: reel when tension < 0.7, ease above it. Should land a bass within 60 sim-seconds.
  const s = createState(4242);
  s.screen = "play";
  s.phase = "bite";
  s.biteFlash = 0.5;
  s.hooked = { species: FISH.find((f) => f.id === "lake-bass"), kg: 1.8, cm: 46, shiny: false };
  s.bobber = { x: 700 };
  assert.equal(tryHook(s), "hooked");
  let ev = null;
  for (let t = 0; t < 7200 && !ev; t++) {
    const r = stepFight(s, 1 / 60, s.fight.tension < 0.68);
    if (r && r !== "struggle-start") ev = r;
  }
  assert.equal(ev, "landed");

  // Holding the reel forever against a marlin must snap the line.
  const s2 = createState(4242);
  s2.screen = "play";
  s2.phase = "bite";
  s2.biteFlash = 0.5;
  s2.hooked = { species: FISH.find((f) => f.id === "golden-marlin"), kg: 20, cm: 210, shiny: false };
  s2.bobber = { x: 900 };
  tryHook(s2);
  let ev2 = null;
  for (let t = 0; t < 7200 && !ev2; t++) {
    const r = stepFight(s2, 1 / 60, true);
    if (r && r !== "struggle-start") ev2 = r;
  }
  assert.equal(ev2, "snap");
});

check("cast counting and perfect-hook stun", () => {
  const s = createState(777);
  s.screen = "play";
  s.phase = "aim";
  beginCharge(s);
  s.power = 0.6;
  releaseCast(s);
  assert.equal(s.castsToday, 1);
  assert.equal(s.phase, "casting");

  // Hooking instantly (full window remaining) stuns: less stamina than a late hook.
  const mk = (flash) => {
    const st = createState(777);
    st.screen = "play";
    st.phase = "bite";
    st.biteFlash = flash;
    st.hooked = { species: FISH.find((f) => f.id === "lake-bass"), kg: 1.8, cm: 46, shiny: false };
    st.bobber = { x: 700 };
    tryHook(st);
    return st;
  };
  const perfect = mk(HOOK_WINDOW);
  const late = mk(0.05);
  assert.ok(perfect.perfectHook);
  assert.ok(!late.perfectHook);
  assert.ok(perfect.fight.maxStamina < late.fight.maxStamina);
});

console.log("ALL " + passed + " TESTS PASSED");
