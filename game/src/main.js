// Boot + main loop for Tide & Timber. Fixed-step simulation, input routing per phase, shop and
// logbook actions, day rollover, and localStorage persistence. Screenshot mode (?shot=...) stages
// a deterministic scene instead of running the loop.

import { createState, serializeSave, applySave, recordCatch, sellCreel, startNextDay, statsOf, SAVE_KEY, DAY_END_MIN } from "./state.js";
import { createInput } from "./input.js";
import { createRenderer } from "./render.js";
import { stageShot } from "./shots.js";
import { beginCharge, releaseCast, stepCast, stepWaiting, stepBite, tryHook, stepFight, setMessage, spawnSplash, spawnSparkle, stepParticles, ROD_TIP } from "./minigame.js";
import { fishValue, fishById } from "./fish-data.js";
import { SPOTS, spotById } from "./spots.js";
import { GEAR, nextTierCost, questProgress } from "./economy.js";
import { ensureAudio, setMuted, isMuted, sfx } from "./audio.js";
import { clamp, formatMoney } from "./rng.js";

const params = new URLSearchParams(window.location.search);
const shotName = params.get("shot");
const seedParam = Number.parseInt(params.get("seed") ?? "", 10);
const seed = Number.isInteger(seedParam) ? seedParam : 20261213;

const canvas = document.getElementById("game");
const statusEl = document.getElementById("status");
const state = createState(seed);
const renderer = createRenderer(canvas);

function announce(msg) { if (statusEl) statusEl.textContent = msg; }

function loadSave() {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (raw) applySave(state, JSON.parse(raw));
  } catch { /* storage unavailable: play session-only */ }
}

function persist() {
  try { window.localStorage.setItem(SAVE_KEY, JSON.stringify(serializeSave(state))); } catch { /* ignore */ }
}

function landCatch() {
  const rec = { speciesId: state.hooked.species.id, kg: state.hooked.kg, cm: state.hooked.cm, shiny: state.hooked.shiny };
  const before = state.logbook[rec.speciesId];
  const isNew = !before;
  recordCatch(state, rec);
  const bonus = questProgress(state.quests, rec);
  if (bonus > 0) {
    state.money += bonus;
    state.dayEarnings += bonus;
    state.lifetimeEarnings += bonus;
    state.questBonusNote = "Order complete! Bonus +" + formatMoney(bonus);
    sfx.questDone();
  } else {
    state.questBonusNote = isNew ? "New species for the logbook!" : "";
  }
  state.lastCatch = rec;
  state.fight = null;
  state.hooked = null;
  state.phase = "caught";
  spawnSparkle(state, 250, 380, 22, rec.shiny ? 48 : state.lastCatch ? fishById(rec.speciesId).hue : 48);
  sfx.catchJingle(fishById(rec.speciesId).rarity);
  announce("Caught a " + fishById(rec.speciesId).name + ", " + rec.kg.toFixed(2) + " kilograms.");
  persist();
}

function endDay() {
  state.phase = "dayend";
  state.charging = false;
  state.cast = null;
  state.bobber = null;
  state.fight = null;
  state.hooked = null;
  sfx.dayEnd();
  announce("Day " + state.day + " complete.");
  persist();
}

function checkDayOver() {
  if (state.clockMin >= DAY_END_MIN && state.phase !== "dayend" && state.phase !== "fight" && state.phase !== "caught") endDay();
}

function switchSpot(id) {
  const spot = spotById(id);
  if (!state.unlockedSpots.includes(id)) {
    setMessage(state, spot.name + " is locked — unlock it in the shop (S).");
    sfx.denied();
    return;
  }
  if (state.phase === "fight" || state.phase === "casting") return;
  state.spotId = id;
  state.bobber = null;
  state.hooked = null;
  state.phase = "aim";
  setMessage(state, spot.name + " — " + spot.tip);
  sfx.ui();
  persist();
}

