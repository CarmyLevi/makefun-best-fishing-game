// Tide & Timber main loop: wires state, minigame, input, audio and renderer.
// Screens: title, play (idle -> charging -> casting -> waiting -> bite ->
// fight -> caught), shop, logbook, help, summary, paused.

import { Rng } from './rng.js';
import { rollFish, SPECIES_BY_ID } from './fish-data.js';
import { SPOTS_BY_ID, spotDepthAt } from './spots.js';
import { gearStatsWithLure, nextTierCost, fishPrice, comboLabel, comboTier, CRAFT_BY_TIER } from './economy.js';
import {
  newGame, loadFrom, saveTo, advanceMinutes, recordCatch, claimQuest,
  sellCreel, buyGear, unlockSpot, endDay, phaseForMinute,
  bossActive, effectiveWeather, keepInAquarium, activeRush, breakStreak,
  tournamentStanding, rivalTaunt, moonForState, moonForecast,
  craftLure, equipLure, viewAlbum, drillIceHole, setIceDepth, iceMatchFor,
  frontAtSpot, frontForecast, FRONT_KINDS, weatherBiteKind,
  marketForState, sellCreelAtMarket, startAuction, pushAuction, acceptAuction,
  buyBoat, boatForState, runRegatta,
} from './state.js';
import { castArc, biteDelay, newFight, newBossFight, applyHook, stepFight, CAST_TIME_MIN, BOSS_PHASES, bossEnraged } from './minigame.js';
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
  leap: null,
  banner: null,
};

let leapTimer = 0;
let bannerTimer = 0;

function showBanner(msg, seconds = 2.4) {
  view.banner = msg;
  bannerTimer = seconds;
}

function startLeap(fish, big = false) {
  if (!view.bobber) return;
  view.leap = {
    speciesId: fish.speciesId,
    x: view.bobber.x + 30,
    y: view.bobber.y - (big ? 96 : 46),
    size: big ? 235 : 110,
    flip: true,
    shiny: fish.shiny,
  };
  leapTimer = big ? 1.3 : 0.8;
  splash(view.bobber.x + 30, view.bobber.y + 8, big ? 44 : 16, '#ffe9a8');
}

let phase = 'idle'; // idle | charging | casting | waiting | bite | fight
let phaseTimer = 0;
let wasRush = false;
let wasFrontHere = false;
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
  return gearStatsWithLure(state.gear, state.equippedLure ?? 0, state.boat ?? 0);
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
  // Ice fishing: a drilled fjord hole fishes vertically at the sonar target
  // depth instead of the cast arc's depth.
  const iceFishing = state.spotId === 'fjord' && state.ice?.drilled;
  if (iceFishing) {
    cast.depth = state.ice.targetDepth;
    cast.tx = 1092;
    cast.ty = 668;
  }
  view.bobber = { x: cast.tx, y: cast.ty };
  splash(cast.tx, cast.ty, 16);
  SFX.splash();
  const rush = activeRush(state);
  const eff = stats();
  const iceMatch = iceFishing && iceMatchFor(state, cast.depth);
  // v6: the front covering this spot right now bends the encounter table
  const frontHere = frontAtSpot(state, state.spotId);
  const ctxFish = {
    phase: phaseForMinute(state.minute),
    weather: weatherBiteKind(effectiveWeather(state)),
    castDepth: cast.depth,
    rush: !!rush,
    moon: moonForState(state),
    lureRarity: eff.lureRarity,
    lureShiny: eff.lureShiny,
    iceMatch,
    frontKind: frontHere?.kind ?? null,
  };
  pendingFish = rollFish(rng, state.spotId, ctxFish);
  const boss = bossActive(state);
  if (boss && rng.chance(0.6)) {
    const sp = SPECIES_BY_ID[boss.speciesId];
    const sizeRoll = 0.55 + rng.float() * 0.45;
    pendingFish = {
      speciesId: sp.id,
      weightKg: sp.weightKg[0] + sizeRoll * (sp.weightKg[1] - sp.weightKg[0]),
      lengthCm: sp.lengthCm[0] + sizeRoll * (sp.lengthCm[1] - sp.lengthCm[0]),
      shiny: rng.chance(0.06),
      trophy: sizeRoll > 0.92,
      boss: true,
    };
    showBanner(`👁 THE SHADOW STIRS — ${sp.name.toUpperCase()}!`);
  }
  biteAt = biteDelay(rng, SPECIES_BY_ID[pendingFish.speciesId], stats(), weatherBiteKind(effectiveWeather(state)), !!rush);
  if (iceMatch) biteAt *= 0.7; // sonar-matched ice casts bite faster
  if (frontHere && SPECIES_BY_ID[pendingFish.speciesId].wx === frontHere.kind) biteAt *= 0.75; // front-favoured hunters strike fast
  phase = 'waiting';
  phaseTimer = 0;
  say(iceMatch ? `🧊 SONAR MATCH at ${cast.depth.toFixed(1)}m — something is down there!` : frontHere ? `${FRONT_KINDS[frontHere.kind].icon} ${FRONT_KINDS[frontHere.kind].name} water · depth ${cast.depth.toFixed(1)}m` : `Cast ${Math.round(cast.depth * 7)}m · depth ${cast.depth.toFixed(1)}m`);
  if (advanceMinutes(state, CAST_TIME_MIN)) return finishDay();
}

