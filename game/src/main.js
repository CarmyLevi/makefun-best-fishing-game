// Tide & Timber main loop: wires state, minigame, input, audio and renderer.
// Screens: title, play (idle -> charging -> casting -> waiting -> bite ->
// fight -> caught), shop, logbook, help, summary, paused.

import { Rng } from './rng.js';
import { rollFish, SPECIES_BY_ID } from './fish-data.js';
import { SPOTS_BY_ID, spotDepthAt } from './spots.js';
import { gearStats, nextTierCost, fishPrice } from './economy.js';
import {
  newGame, loadFrom, saveTo, advanceMinutes, recordCatch, claimQuest,
  sellCreel, buyGear, unlockSpot, endDay, phaseForMinute,
} from './state.js';
import { castArc, biteDelay, newFight, applyHook, stepFight, CAST_TIME_MIN } from './minigame.js';
import { createInput } from './input.js';
import { draw, W, H } from './render.js';
import { SFX, setMuted, isMuted, startAmbience } from './audio.js';
import { shotFromUrl, applyShot } from './shots.js';

const canvas = document.querySelector('canvas');
canvas.width = W;
canvas.height = H;
const ctx = canvas.getContext('2d');
const input = createInput(window);

const shot = shotFromUrl(window.location.search);
const storage = window.localStorage;
const state = loadFrom(storage) ?? newGame();
let rng = new Rng(`${state.seed}:day${state.day}:cast${state.casts}`);

const view = {
  state,
  spot: SPOTS_BY_ID[state.spotId],
  screen: 'title',
  t: 0,
  particles: [],
  ambientFish: [],
  bobber: null,
  cast: null,
  fight: null,
  lastCatch: null,
  summary: null,
  message: null,
  hint: 'Hold SPACE to charge a cast',
  charging: false,
  power01: 0,
};

let phase = 'idle'; // idle | charging | casting | waiting | bite | fight
let phaseTimer = 0;
let pendingFish = null;
let biteAt = 0;
let messageTimer = 0;
let paused = false;
let reelTickTimer = 0;

function refreshAmbient() {
  const ids = ['perch', 'carp', 'bass'];
  view.ambientFish = ids.map((id, i) => ({
    species: SPECIES_BY_ID[id],
    x: 500 + i * 220,
    y: 500 + i * 55,
    size: 44 + i * 10,
    flip: i % 2 === 1,
  }));
}
refreshAmbient();

function say(msg, seconds = 2.6) {
  view.message = msg;
  messageTimer = seconds;
}

function splash(x, y, n = 14, color = '#dff6ff') {
  for (let i = 0; i < n; i++) {
    view.particles.push({
      x, y,
      vx: (Math.random() - 0.5) * 90,
      vy: -Math.random() * 90 - 20,
      r: 2 + Math.random() * 2.5,
      age: 0, life: 0.55 + Math.random() * 0.3, color,
    });
  }
}

function stats() {
  return gearStats(state.gear);
}

function startCharge() {
  phase = 'charging';
  view.charging = true;
  view.power01 = 0;
}

function releaseCast() {
  view.charging = false;
  const arc = castArc(view.power01, stats().castReach);
  const tx = 430 + arc.distance * 680;
  const ty = 470 + arc.distance * 130;
  view.cast = { flying: true, x: 333, y: 462, tx, ty, t: 0, dur: arc.flightS, depth: spotDepthAt(view.spot, arc.distance) };
  phase = 'casting';
  state.casts += 1;
  rng = new Rng(`${state.seed}:day${state.day}:cast${state.casts}`);
  SFX.cast();
}