function shopActivate() {
  const rows = state._shopRows || [];
  const row = rows[state.shopSelection];
  if (!row) return;
  if (row.kind === "sell") {
    if (!state.creel.length) { sfx.denied(); return; }
    const { total, count } = sellCreel(state, fishValue);
    setMessage(state, "Sold " + count + " fish for " + formatMoney(total) + "!");
    sfx.coin();
    persist();
    return;
  }
  if (row.kind === "gear") {
    const cost = nextTierCost(state.owned, row.gearId);
    if (cost === null) { sfx.denied(); return; }
    if (state.money < cost) { setMessage(state, "Not enough money for that upgrade."); sfx.denied(); return; }
    state.money -= cost;
    state.owned[row.gearId] += 1;
    const g = GEAR.find((x) => x.id === row.gearId);
    setMessage(state, "Bought " + g.tiers[state.owned[row.gearId]].name + "!");
    sfx.buy();
    persist();
    return;
  }
  if (row.kind === "spot") {
    const spot = spotById(row.spotId);
    if (state.money < spot.unlockCost) { setMessage(state, "Not enough money to unlock " + spot.name + "."); sfx.denied(); return; }
    state.money -= spot.unlockCost;
    state.unlockedSpots.push(spot.id);
    state.spotId = spot.id;
    setMessage(state, spot.name + " unlocked! Good fishing.");
    sfx.buy();
    persist();
  }
}

function handlePresses(pressed, mouse) {
  const confirm = pressed.has("enter") || pressed.has(" ") || mouse.downEdge;
  if (pressed.has("m")) { setMuted(!isMuted()); setMessage(state, isMuted() ? "Sound off" : "Sound on"); }
  if (state.screen === "title") {
    if (confirm) { ensureAudio(); state.screen = "play"; state.phase = "aim"; state.chargeGate = true; sfx.ui(); announce("Day " + state.day + ". Cast away!"); }
    if (pressed.has("h")) state.screen = "help";
    return;
  }
  if (state.screen === "help") {
    if (pressed.has("escape") || pressed.has("h") || confirm) state.screen = "play";
    return;
  }
  if (pressed.has("h")) { state.screen = "help"; return; }
  if (pressed.has("p") || (pressed.has("escape") && state.phase === "aim")) {
    state.screen = state.screen === "paused" ? "play" : "paused";
    return;
  }
  if (state.screen === "paused") return;

  if (state.phase === "dayend") {
    if (pressed.has("enter") || pressed.has(" ")) { startNextDay(state); announce("Day " + state.day + " begins."); persist(); }
    return;
  }
  if (state.phase === "shop") {
    const rows = state._shopRows || [];
    const wheel = mouse.wheel || 0;
    if (pressed.has("arrowup") || pressed.has("w") || wheel < 0) state.shopSelection = Math.max(0, state.shopSelection - 1);
    if (pressed.has("arrowdown") || wheel > 0) state.shopSelection = Math.min(Math.max(0, rows.length - 1), state.shopSelection + 1);
    if (pressed.has("enter") || pressed.has(" ")) shopActivate();
    if (pressed.has("escape") || pressed.has("s")) {
      state.phase = "aim"; state.shopSelection = 0; state.chargeGate = true;
      if (pressed.has("l")) state.phase = "log"; // same-frame Escape+L still lands in the logbook
    }
    return;
  }
  if (state.phase === "log") {
    const wheel = mouse.wheel || 0;
    if (pressed.has("arrowup") || pressed.has("w") || wheel < 0) state.logScroll = Math.max(0, state.logScroll - 1);
    if (pressed.has("arrowdown") || wheel > 0) state.logScroll += 1;
    if (pressed.has("escape") || pressed.has("l")) { state.phase = "aim"; state.chargeGate = true; }
    return;
  }
  if (state.phase === "caught") {
    if (pressed.has(" ") || pressed.has("enter") || mouse.downEdge) {
      state.phase = "aim";
      state.chargeGate = true;
      const stats = statsOf(state);
      if (state.creel.length >= stats.creelCapacity) setMessage(state, "Creel full! Sell at the shop (S).");
      checkDayOver();
    }
    return;
  }
  // Fishing phases.
  for (const spot of SPOTS) if (pressed.has(spot.key)) switchSpot(spot.id);
  if (pressed.has("s") && state.phase === "aim") { state.phase = "shop"; state.shopSelection = 0; sfx.ui(); return; }
  if (pressed.has("l") && state.phase === "aim") { state.phase = "log"; sfx.ui(); return; }
  if (pressed.has("e") && state.phase === "aim") { endDay(); return; }
  if (state.phase === "waiting" || state.phase === "bite") {
    if (pressed.has(" ") || mouse.downEdge) {
      const res = tryHook(state);
      if (res === "hooked") {
        sfx.hook();
        if (state.perfectHook) setMessage(state, "PERFECT HOOK! The fish is stunned.");
        announce("Fish on!");
      }
      if (res === "spooked") sfx.escape();
      checkDayOver();
    }
  }
}