function hookFish() {
  const reaction = phaseTimer;
  view.fight = pendingFish.boss ? newBossFight(pendingFish, stats()) : newFight(pendingFish, stats());
  const perfect = applyHook(view.fight, reaction);
  view.fight.fish.perfect = perfect;
  phase = 'fight';
  SFX.hook();
  if (view.fight.boss) {
    showBanner(`👁 BOSS FIGHT — ${view.fight.species.name.toUpperCase()} · Phase 1: Circling`);
    startLeap(pendingFish, true);
    SFX.surge();
  } else {
    say(perfect ? '✨ PERFECT HOOK! Fish stunned' : 'Hooked!');
  }
}

function finishFight() {
  const fight = view.fight;
  view.fight = null;
  view.bobber = null;
  phase = 'idle';
  view.leap = null;
  if (fight.state === 'landed') {
    if (state.creel.length >= stats().capacity) {
      say('Creel is full — sell at the shop (B)!');
      SFX.denied();
      return;
    }
    fight.fish.boss = fight.boss === true;
    const rankBefore = tournamentStanding(state).rank;
    const tierBefore = comboTier(state.streak ?? 0);
    const result = recordCatch(state, fight.fish);
    if (fight.boss) showBanner('👁 LEGENDARY SHADOW DEFEATED!');
    view.lastCatch = { fish: fight.fish, ...result };
    view.screen = 'caught';
    splash(830, 520, 22, '#ffe9a8');
    if (result.isRecord || result.isNew) SFX.record();
    else SFX.catchFish();
    if (result.hotDemand) say(`🔥 HOT DEMAND! The harbor stall pays $${result.marketPrice} for that ${SPECIES_BY_ID[fight.fish.speciesId].name}!`);
    // combo tier-up + tournament rank-up get their own fanfare
    if (comboTier(result.streak) > tierBefore) {
      say(`🔥 COMBO ${comboLabel(result.streak)}! Streak ${result.streak} — prices up!`);
      SFX.combo(comboTier(result.streak));
    }
    const rankAfter = tournamentStanding(state).rank;
    if (rankAfter < rankBefore) {
      const taunt = rivalTaunt(state);
      if (taunt) say(`🏆 Weigh-In #${rankAfter}! ${taunt.name}: ${taunt.line}`);
    }
    for (const q of state.quests) {
      const reward = claimQuest(state, q.id);
      if (reward) {
        say(`Order complete! +$${reward}`);
        SFX.quest();
      }
    }
    if (advanceMinutes(state, 6)) finishDay();
  } else if (fight.state === 'snapped') {
    const lost = breakStreak(state);
    say(lost >= 3 ? `💥 The line snapped — streak of ${lost} lost!` : '💥 The line snapped!');
    SFX.snap();
    if (advanceMinutes(state, 5)) finishDay();
  } else {
    const lost = breakStreak(state);
    say(lost >= 3 ? `The fish slipped away — streak of ${lost} lost…` : 'The fish slipped away…');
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
        const bossName = state.boss ? SPECIES_BY_ID[state.boss.speciesId].name : 'a legend';
        const fc = moonForecast(state);
        const ff = frontForecast(state);
        const hotName = SPECIES_BY_ID[marketForState(state).hotSpeciesId].name;
        say(`Day ${state.day} — ${ff.info.icon} ${ff.info.name} rolling in · 🔥 market wants ${hotName} · shadow: ${bossName}`);
        if (state.boss) showBanner(`👁 TODAY'S SHADOW: ${bossName.toUpperCase()}`);
      }
      continue;
    }
    if (view.screen === 'caught') {
      if (code === 'KeyA' && view.lastCatch) {
        if (keepInAquarium(state, view.lastCatch.fish.speciesId)) say('Kept in the Aquarium!');
        view.screen = 'aquarium';
        saveTo(storage, state);
      } else if (code === 'Enter' || code === 'Space' || code === 'pointer' || code === 'action-down') view.screen = 'play';
      continue;
    }
    if (view.screen === 'aquarium') {
      if (code === 'KeyA' || code === 'Escape') view.screen = 'play';
      continue;
    }
    if (view.screen === 'trophy') {
      if (code === 'KeyT' || code === 'Escape') view.screen = 'play';
      continue;
    }
    if (view.screen === 'album') {
      if (code === 'KeyV' || code === 'Escape') {
        viewAlbum(state); // NEW stamps clear once the album has been seen
        saveTo(storage, state);
        view.screen = 'play';
      }
      continue;
    }
    if (view.screen === 'craft') {
      if (code === 'KeyC' || code === 'Escape') view.screen = 'play';
      else if (['Digit1', 'Digit2', 'Digit3'].includes(code)) {
        const tier = Number(code.slice(-1));
        if ((state.craftedLures ?? []).includes(tier)) {
          if (equipLure(state, tier)) { say(`${CRAFT_BY_TIER[tier].name} equipped`); SFX.buy(); }
        } else if (craftLure(state, tier)) {
          say(`🔨 Crafted the ${CRAFT_BY_TIER[tier].name}!`);
          SFX.quest();
        } else {
          say('Not enough parts yet — land more fish');
          SFX.denied();
        }
      } else if (code === 'Digit0') {
        equipLure(state, 0);
        say('Crafted lure unequipped');
      }
      saveTo(storage, state);
      continue;
    }
    if (view.screen === 'market') {
      if (code === 'KeyN' || code === 'Escape') view.screen = 'play';
      else if (code === 'KeyS') {
        const total = sellCreelAtMarket(state);
        if (total > 0) {
          say(`⚖ Sold at the harbor stall for $${total}`);
          SFX.coin();
        } else SFX.denied();
      } else if (code === 'KeyA') {
        if (startAuction(state)) {
          say(`🔨 Auction open — bid $${state.auction.bid}. Push it!`);
          SFX.quest();
        } else SFX.denied();
      } else if (code === 'KeyP') {
        const r = pushAuction(state);
        if (!r) SFX.denied();
        else if (r.sold) {
          say(`🔨 SOLD to ${r.buyer} for $${r.price} (${r.premium}× stall value)!`);
          SFX.coin();
        } else {
          say(r.log);
          SFX.buy();
        }
      } else if (code === 'Enter') {
        const r = acceptAuction(state);
        if (r) {
          say(`🔨 Taken: $${r.price} from ${r.buyer}`);
          SFX.coin();
        }
      }
      saveTo(storage, state);
      continue;
    }
    if (view.screen === 'regatta') {
      if (code === 'KeyG' || code === 'Escape') view.screen = 'play';
      else if (code === 'KeyR') {
        const r = runRegatta(state);
        if (r) {
          say(r.rank === 1 ? `⛵ REGATTA CHAMPION! +$${r.prize}` : `⛵ Regatta #${r.rank} — +$${r.prize}`);
          if (r.rank === 1) SFX.quest(); else SFX.coin();
        } else SFX.denied();
      } else if (['Digit1', 'Digit2', 'Digit3'].includes(code)) {
        const target = Number(code.slice(-1));
        if (target === (state.boat ?? 0) + 1 && buyBoat(state)) {
          say(`⛵ ${boatForState(state).name} is yours!`);
          SFX.buy();
        } else SFX.denied();
      }
      saveTo(storage, state);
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
      else if (code === 'KeyF') travel('fjord');
      else if (code === 'KeyG') travel('reef');
      saveTo(storage, state);
      continue;
    }
    if (view.screen === 'logbook' || view.screen === 'help') {
      if (code === 'Escape' || code === 'KeyL' || code === 'KeyH') view.screen = 'play';
      continue;
    }
    // play screen
    if (code === 'KeyB') { view.screen = 'shop'; continue; }
    if (code === 'KeyN') { view.screen = 'market'; continue; }
    if (code === 'KeyG') { view.screen = 'regatta'; continue; }
    if (code === 'KeyL') { view.screen = 'logbook'; continue; }
    if (code === 'KeyA') { view.screen = 'aquarium'; continue; }
    if (code === 'KeyT') { view.screen = 'trophy'; continue; }
    if (code === 'KeyH') { view.screen = 'help'; continue; }
    if (code === 'KeyC') { view.screen = 'craft'; continue; }
    if (code === 'KeyV') { view.screen = 'album'; continue; }
    if (code === 'KeyI') {
      if (state.spotId !== 'fjord') say('Ice fishing needs the Aurora Fjord');
      else if (drillIceHole(state)) {
        say(`🧊 Hole drilled — ${state.ice.holeDepth.toFixed(1)}m of black water. ↑↓ sets depth`);
        SFX.splash();
        saveTo(storage, state);
      }
      continue;
    }
    if (code === 'ArrowDown' || code === 'ArrowUp') {
      const d = setIceDepth(state, (state.ice?.targetDepth ?? 2.4) + (code === 'ArrowDown' ? 0.4 : -0.4));
      say(`🎯 Sonar target depth ${d.toFixed(1)}m`);
      saveTo(storage, state);
      continue;
    }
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
      const spot = SPOTS_BY_ID[spotId];
      say((spot.requiresBoat ?? 0) > (state.boat ?? 0) ? `⛵ ${spot.name} needs a Harbor Skiff — boat yard is in [G]` : 'Not enough coins to unlock that spot');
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
  if (bannerTimer > 0) {
    bannerTimer -= dt;
    if (bannerTimer <= 0) view.banner = null;
  }
  if (leapTimer > 0) {
    leapTimer -= dt;
    if (view.leap) view.leap.y += Math.sin(view.t * 9) * 0.7;
    if (leapTimer <= 0) view.leap = null;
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

  // Feeding Rush edges: banner when the window opens, a nudge as it closes
  const rushNow = !!activeRush(state);
  if (rushNow && !wasRush) {
    showBanner('⚡ FEEDING RUSH — THE WATER IS BOILING!');
    SFX.rush();
  } else if (!rushNow && wasRush) {
    say('The rush fades… the water settles.');
  }
  wasRush = rushNow;

  // Moving front edges (v6): banner when the front rolls onto your water,
  // and a forecast nudge when it is about to land on the next spot
  const frontNow = frontAtSpot(state, state.spotId);
  if (frontNow && !wasFrontHere) {
    showBanner(`${FRONT_KINDS[frontNow.kind].icon} ${FRONT_KINDS[frontNow.kind].name.toUpperCase()} HITS ${view.spot.name.toUpperCase()}!`);
    SFX.surge();
  } else if (!frontNow && wasFrontHere) {
    const fc = frontForecast(state);
    say(fc.next ? `The front moves on — next landfall ${SPOTS_BY_ID[fc.next.spotId].name}. Chase it!` : 'The front has passed. The water settles.');
  }
  wasFrontHere = !!frontNow;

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
    if (view.fight.phaseChanged) {
      if (bossEnraged(view.fight)) {
        showBanner('🔥 ENRAGED — FINISH IT NOW!');
        SFX.enrage();
      } else showBanner(`👁 PHASE ${view.fight.phase}: ${BOSS_PHASES[view.fight.phase - 1].name.toUpperCase()}!`);
      startLeap(view.fight.fish, true);
      SFX.surge();
    } else if (view.fight.surging && !wasSurging) {
      SFX.surge();
      if (view.fight.boss) startLeap(view.fight.fish, false);
    }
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
    phase === 'idle' ? 'Hold SPACE to charge a cast · B shop · N market · G regatta · C bench · V album' :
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

void CAST_TIME_MIN;
