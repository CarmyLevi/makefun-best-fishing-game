// The cast -> wait -> hook -> fight minigame, written as small deterministic
// step functions so the Node tests can simulate whole fights without a canvas.
// The renderer only reads the fight state; input only sets `reeling`.

import { SPECIES_BY_ID } from './fish-data.js';

export const CAST_TIME_MIN = 4;
export const HOOK_WINDOW_S = 0.85;

export function castArc(power01, reach) {
  const distance = 0.25 + power01 * 0.75 * reach;
  return { distance: Math.min(1, distance), flightS: 0.55 + power01 * 0.5 };
}

export function biteDelay(rng, species, stats, weather, rush = false) {
  const base = 2.2 * species.bite;
  const weatherMul = weather === 'rain' ? 0.85 : weather === 'golden' ? 0.8 : weather === 'storm' ? 0.75 : weather === 'fog' ? 1.15 : 1;
  // Feeding Rush: the whole water is feeding, bites land in about half the time.
  const rushMul = rush ? 0.55 : 1;
  return Math.max(0.5, (base / stats.biteRate) * weatherMul * rushMul * rng.range(0.6, 1.5));
}

// Boss fights: a legendary hooked inside its shadow window fights in 3 phases.
// Phase 1 "Circling" is a normal fight. At 66% stamina it enters phase 2
// "Fury" (faster, longer surges, distance kickback). At 33% it enters phase 3
// "Last Stand" (double surges, stamina regen while you rest, tighter slack).
export const BOSS_PHASES = [
  { name: 'Circling', surgeMul: 1, kickback: 0 },
  { name: 'Fury', surgeMul: 1.35, kickback: 6 },
  { name: 'Last Stand', surgeMul: 1.7, kickback: 9 },
];

export function newBossFight(fish, stats) {
  const fight = newFight(fish, stats);
  fight.boss = true;
  fight.phase = 1;
  fight.maxPhases = 3;
  fight.phaseChanged = false;
  fight.stamina = fight.maxStamina * 1.6;
  fight.maxStamina = fight.stamina;
  fight.distance += 8;
  return fight;
}

export function bossPhaseFor(fight) {
  if (!fight.boss) return 1;
  const frac = fight.stamina / fight.maxStamina;
  if (frac <= 0.33) return 3;
  if (frac <= 0.66) return 2;
  return 1;
}

// Enrage: a boss kept in Last Stand for 40+ seconds stops holding back —
// surges hit harder and resting recovers it even faster. Finish it or lose it.
export const BOSS_ENRAGE_AFTER_S = 40;

export function bossEnraged(fight) {
  return fight.boss && fight.phase === 3 && (fight.phaseTime ?? 0) >= BOSS_ENRAGE_AFTER_S;
}

export function newFight(fish, stats) {
  const species = SPECIES_BY_ID[fish.speciesId];
  return {
    fish,
    species,
    distance: 26 + fish.weightKg * 2,
    stamina: species.stamina * (0.8 + fish.weightKg / Math.max(1, species.weightKg[1]) * 0.5),
    maxStamina: species.stamina,
    tension: 0.35,
    surgeTimer: 1.2,
    surging: false,
    slackTimer: 0,
    redTimer: 0,
    state: 'fighting',
    perfectHook: false,
    elapsed: 0,
    boss: false,
    phase: 1,
    maxPhases: 1,
    phaseChanged: false,
    phaseTime: 0,
    enrageAnnounced: false,
  };
}

export function applyHook(fight, reactionS) {
  fight.perfectHook = reactionS <= HOOK_WINDOW_S * 0.45;
  if (fight.perfectHook) {
    fight.stamina *= 0.85;
    fight.distance = Math.max(8, fight.distance - 4);
  }
  return fight.perfectHook;
}