function landCast() {
  const cast = view.cast;
  view.cast = null;
  view.bobber = { x: cast.tx, y: cast.ty };
  splash(cast.tx, cast.ty, 16);
  SFX.splash();
  const ctxFish = {
    phase: phaseForMinute(state.minute),
    weather: state.weather,
    castDepth: cast.depth,
  };
  pendingFish = rollFish(rng, state.spotId, ctxFish);
  biteAt = biteDelay(rng, SPECIES_BY_ID[pendingFish.speciesId], stats(), state.weather);
  phase = 'waiting';
  phaseTimer = 0;
  say(`Cast ${Math.round(cast.depth * 7)}m · depth ${cast.depth.toFixed(1)}m`);
  if (advanceMinutes(state, CAST_TIME_MIN)) return finishDay();
}

function hookFish() {
  const reaction = phaseTimer;
  view.fight = newFight(pendingFish, stats());
  const perfect = applyHook(view.fight, reaction);
  phase = 'fight';
  SFX.hook();
  say(perfect ? '✨ PERFECT HOOK! Fish stunned' : 'Hooked!');
}

function finishFight() {
  const fight = view.fight;
  view.fight = null;
  view.bobber = null;
  phase = 'idle';
  if (fight.state === 'landed') {
    if (state.creel.length >= stats().capacity) {
      say('Creel is full — sell at the shop (B)!');
      SFX.denied();
      return;
    }
    const result = recordCatch(state, fight.fish);
    view.lastCatch = { fish: fight.fish, ...result };
    view.screen = 'caught';
    splash(830, 520, 22, '#ffe9a8');
    if (result.isRecord || result.isNew) SFX.record();
    else SFX.catchFish();
    for (const q of state.quests) {
      const reward = claimQuest(state, q.id);
      if (reward) {
        say(`Order complete! +$${reward}`);
        SFX.quest();
      }
    }
    if (advanceMinutes(state, 6)) finishDay();
  } else if (fight.state === 'snapped') {
    say('💥 The line snapped!');
    SFX.snap();
    if (advanceMinutes(state, 5)) finishDay();
  } else {
    say('The fish slipped away…');
    SFX.escape();
    if (advanceMinutes(state, 5)) finishDay();
  }
  saveTo(storage, state);
}

function finishDay() {
  view.summary = endDay(state);
  view.screen = 'summary';
  view.fight = null;
  view.bobber = null;
  phase = 'idle';
  SFX.dayEnd();
  saveTo(storage, state);
}