function step(dt, input, mouse) {
  state.time += dt;
  if (state.messageT > 0) state.messageT -= dt;
  if (state.snapFlash > 0) state.snapFlash -= dt;
  stepParticles(state, dt);
  if (state.screen !== "play") return;

  // Aim: mouse position sets the angle; arrow keys nudge it.
  if (state.phase === "aim") {
    const mp = input.mousePos();
    if (mp.x > ROD_TIP.x + 30) {
      const ang = Math.atan2(mp.y - ROD_TIP.y, mp.x - ROD_TIP.x);
      state.aimAngle = clamp(ang, -1.25, -0.12);
    }
    if (input.isHeld("arrowup")) state.aimAngle = clamp(state.aimAngle - dt * 0.9, -1.25, -0.12);
    if (input.isHeld("arrowdown")) state.aimAngle = clamp(state.aimAngle + dt * 0.9, -1.25, -0.12);
    const wantCharge = input.reelHeld();
    if (!wantCharge) state.chargeGate = false;
    if (wantCharge && !state.charging && !state.chargeGate) {
      const stats = statsOf(state);
      if (state.creel.length >= stats.creelCapacity) setMessage(state, "Creel full! Sell at the shop (S) first.");
      else beginCharge(state);
    }
    if (state.charging) {
      if (wantCharge) state.power = clamp(state.power + dt * 0.85, 0, 1);
      else { releaseCast(state); sfx.cast(); }
    }
  } else if (state.phase === "casting") {
    const ev = stepCast(state, dt);
    if (ev === "splash") { sfx.splash(); checkDayOver(); }
  } else if (state.phase === "waiting") {
    const ev = stepWaiting(state, dt);
    if (ev === "nibble") sfx.nibble();
    if (ev === "bite") { sfx.bite(); announce("Bite! Hook it now!"); }
  } else if (state.phase === "bite") {
    if (stepBite(state, dt) === "escaped-bite") { sfx.escape(); checkDayOver(); }
  } else if (state.phase === "fight") {
    const reeling = input.reelHeld();
    if (reeling && Math.random() < dt * 14) sfx.reelTick();
    if (state.fight && state.fight.tension > 0.83 && Math.random() < dt * 6) sfx.creak();
    const ev = stepFight(state, dt, reeling);
    if (ev === "struggle-start") sfx.struggle();
    if (ev === "snap") { sfx.snap(); checkDayOver(); }
    if (ev === "shakeoff") { sfx.escape(); checkDayOver(); }
    if (ev === "landed") landCatch();
  }
}

function runShot(name) {
  stageShot(name, state);
  let painted = 0;
  function paint() {
    renderer.draw(state);
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  loadSave();
  const input = createInput(canvas);
  let last = performance.now();
  let accumulator = 0;
  const STEP = 1 / 60;
  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, 0.25);
    last = now;
    const pressed = input.takePressed();
    const mouse = input.takeMouse();
    mouse.wheel = input.takeWheel();
    if (pressed.size || mouse.downEdge) ensureAudio();
    handlePresses(pressed, mouse);
    while (accumulator >= STEP) {
      step(STEP, input, mouse);
      accumulator -= STEP;
    }
    renderer.draw(state);
  }
  announce("Tide and Timber. Press Enter to start fishing.");
  requestAnimationFrame(frame);
}

if (shotName) runShot(shotName);
else runGame();