// One simulation step. dt in seconds. Returns fight.state:
// 'fighting' | 'landed' | 'snapped' | 'escaped'.
export function stepFight(fight, dt, reeling, stats, rng) {
  if (fight.state !== 'fighting') return fight.state;
  fight.elapsed += dt;
  const strength = fight.species.fight * (0.7 + fight.fish.weightKg / Math.max(1, fight.species.weightKg[1]) * 0.6);

  fight.phaseChanged = false;
  if (fight.boss) {
    fight.phaseTime = (fight.phaseTime ?? 0) + dt;
    const nextPhase = bossPhaseFor(fight);
    if (nextPhase > fight.phase) {
      fight.phase = nextPhase;
      fight.phaseChanged = true;
      fight.phaseTime = 0;
      fight.distance += BOSS_PHASES[nextPhase - 1].kickback;
      fight.surging = true;
      fight.surgeTimer = 1.1;
    }
  }
  const enraged = bossEnraged(fight);
  if (enraged && !fight.enrageAnnounced) {
    fight.enrageAnnounced = true;
    fight.phaseChanged = true;
  }
  const surgeMul = fight.boss ? BOSS_PHASES[fight.phase - 1].surgeMul * (enraged ? 1.25 : 1) : 1;

  fight.surgeTimer -= dt;
  if (fight.surgeTimer <= 0) {
    fight.surging = !fight.surging;
    fight.surgeTimer = fight.surging ? rng.range(0.7, 1.4) * surgeMul : rng.range(1.2, 2.4) / surgeMul;
  }

  const pull = strength * (fight.surging ? 1.5 * surgeMul : 0.75);
  if (reeling) {
    fight.tension += (0.55 + pull * 0.5) * dt;
    fight.distance -= (3.2 * stats.reelSpeed - pull * 1.6) * dt;
    fight.stamina -= (2.2 + fight.tension * 3.2) * dt;
    fight.slackTimer = 0;
  } else {
    fight.tension -= 0.85 * dt;
    fight.distance += pull * 2.4 * dt;
    // Bosses recover faster in later phases: resting is never free. An
    // enraged boss recovers fastest of all — keep the pressure on.
    fight.stamina += (enraged ? 3.4 : fight.boss && fight.phase === 3 ? 2.4 : 1.1) * dt;
    const slackLimit = fight.boss && fight.phase === 3 ? 0.22 : 0.16;
    if (fight.tension < slackLimit) fight.slackTimer += dt;
    else fight.slackTimer = 0;
  }
  fight.tension = Math.max(0, Math.min(1.25, fight.tension));
  fight.stamina = Math.max(0, Math.min(fight.maxStamina * 1.2, fight.stamina));

  const cap = stats.tensionCap;
  if (fight.tension > cap) fight.redTimer += dt;
  else fight.redTimer = Math.max(0, fight.redTimer - dt * 2);

  if (fight.redTimer > 0.55) fight.state = 'snapped';
  else if (fight.slackTimer > 1.6) fight.state = 'escaped';
  else if (fight.distance <= 1.2) fight.state = 'landed';
  else if (fight.distance > 60) fight.state = 'escaped';
  else if (fight.stamina <= 0) fight.distance -= 6 * dt;

  return fight.state;
}

export function simulateFight(fish, stats, rng, policy) {
  const fight = newFight(fish, stats);
  applyHook(fight, 0.3);
  let guard = 0;
  while (fight.state === 'fighting' && guard < 60 * 120) {
    const reeling = policy(fight);
    stepFight(fight, 1 / 60, reeling, stats, rng);
    guard += 1;
  }
  return fight.state;
}

export function simulateBossFight(fish, stats, rng, policy) {
  const fight = newBossFight(fish, stats);
  applyHook(fight, 0.3);
  let guard = 0;
  let maxPhase = 1;
  let enraged = false;
  while (fight.state === 'fighting' && guard < 60 * 240) {
    stepFight(fight, 1 / 60, policy(fight), stats, rng);
    maxPhase = Math.max(maxPhase, fight.phase);
    if (bossEnraged(fight)) enraged = true;
    guard += 1;
  }
  return { state: fight.state, maxPhase, elapsed: fight.elapsed, enraged };
}

export const smartPolicy = (fight) => fight.tension < 0.72 && !fight.surging;
export const greedyPolicy = () => true;

// Tension zones shared by the fight panel and the tests: slack loses fish,
// safe reels them in, danger is where lines snap.
export function tensionZone(tension, tensionCap) {
  if (tension < 0.16) return 'slack';
  if (tension > tensionCap) return 'danger';
  if (tension > tensionCap * 0.75) return 'strained';
  return 'safe';
}