function handlePresses() {
  for (const code of input.drainPresses()) {
    if (code === 'action-down' || code === 'pointer') startAmbience();
    if (view.screen === 'title') {
      if (code === 'Enter' || code === 'pointer' || code === 'action-down') view.screen = 'play';
      continue;
    }
    if (code === 'KeyM') {
      setMuted(!isMuted());
      say(isMuted() ? 'Sound off' : 'Sound on');
      continue;
    }
    if (code === 'KeyP' && view.screen === 'play') {
      paused = !paused;
      say(paused ? 'Paused' : 'Resumed');
      continue;
    }
    if (view.screen === 'summary') {
      if (code === 'Enter' || code === 'pointer') {
        view.screen = 'play';
        view.summary = null;
        say(`Day ${state.day} — ${state.weather} skies`);
      }
      continue;
    }
    if (view.screen === 'caught') {
      if (code === 'Enter' || code === 'Space' || code === 'pointer' || code === 'action-down') view.screen = 'play';
      continue;
    }
    if (view.screen === 'shop') {
      if (code === 'KeyB' || code === 'Escape') view.screen = 'play';
      else if (code === 'KeyS') {
        const total = sellCreel(state, fishPrice);
        if (total > 0) {
          say(`Sold the creel for $${total}`);
          SFX.coin();
        }
      } else if (['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].includes(code)) {
        const lineId = ['rod', 'lure', 'bait', 'line', 'creel'][Number(code.slice(-1)) - 1];
        if (buyGear(state, lineId, nextTierCost(state.gear, lineId))) SFX.buy();
        else SFX.denied();
      } else if (code === 'KeyQ') travel('pond');
      else if (code === 'KeyW') travel('river');
      else if (code === 'KeyE') travel('lake');
      else if (code === 'KeyR') travel('pier');
      saveTo(storage, state);
      continue;
    }
    if (view.screen === 'logbook' || view.screen === 'help') {
      if (code === 'Escape' || code === 'KeyL' || code === 'KeyH') view.screen = 'play';
      continue;
    }
    // play screen
    if (code === 'KeyB') { view.screen = 'shop'; continue; }
    if (code === 'KeyL') { view.screen = 'logbook'; continue; }
    if (code === 'KeyH') { view.screen = 'help'; continue; }
    if (code === 'action-down') {
      if (phase === 'idle') startCharge();
      else if (phase === 'bite') hookFish();
    }
    if (code === 'action-up' && phase === 'charging') releaseCast();
  }
}

function travel(spotId) {
  if (!state.unlockedSpots.includes(spotId)) {
    if (!unlockSpot(state, spotId)) {
      say('Not enough coins to unlock that spot');
      SFX.denied();
      return;
    }
    say(`Unlocked ${SPOTS_BY_ID[spotId].name}!`);
    SFX.buy();
  }
  state.spotId = spotId;
  view.spot = SPOTS_BY_ID[spotId];
  view.screen = 'play';
  refreshAmbient();
  saveTo(storage, state);
}

function update(dt) {
  view.t += dt;
  if (messageTimer > 0) {
    messageTimer -= dt;
    if (messageTimer <= 0) view.message = null;
  }
  for (const p of view.particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 260 * dt;
  }
  view.particles = view.particles.filter((p) => p.age < p.life);
  for (const f of view.ambientFish) {
    f.x += (f.flip ? -14 : 14) * dt;
    if (f.x > 1240) f.flip = true;
    if (f.x < 420) f.flip = false;
  }
  if (paused || view.screen !== 'play') return;

  if (phase === 'charging') {
    view.power01 = Math.min(1, view.power01 + dt * 0.85);
  } else if (phase === 'casting' && view.cast) {
    const c = view.cast;
    c.t += dt / c.dur;
    const k = Math.min(1, c.t);
    c.x = 333 + (c.tx - 333) * k;
    c.y = 462 + (c.ty - 462) * k - Math.sin(k * Math.PI) * 90;
    if (k >= 1) landCast();
  } else if (phase === 'waiting') {
    phaseTimer += dt;
    if (phaseTimer > biteAt * 0.55 && phaseTimer < biteAt * 0.55 + dt) SFX.nibble();
    if (phaseTimer >= biteAt) {
      phase = 'bite';
      phaseTimer = 0;
      SFX.bite();
      splash(view.bobber.x, view.bobber.y, 8);
    }
  } else if (phase === 'bite') {
    phaseTimer += dt;
    if (view.bobber) view.bobber.y += Math.sin(view.t * 30) * 0.6;
    if (phaseTimer > 0.85) {
      phase = 'idle';
      view.bobber = null;
      say('Too slow — it stole the bait!');
      SFX.escape();
      if (advanceMinutes(state, 3)) finishDay();
    }
  } else if (phase === 'fight' && view.fight) {
    const wasSurging = view.fight.surging;
    stepFight(view.fight, dt, input.actionHeld, stats(), rng);
    if (view.fight.surging && !wasSurging) SFX.surge();
    if (input.actionHeld) {
      reelTickTimer -= dt;
      if (reelTickTimer <= 0) {
        SFX.reelTick();
        reelTickTimer = 0.12;
      }
    }
    if (view.fight.state !== 'fighting') finishFight();
  }

  view.hint =
    phase === 'idle' ? 'Hold SPACE to charge a cast · B shop · L logbook' :
    phase === 'charging' ? 'Release to cast!' :
    phase === 'waiting' ? 'Wait for the bite…' :
    phase === 'bite' ? 'NOW! Tap SPACE!' :
    phase === 'fight' ? '' : '';
}

if (shot) {
  applyShot(view, shot);
  draw(ctx, view);
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    handlePresses();
    update(dt);
    draw(ctx, view);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

void CAST_MINUTES_PER_CAST;
