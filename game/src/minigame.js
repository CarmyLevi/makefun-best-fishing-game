// Cast physics and the reel-in fight. Kept separate from rendering so the rules read clearly:
// charge power, arc the lure, wait for the bite, hook inside the window, then trade tension
// against the fish's stamina. Too much tension for too long snaps the line; too much slack lets
// the fish shake free.

import { clamp } from "./rng.js";
import { rollFish } from "./fish-data.js";
import { statsOf, weatherOf, phaseOf, advanceClock } from "./state.js";

export const ROD_TIP = { x: 196, y: 318 };
export const WATER_Y = 452;
export const HOOK_WINDOW = 0.85; // seconds to react to a bite

export function beginCharge(s) {
  if (s.phase !== "aim") return;
  s.charging = true;
  s.power = 0;
}

export function releaseCast(s) {
  if (!s.charging || s.phase !== "aim") return null;
  s.charging = false;
  const power = Math.max(0.12, s.power);
  const speed = 420 + power * 560;
  const angle = s.aimAngle;
  s.cast = {
    x: ROD_TIP.x, y: ROD_TIP.y,
    vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
    t: 0, power,
  };
  s.phase = "casting";
  s.power = 0;
  s.castsToday += 1;
  return s.cast;
}

export function stepCast(s, dt) {
  const c = s.cast;
  if (!c) return null;
  c.t += dt;
  c.vy += 900 * dt;
  c.x += c.vx * dt;
  c.y += c.vy * dt;
  if (c.y >= WATER_Y && c.vy > 0) {
    // Splashdown: distance sets how deep the bait fishes.
    const dist = clamp((c.x - 260) / 900, 0, 1);
    const stats = statsOf(s);
    const weather = weatherOf(s);
    const phase = phaseOf(s);
    const hooked = rollFish(s.rng, {
      spotId: s.spotId, phase, raining: weather.id === "rain",
      luck: stats.luck, castDepth: 0.15 + dist * 0.8,
    });
    const biteScale = hooked.species.bite / (stats.biteSpeed * weather.biteMult * (phase === "night" ? stats.nightBite : 1));
    const biteIn = s.rng.range(2.2, 5.5) * biteScale;
    s.hooked = hooked;
    s.bobber = {
      x: c.x, y: WATER_Y, depth: 0.15 + dist * 0.8,
      biteAt: s.time + biteIn, nibbleAt: s.time + biteIn * s.rng.range(0.4, 0.7),
      nibbled: false, splashT: 0,
    };
    s.cast = null;
    s.phase = "waiting";
    spawnSplash(s, c.x, WATER_Y, 16);
    advanceClock(s, 6);
    return "splash";
  }
  if (c.x > 1300 || c.y > 820) { s.cast = null; s.phase = "aim"; return "miss"; }
  return null;
}

export function stepWaiting(s, dt) {
  const b = s.bobber;
  if (!b) return null;
  b.splashT += dt;
  if (!b.nibbled && s.time >= b.nibbleAt) { b.nibbled = true; return "nibble"; }
  if (s.time >= b.biteAt) {
    s.phase = "bite";
    s.biteFlash = HOOK_WINDOW;
    return "bite";
  }
  return null;
}

export function tryHook(s) {
  if (s.phase === "waiting") {
    // Early yank: scares the fish away.
    s.bobber = null; s.hooked = null; s.phase = "aim";
    setMessage(s, "Too soon! The fish spooked.");
    advanceClock(s, 4);
    return "spooked";
  }
  if (s.phase !== "bite") return null;
  const sp = s.hooked.species;
  // A hook set in the first slice of the window stuns the fish: 15% less stamina to burn.
  s.perfectHook = s.biteFlash > HOOK_WINDOW * 0.65;
  const staminaScale = (0.8 + s.hooked.kg / Math.max(0.2, sp.kg[1]) * 0.5) * (s.perfectHook ? 0.85 : 1);
  s.fight = {
    stamina: sp.stamina * staminaScale,
    maxStamina: sp.stamina * staminaScale,
    distance: 1.0,          // 1 = far out, 0 = at the dock
    tension: 0.25,          // 0..1
    slack: 0,               // seconds of dangerous slack
    strain: 0,              // seconds spent in the red zone
    struggleT: s.rng.range(0.8, 1.8),
    struggling: false,
    fishX: s.bobber ? s.bobber.x : 700,
    fishY: WATER_Y + 60 + (s.hooked ? s.hooked.species.depth * 120 : 60),
    t: 0,
  };
  s.phase = "fight";
  s.bobber = null;
  return "hooked";
}

export function stepBite(s, dt) {
  s.biteFlash -= dt;
  if (s.biteFlash <= 0) {
    s.bobber = null; s.hooked = null; s.phase = "aim";
    setMessage(s, "It slipped the hook...");
    advanceClock(s, 4);
    return "escaped-bite";
  }
  return null;
}

// reeling: true while the player holds the reel input. Returns an event string or null.
export function stepFight(s, dt, reeling) {
  const f = s.fight;
  if (!f || !s.hooked) return null;
  const sp = s.hooked.species;
  const stats = statsOf(s);
  f.t += dt;

  // Struggle bursts: the fish surges, spiking tension and pulling line out.
  f.struggleT -= dt;
  if (f.struggleT <= 0) {
    f.struggling = !f.struggling;
    f.struggleT = f.struggling ? s.rng.range(0.5, 1.1) * (0.6 + sp.fight) : s.rng.range(0.7, 1.6);
    if (f.struggling) return "struggle-start";
  }
  const surge = f.struggling ? sp.fight * 0.55 : sp.fight * 0.12;

  if (reeling) {
    f.tension += (0.55 + surge) * dt / stats.tensionTolerance;
    f.distance -= 0.16 * stats.reelSpeed * dt * (f.struggling ? 0.45 : 1);
    f.stamina -= (f.tension > 0.35 && f.tension < 0.85 ? 13 : 6) * dt;
    f.slack = 0;
  } else {
    f.tension -= 0.7 * dt;
    f.distance += surge * 0.12 * dt;
    f.stamina -= 1.2 * dt;
    if (f.tension < 0.12) f.slack += dt; else f.slack = Math.max(0, f.slack - dt * 2);
  }
  f.tension = clamp(f.tension, 0, 1);
  f.distance = clamp(f.distance, 0, 1.15);

  // Red-zone strain snaps the line; stronger line buys more time.
  if (f.tension >= 0.97) f.strain += dt; else f.strain = Math.max(0, f.strain - dt * 1.5);
  if (f.strain > 0.55 * stats.lineStrength) {
    endFight(s, "snap");
    return "snap";
  }
  if (f.slack > 1.6) { endFight(s, "shakeoff"); return "shakeoff"; }
  if (f.stamina <= 0 || f.distance <= 0.02) {
    return "landed";
  }
  // Fish swims toward/away with distance.
  f.fishX = 260 + f.distance * 760;
  f.fishY = WATER_Y + 46 + sp.depth * 130 + Math.sin(f.t * 3.1) * 10;
  return null;
}

export function endFight(s, reason) {
  s.fight = null;
  s.hooked = null;
  s.bobber = null;
  s.phase = "aim";
  if (reason === "snap") { s.snapFlash = 0.8; setMessage(s, "SNAP! The line broke."); }
  if (reason === "shakeoff") setMessage(s, "It shook free in the slack.");
  advanceClock(s, 8);
}

export function setMessage(s, text) { s.message = text; s.messageT = 3.2; }

export function spawnSplash(s, x, y, n) {
  for (let i = 0; i < n; i++) {
    s.particles.push({
      x, y, vx: s.rng.range(-90, 90), vy: s.rng.range(-190, -40),
      life: s.rng.range(0.35, 0.8), t: 0, size: s.rng.range(2, 5), kind: "drop",
    });
  }
}

export function spawnSparkle(s, x, y, n, hue) {
  for (let i = 0; i < n; i++) {
    s.particles.push({
      x: x + s.rng.range(-40, 40), y: y + s.rng.range(-30, 30),
      vx: s.rng.range(-30, 30), vy: s.rng.range(-70, -15),
      life: s.rng.range(0.5, 1.1), t: 0, size: s.rng.range(2, 4.5), kind: "spark", hue,
    });
  }
}

export function stepParticles(s, dt) {
  for (let i = s.particles.length - 1; i >= 0; i--) {
    const p = s.particles[i];
    p.t += dt;
    if (p.t >= p.life) { s.particles.splice(i, 1); continue; }
    if (p.kind === "drop") p.vy += 620 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
}
