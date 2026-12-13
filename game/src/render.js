// Canvas 2D renderer. One 1280x800 stage: sky, scenery per spot, animated water, the angler on
// the dock, line + bobber + fish, HUD, and the shop / logbook / catch / day-end panels. Text is
// deliberately large and high-contrast so the game reads well at any size.

import { clamp, formatMoney, formatClock } from "./rng.js";
import { RARITY, FISH, fishById, fishValue } from "./fish-data.js";
import { SPOTS, spotById, phaseLabel } from "./spots.js";
import { GEAR, deriveStats } from "./economy.js";
import { statsOf, weatherOf, phaseOf, goalOf } from "./state.js";
import { ROD_TIP, WATER_Y, HOOK_WINDOW } from "./minigame.js";

export const VIEW = { w: 1280, h: 800 };

const FONT = "'Trebuchet MS', 'Segoe UI', Verdana, sans-serif";

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = "left", weight = "bold") {
  ctx.font = weight + " " + size + "px " + FONT;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function skyColors(s) {
  const phase = phaseOf(s);
  const spot = spotById(s.spotId);
  if (phase === "dawn") return { top: "#5b7fb8", mid: "#e8a06a", bot: "#ffe3b3", sun: "#ffb35c", sunY: 300 };
  if (phase === "dusk") return { top: "#4a5a9e", mid: "#d97b6c", bot: "#ffd9a0", sun: "#ff8c5a", sunY: 330 };
  if (phase === "night") return { top: "#101c38", mid: "#1d2f52", bot: "#2c4470", sun: "#e8eef7", sunY: 120 };
  return { top: spot.skyTop, mid: spot.skyBottom, bot: "#ffffff", sun: "#ffe27a", sunY: 110 };
}

function drawSky(ctx, s) {
  const c = skyColors(s);
  const g = ctx.createLinearGradient(0, 0, 0, WATER_Y);
  g.addColorStop(0, c.top); g.addColorStop(0.65, c.mid); g.addColorStop(1, c.bot);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.w, WATER_Y);
  const phase = phaseOf(s);
  // Sun or moon.
  const sunX = 1020;
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = c.sun;
  ctx.beginPath(); ctx.arc(sunX, c.sunY, 58, 0, 6.29); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.beginPath(); ctx.arc(sunX, c.sunY, 34, 0, 6.29); ctx.fill();
  if (phase === "night") {
    ctx.fillStyle = c.top;
    ctx.beginPath(); ctx.arc(sunX + 14, c.sunY - 8, 28, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#ffffff";
    for (let i = 0; i < 40; i++) {
      const sx = (i * 173) % 1280, sy = (i * 97) % 300;
      ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(s.time * 0.7 + i));
      ctx.fillRect(sx, sy, 2.4, 2.4);
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  // Clouds drift slowly.
  ctx.fillStyle = phase === "night" ? "rgba(255,255,255,0.10)" : "rgba(255,255,255,0.85)";
  for (let i = 0; i < 5; i++) {
    const cx = ((i * 330 + s.time * (6 + i * 2)) % 1450) - 90;
    const cy = 56 + i * 34;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 66, 18, 0, 0, 6.29);
    ctx.ellipse(cx + 44, cy + 5, 46, 14, 0, 0, 6.29);
    ctx.ellipse(cx - 46, cy + 6, 40, 12, 0, 0, 6.29);
    ctx.fill();
  }
  // Birds.
  ctx.strokeStyle = phase === "night" ? "rgba(255,255,255,0.25)" : "rgba(30,50,70,0.55)";
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 3; i++) {
    const bx = ((i * 420 + s.time * 22) % 1400) - 60;
    const by = 90 + i * 26 + Math.sin(s.time * 2 + i) * 5;
    const flap = Math.sin(s.time * 7 + i * 2) * 5;
    ctx.beginPath();
    ctx.moveTo(bx - 13, by + flap); ctx.quadraticCurveTo(bx - 4, by - 5, bx, by);
    ctx.quadraticCurveTo(bx + 4, by - 5, bx + 13, by + flap);
    ctx.stroke();
  }
}

function drawScenery(ctx, s) {
  const spot = spotById(s.spotId);
  const phase = phaseOf(s);
  const dark = phase === "night" ? 0.55 : 1;
  ctx.save();
  ctx.globalAlpha = dark;
  if (spot.scenery === "mountains") {
    ctx.fillStyle = "#6d8cae";
    ctx.beginPath();
    ctx.moveTo(0, WATER_Y); ctx.lineTo(240, 210); ctx.lineTo(430, WATER_Y);
    ctx.lineTo(640, 160); ctx.lineTo(880, WATER_Y); ctx.lineTo(1080, 240); ctx.lineTo(1280, WATER_Y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.moveTo(600, 205); ctx.lineTo(640, 160); ctx.lineTo(684, 205); ctx.lineTo(660, 192); ctx.lineTo(640, 206); ctx.lineTo(620, 192); ctx.closePath(); ctx.fill();
    // Shaded eastern slopes + a pine tree line along the shore.
    ctx.fillStyle = "rgba(40,70,105,0.35)";
    ctx.beginPath(); ctx.moveTo(640, 160); ctx.lineTo(880, WATER_Y); ctx.lineTo(700, WATER_Y); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(240, 210); ctx.lineTo(430, WATER_Y); ctx.lineTo(310, WATER_Y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#3c6444";
    for (let i = 0; i < 16; i++) {
      const tx = 300 + i * 60, th = 26 + (i % 4) * 7;
      ctx.beginPath(); ctx.moveTo(tx, WATER_Y - th); ctx.lineTo(tx - 11, WATER_Y); ctx.lineTo(tx + 11, WATER_Y); ctx.closePath(); ctx.fill();
    }
  } else if (spot.scenery === "pier") {
    ctx.fillStyle = "#7fa8c9";
    ctx.fillRect(0, WATER_Y - 46, VIEW.w, 46);
    ctx.fillStyle = "#5d84a8";
    for (let i = 0; i < 8; i++) ctx.fillRect(80 + i * 160, WATER_Y - 46, 10, 46);
    // Lighthouse.
    ctx.fillStyle = "#f4f1e8"; ctx.fillRect(1150, 250, 34, 160);
    ctx.fillStyle = "#d9534f"; ctx.fillRect(1150, 285, 34, 22); ctx.fillRect(1150, 340, 34, 22);
    ctx.fillStyle = "#333"; ctx.fillRect(1144, 232, 46, 20);
    ctx.fillStyle = "#ffe27a"; ctx.fillRect(1158, 236, 18, 12);
    if (phase === "night" || phase === "dusk") {
      ctx.save(); ctx.globalAlpha = 0.22; ctx.fillStyle = "#ffe27a";
      ctx.beginPath(); ctx.moveTo(1167, 242); ctx.lineTo(760, 330); ctx.lineTo(760, 420); ctx.closePath(); ctx.fill(); ctx.restore();
    }
  } else if (spot.scenery === "rapids") {
    ctx.fillStyle = "#7ba05b";
    ctx.beginPath(); ctx.moveTo(0, WATER_Y); ctx.quadraticCurveTo(300, 330, 620, WATER_Y); ctx.quadraticCurveTo(950, 350, 1280, WATER_Y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#4e7d45";
    for (let i = 0; i < 9; i++) {
      const tx = 330 + i * 105, ty = WATER_Y - 26 - (i % 3) * 14;
      ctx.beginPath(); ctx.moveTo(tx, ty - 62); ctx.lineTo(tx - 20, ty); ctx.lineTo(tx + 20, ty); ctx.closePath(); ctx.fill();
      ctx.fillRect(tx - 3, ty, 6, 14);
    }
  } else {
    // Willow pond: soft hills + a big willow on the right bank.
    ctx.fillStyle = "#8fbf6f";
    ctx.beginPath(); ctx.moveTo(0, WATER_Y); ctx.quadraticCurveTo(340, 350, 700, WATER_Y); ctx.quadraticCurveTo(1020, 370, 1280, WATER_Y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#6b4a2b"; ctx.fillRect(1172, 300, 16, 130);
    ctx.strokeStyle = "#5d9a4a"; ctx.lineWidth = 5;
    for (let i = 0; i < 12; i++) {
      const x = 1110 + i * 13;
      ctx.beginPath(); ctx.moveTo(x, 300); ctx.quadraticCurveTo(x - 8, 360, x - 4 + Math.sin(s.time + i) * 3, 415); ctx.stroke();
    }
    ctx.fillStyle = "#6fae56";
    ctx.beginPath(); ctx.ellipse(1180, 285, 86, 40, 0, 0, 6.29); ctx.fill();
  }
  ctx.restore();
}

function drawWater(ctx, s) {
  const spot = spotById(s.spotId);
  const phase = phaseOf(s);
  const g = ctx.createLinearGradient(0, WATER_Y, 0, VIEW.h);
  g.addColorStop(0, spot.waterTop);
  g.addColorStop(1, spot.waterDeep);
  ctx.fillStyle = g;
  ctx.fillRect(0, WATER_Y, VIEW.w, VIEW.h - WATER_Y);
  // Sun glitter path: short scattered dashes that widen with depth.
  ctx.save();
  ctx.globalAlpha = phase === "night" ? 0.16 : 0.28;
  ctx.fillStyle = "#ffffff";
  for (let i = 0; i < 30; i++) {
    const y = WATER_Y + 12 + i * 11;
    const spread = 26 + i * 4.5;
    const cx = 1020 + Math.sin(i * 12.9898) * spread * 0.7 + Math.sin(s.time * 1.8 + i * 2.3) * 7;
    const w = 14 + (i % 5) * 7 + Math.sin(s.time * 3 + i) * 4;
    ctx.fillRect(cx - w / 2, y, Math.max(6, w), 2.6);
  }
  ctx.restore();
  // Underwater detail: weed beds, rocks and light shafts so the deep half of the scene lives.
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = "#2e7d5b";
  ctx.lineWidth = 4;
  for (let i = 0; i < 9; i++) {
    const wx = 330 + i * 108;
    ctx.beginPath();
    ctx.moveTo(wx, 796);
    ctx.quadraticCurveTo(wx - 12 + Math.sin(s.time * 1.3 + i) * 6, 748, wx - 4 + Math.sin(s.time * 1.7 + i * 2) * 8, 712);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(16,44,64,0.55)";
  for (let i = 0; i < 6; i++) {
    ctx.beginPath(); ctx.ellipse(420 + i * 150, 788, 46, 13, 0, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = phase === "night" ? 0.05 : 0.1;
  ctx.fillStyle = "#ffffff";
  for (let i = 0; i < 4; i++) {
    const lx = 480 + i * 190 + Math.sin(s.time * 0.4 + i) * 12;
    ctx.beginPath();
    ctx.moveTo(lx, WATER_Y); ctx.lineTo(lx + 46, WATER_Y); ctx.lineTo(lx + 110, 800); ctx.lineTo(lx + 30, 800);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // Wave lines.
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 2;
  for (let row = 0; row < 5; row++) {
    const y = WATER_Y + 26 + row * 62;
    ctx.beginPath();
    for (let x = 0; x <= VIEW.w; x += 32) {
      const yy = y + Math.sin(x * 0.02 + s.time * 1.6 + row * 1.3) * 3.4;
      if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  // Surface highlight.
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.fillRect(0, WATER_Y, VIEW.w, 3);
  // Rain streaks.
  if (weatherOf(s).id === "rain") {
    ctx.strokeStyle = "rgba(220,240,255,0.55)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 70; i++) {
      const x = ((i * 67 + s.time * 320) % 1320) - 20;
      const y = ((i * 113 + s.time * 520) % 800);
      ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 16);
    }
    ctx.stroke();
  }
}

export function drawFishShape(ctx, x, y, size, hue, facing = -1, shiny = false, wob = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing, 1);
  const tailWag = Math.sin(wob) * size * 0.14;
  const body = shiny ? "#ffd166" : "hsl(" + hue + ", 62%, 58%)";
  const belly = shiny ? "#ffe9a8" : "hsl(" + hue + ", 55%, 78%)";
  const fin = shiny ? "#f0a832" : "hsl(" + hue + ", 60%, 42%)";
  // Tail.
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(size * 0.42, 0);
  ctx.lineTo(size * 0.85, -size * 0.34 + tailWag);
  ctx.lineTo(size * 0.85, size * 0.34 + tailWag);
  ctx.closePath(); ctx.fill();
  // Body.
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.ellipse(0, 0, size * 0.55, size * 0.3, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = belly;
  ctx.beginPath(); ctx.ellipse(-size * 0.06, size * 0.1, size * 0.42, size * 0.17, 0, 0, 6.29); ctx.fill();
  // Dorsal + side fins.
  ctx.fillStyle = fin;
  ctx.beginPath(); ctx.moveTo(-size * 0.1, -size * 0.26); ctx.lineTo(size * 0.18, -size * 0.46); ctx.lineTo(size * 0.3, -size * 0.24); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-size * 0.05, size * 0.12, size * 0.16, size * 0.08, 0.6, 0, 6.29); ctx.fill();
  // Stripes.
  ctx.strokeStyle = "hsla(" + hue + ", 60%, 34%, 0.5)";
  ctx.lineWidth = Math.max(1.4, size * 0.045);
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(size * (0.02 + i * 0.16), 0, size * 0.24, -1.1, 1.1);
    ctx.stroke();
  }
  // Eye + mouth.
  ctx.fillStyle = "#14202b";
  ctx.beginPath(); ctx.arc(-size * 0.36, -size * 0.07, Math.max(2, size * 0.055), 0, 6.29); ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.arc(-size * 0.38, -size * 0.09, Math.max(0.8, size * 0.02), 0, 6.29); ctx.fill();
  ctx.strokeStyle = "rgba(20,32,43,0.7)";
  ctx.lineWidth = Math.max(1.2, size * 0.035);
  ctx.beginPath(); ctx.arc(-size * 0.5, size * 0.05, size * 0.08, 0.4, 2.2); ctx.stroke();
  if (shiny) {
    ctx.fillStyle = "#fff7cc";
    for (let i = 0; i < 4; i++) {
      const sx = -size * 0.3 + i * size * 0.22, sy = -size * 0.28 + (i % 2) * size * 0.4;
      ctx.beginPath();
      ctx.moveTo(sx, sy - 6); ctx.lineTo(sx + 2, sy - 2); ctx.lineTo(sx + 6, sy); ctx.lineTo(sx + 2, sy + 2); ctx.lineTo(sx, sy + 6); ctx.lineTo(sx - 2, sy + 2); ctx.lineTo(sx - 6, sy); ctx.lineTo(sx - 2, sy - 2);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}

function drawAmbientFish(ctx, s, dt) {
  for (const f of s.ambientFish) {
    f.x += f.vx * dt;
    f.wob += dt * 4;
    if (f.x < 300) f.vx = Math.abs(f.vx);
    if (f.x > 1250) f.vx = -Math.abs(f.vx);
    const y = f.y + Math.sin(f.wob * 0.7) * 8;
    ctx.save();
    ctx.globalAlpha = 0.5;
    drawFishShape(ctx, f.x, y, f.size, f.hue, f.vx >= 0 ? 1 : -1, false, f.wob);
    ctx.restore();
  }
}

function drawDockAndAngler(ctx, s) {
  const spot = spotById(s.spotId);
  // Bank + dock.
  ctx.fillStyle = spot.bank;
  ctx.fillRect(0, WATER_Y - 8, 270, 22);
  ctx.fillStyle = "#8a6f4d";
  ctx.fillRect(60, WATER_Y - 2, 220, 14);
  ctx.fillStyle = "#6f5738";
  for (let i = 0; i < 5; i++) ctx.fillRect(70 + i * 44, WATER_Y + 10, 10, 44);
  ctx.fillStyle = "rgba(0,0,0,0.14)";
  ctx.fillRect(60, WATER_Y + 10, 220, 4);
  // Tackle box + bucket with today's catch count.
  ctx.fillStyle = "#d9534f"; rr(ctx, 84, WATER_Y - 30, 52, 28, 5); ctx.fill();
  ctx.fillStyle = "#b03a37"; ctx.fillRect(84, WATER_Y - 30, 52, 8);
  ctx.fillStyle = "#3a6ea5"; rr(ctx, 226, WATER_Y - 26, 34, 26, 4); ctx.fill();
  if (s.creel.length > 0) {
    drawFishShape(ctx, 243, WATER_Y - 30, 15, 200, -1, false, s.time * 6);
  }
  // Angler: legs, body, head, hat, arm holding the rod.
  const ax = 168, ay = WATER_Y - 4;
  const lean = s.phase === "fight" ? -0.06 : s.charging ? 0.05 : 0;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(lean);
  ctx.fillStyle = "#33506e"; // legs
  ctx.fillRect(-12, -52, 10, 52); ctx.fillRect(3, -52, 10, 52);
  ctx.fillStyle = "#22303f"; // boots
  ctx.fillRect(-14, -6, 14, 6); ctx.fillRect(2, -6, 14, 6);
  ctx.fillStyle = "#e8873a"; // jacket
  rr(ctx, -15, -104, 30, 56, 9); ctx.fill();
  ctx.fillStyle = "#c96a24"; ctx.fillRect(-15, -62, 30, 6);
  ctx.fillStyle = "#f2c79b"; // head
  ctx.beginPath(); ctx.arc(0, -118, 13, 0, 6.29); ctx.fill();
  ctx.fillStyle = "#3f7d4e"; // hat
  ctx.beginPath(); ctx.ellipse(0, -126, 20, 6, 0, 0, 6.29); ctx.fill();
  ctx.fillRect(-11, -138, 22, 12);
  // Arm to the rod grip.
  ctx.strokeStyle = "#e8873a"; ctx.lineWidth = 9; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(10, -92); ctx.lineTo(26, -76); ctx.stroke();
  ctx.restore();
  // Rod: bends with tension while fighting.
  const bend = s.phase === "fight" && s.fight ? s.fight.tension * 26 : s.charging ? -s.power * 10 : 0;
  ctx.strokeStyle = "#4a3320";
  ctx.lineWidth = 4.4; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(190, WATER_Y - 82);
  ctx.quadraticCurveTo(196 + bend * 0.4, 356, ROD_TIP.x + bend, ROD_TIP.y);
  ctx.stroke();
  ctx.fillStyle = "#222";
  ctx.beginPath(); ctx.arc(192, WATER_Y - 78, 6, 0, 6.29); ctx.fill();
  return { tipX: ROD_TIP.x + bend, tipY: ROD_TIP.y };
}

function drawLine(ctx, s, tip) {
  ctx.strokeStyle = "rgba(240,248,255,0.9)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(tip.tipX, tip.tipY);
  if (s.phase === "casting" && s.cast) {
    ctx.quadraticCurveTo((tip.tipX + s.cast.x) / 2, Math.min(tip.tipY, s.cast.y) - 30, s.cast.x, s.cast.y);
    ctx.stroke();
    ctx.fillStyle = "#ff5252";
    ctx.beginPath(); ctx.arc(s.cast.x, s.cast.y, 5, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(s.cast.x, s.cast.y - 3, 3, 0, 6.29); ctx.fill();
    return;
  }
  if ((s.phase === "waiting" || s.phase === "bite") && s.bobber) {
    const dip = s.phase === "bite" ? 10 + Math.sin(s.time * 30) * 3 : Math.sin(s.time * 2.2) * 2.4;
    const bx = s.bobber.x, by = WATER_Y + dip;
    const sag = 26;
    ctx.quadraticCurveTo((tip.tipX + bx) / 2, Math.max(tip.tipY, by) + sag, bx, by);
    ctx.stroke();
    // Ripples.
    ctx.strokeStyle = "rgba(255,255,255,0.5)";
    for (let i = 0; i < 3; i++) {
      const r = 12 + ((s.time * 22 + i * 16) % 42);
      ctx.globalAlpha = 1 - r / 60;
      ctx.beginPath(); ctx.ellipse(bx, WATER_Y + 4, r, r * 0.3, 0, 0, 6.29); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Bobber.
    ctx.fillStyle = "#ff5252"; ctx.beginPath(); ctx.arc(bx, by, 7, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(bx, by - 4, 4.4, 0, 6.29); ctx.fill();
    // The hooked fish circling under the bobber, close enough to read as the prize.
    if (s.hooked) {
      const fx = bx + Math.sin(s.time * 0.9) * 30;
      const fy = WATER_Y + 38 + s.hooked.species.depth * 70;
      drawFishShape(ctx, fx, fy, 46 + s.hooked.kg * 4, s.hooked.species.hue, Math.cos(s.time * 0.9) >= 0 ? -1 : 1, s.hooked.shiny, s.time * 5);
      // A dashed depth line from bobber to fish sells the connection.
      ctx.save();
      ctx.setLineDash([4, 6]);
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(bx, by + 8); ctx.lineTo(fx, fy - 12); ctx.stroke();
      ctx.restore();
    }
    if (s.phase === "bite") {
      const pulse = 1 + Math.sin(s.time * 18) * 0.08;
      ctx.save(); ctx.translate(bx, by - 64); ctx.scale(pulse, pulse);
      ctx.fillStyle = "#ffd166"; rr(ctx, -86, -26, 172, 52, 12); ctx.fill();
      ctx.strokeStyle = "#b8860b"; ctx.lineWidth = 3; rr(ctx, -86, -26, 172, 52, 12); ctx.stroke();
      text(ctx, "BITE!  HOOK IT!", 0, 1, 24, "#5a3b00", "center");
      ctx.restore();
      // Hook window ring.
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(bx, by, 20, -1.57, -1.57 + 6.29 * clamp(s.biteFlash / HOOK_WINDOW, 0, 1)); ctx.stroke();
    }
    return;
  }
  if (s.phase === "fight" && s.fight && s.hooked) {
    const f = s.fight;
    ctx.quadraticCurveTo((tip.tipX + f.fishX) / 2, Math.min(tip.tipY, f.fishY) + 40 - f.tension * 46, f.fishX - 26, f.fishY);
    ctx.stroke();
    const size = 40 + Math.min(46, s.hooked.kg * 4.2);
    drawFishShape(ctx, f.fishX, f.fishY, size, s.hooked.species.hue, -1, s.hooked.shiny, s.time * (f.struggling ? 14 : 6));
    // Splashes when it thrashes near the surface.
    if (f.struggling && f.fishY < WATER_Y + 90) {
      ctx.fillStyle = "rgba(255,255,255,0.8)";
      for (let i = 0; i < 6; i++) {
        const px = f.fishX - 30 + ((i * 37 + Math.floor(s.time * 9) * 13) % 70);
        ctx.beginPath(); ctx.arc(px, WATER_Y + 2, 3.4, 0, 6.29); ctx.fill();
      }
    }
  }
}

function drawAimGuide(ctx, s) {
  if (s.phase !== "aim") return;
  const power = s.charging ? Math.max(0.12, s.power) : 0.45;
  const speed = 420 + power * 560;
  let x = ROD_TIP.x, y = ROD_TIP.y;
  let vx = Math.cos(s.aimAngle) * speed, vy = Math.sin(s.aimAngle) * speed;
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  for (let i = 0; i < 26; i++) {
    vy += 900 * 0.055; x += vx * 0.055; y += vy * 0.055;
    if (y > WATER_Y) break;
    if (i % 2 === 0) { ctx.beginPath(); ctx.arc(x, y, 3.2, 0, 6.29); ctx.fill(); }
  }
  ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(x, WATER_Y + 3, 20, 6, 0, 0, 6.29); ctx.stroke();
  if (s.charging) {
    // Power meter.
    const mx = 330, my = 560, mw = 300, mh = 26;
    ctx.fillStyle = "rgba(10,24,38,0.72)"; rr(ctx, mx - 10, my - 38, mw + 20, 84, 12); ctx.fill();
    text(ctx, "CAST POWER", mx + mw / 2, my - 18, 17, "#ffffff", "center");
    ctx.fillStyle = "#24384c"; rr(ctx, mx, my, mw, mh, 8); ctx.fill();
    const grad = ctx.createLinearGradient(mx, 0, mx + mw, 0);
    grad.addColorStop(0, "#7fd08a"); grad.addColorStop(0.6, "#ffd166"); grad.addColorStop(1, "#ff6b6b");
    ctx.fillStyle = grad; rr(ctx, mx, my, mw * clamp(s.power, 0, 1), mh, 8); ctx.fill();
    text(ctx, Math.round(s.power * 100) + "%", mx + mw / 2, my + mh / 2 + 1, 18, "#10202f", "center");
  }
}

function drawParticles(ctx, s) {
  for (const p of s.particles) {
    const a = 1 - p.t / p.life;
    if (p.kind === "drop") ctx.fillStyle = "rgba(220,245,255," + a.toFixed(2) + ")";
    else ctx.fillStyle = "hsla(" + (p.hue || 48) + ", 95%, 70%, " + a.toFixed(2) + ")";
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 6.29); ctx.fill();
  }
}

function drawHUD(ctx, s) {
  const spot = spotById(s.spotId);
  const stats = statsOf(s);
  const weather = weatherOf(s);
  const phase = phaseOf(s);
  // Top bar.
  ctx.fillStyle = "rgba(8,22,36,0.78)";
  ctx.fillRect(0, 0, VIEW.w, 62);
  ctx.fillStyle = "#ffd166";
  ctx.fillRect(0, 62, VIEW.w, 3);
  text(ctx, "TIDE & TIMBER", 18, 32, 24, "#ffd166");
  text(ctx, "Day " + s.day + "  ·  " + formatClock(s.clockMin), 292, 32, 21, "#ffffff");
  const bitingNow = spot.bestPhase === phase;
  text(ctx, spot.name + (bitingNow ? "  ★ biting now" : "  ·  " + phaseLabel(phase)), 800, 32, 20, bitingNow ? "#ffd166" : "#a8e6ff", "center");
  text(ctx, weather.label, 1130, 32, 18, "#d7f0ff", "right", "normal");
  text(ctx, formatMoney(s.money), 1262, 32, 26, "#7fd08a", "right");
  // Left status card: creel, day progress, quests.
  ctx.fillStyle = "rgba(8,22,36,0.74)";
  rr(ctx, 14, 76, 308, 196, 14); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.22)"; ctx.lineWidth = 1.6; rr(ctx, 14, 76, 308, 196, 14); ctx.stroke();
  text(ctx, "CREEL  " + s.creel.length + " / " + stats.creelCapacity + " fish", 30, 100, 20, "#ffffff");
  const creelValue = s.creel.reduce((sum, r) => sum + fishValue(r), 0);
  text(ctx, "Worth " + formatMoney(creelValue) + "  ·  Caught today: " + s.dayCatches.length, 30, 126, 16.5, "#cfe8ff", "left", "normal");
  const goal = goalOf(s);
  text(ctx, "Day goal: " + formatMoney(s.dayEarnings + creelValue) + " / " + formatMoney(goal), 30, 150, 16.5, "#ffe9a8", "left", "normal");
  ctx.fillStyle = "#24384c"; rr(ctx, 30, 164, 276, 12, 6); ctx.fill();
  ctx.fillStyle = "#ffd166"; rr(ctx, 30, 164, 276 * clamp((s.dayEarnings + creelValue) / goal, 0, 1), 12, 6); ctx.fill();
  text(ctx, "DAILY ORDERS", 30, 196, 15, "#ffd166");
  s.quests.forEach((q, i) => {
    const label = q.done ? "✓ " : "• ";
    text(ctx, label + q.speciesName + "  " + Math.min(q.progress, q.count) + "/" + q.count + "  (" + formatMoney(q.reward) + ")", 30, 218 + i * 20, 15.5, q.done ? "#7fd08a" : "#eaf6ff", "left", q.done ? "bold" : "normal");
  });
  // Bottom hint bar.
  ctx.fillStyle = "rgba(8,22,36,0.78)";
  ctx.fillRect(0, VIEW.h - 46, VIEW.w, 46);
  const hints = {
    aim: "Mouse aims · Hold SPACE / Click to charge, release to cast · 1-4 spots · S shop · L logbook · E end day",
    casting: "There it goes...",
    waiting: "Watch the bobber... press SPACE the instant it plunges!",
    bite: "NOW! Press SPACE or Click to set the hook!",
    fight: "HOLD to reel · RELEASE to ease tension · keep the needle out of the red!",
    caught: "SPACE to keep fishing",
    shop: "↑ ↓ choose · ENTER buy · S / ESC back to the water",
    log: "↑ ↓ scroll · L / ESC back",
    dayend: "ENTER to start the next day",
  };
  text(ctx, hints[s.phase] || "", VIEW.w / 2, VIEW.h - 23, 19, "#ffffff", "center", "normal");
  if (s.messageT > 0 && s.message) {
    ctx.save();
    ctx.globalAlpha = clamp(s.messageT, 0, 1);
    ctx.fillStyle = "rgba(8,22,36,0.82)";
    const w = Math.max(320, s.message.length * 11.5);
    rr(ctx, VIEW.w / 2 - w / 2, 86, w, 48, 12); ctx.fill();
    text(ctx, s.message, VIEW.w / 2, 111, 22, "#ffe9a8", "center");
    ctx.restore();
  }
}

function drawFightMeters(ctx, s) {
  if (s.phase !== "fight" || !s.fight || !s.hooked) return;
  const f = s.fight;
  const sp = s.hooked.species;
  const x = 352, y = 92, w = 576;
  ctx.fillStyle = "rgba(8,22,36,0.82)";
  rr(ctx, x - 16, y - 44, w + 32, 196, 16); ctx.fill();
  ctx.strokeStyle = RARITY[sp.rarity].color; ctx.lineWidth = 3; rr(ctx, x - 16, y - 44, w + 32, 196, 16); ctx.stroke();
  text(ctx, (s.hooked.shiny ? "✦ SHINY " : "") + sp.name + "  ·  " + s.hooked.kg.toFixed(2) + " kg", x + w / 2, y - 20, 25, "#ffffff", "center");
  text(ctx, RARITY[sp.rarity].label + (f.struggling ? "  ·  IT'S SURGING!" : ""), x + w / 2, y + 6, 17, f.struggling ? "#ff9f6e" : RARITY[sp.rarity].color, "center");
  // Tension meter with green / amber / red zones.
  text(ctx, "LINE TENSION", x, y + 36, 16, "#cfe8ff");
  ctx.fillStyle = "#24384c"; rr(ctx, x, y + 48, w, 24, 8); ctx.fill();
  ctx.fillStyle = "#7fd08a"; rr(ctx, x, y + 48, w * 0.55, 24, 8); ctx.fill();
  ctx.fillStyle = "#ffd166"; ctx.fillRect(x + w * 0.55, y + 48, w * 0.28, 24);
  ctx.fillStyle = "#ff5252"; ctx.fillRect(x + w * 0.83, y + 48, w * 0.17, 24);
  const nx = x + w * clamp(f.tension, 0, 1);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.moveTo(nx - 7, y + 42); ctx.lineTo(nx + 7, y + 42); ctx.lineTo(nx, y + 54); ctx.closePath(); ctx.fill();
  ctx.fillRect(nx - 2.4, y + 48, 4.8, 24);
  if (f.tension >= 0.83) text(ctx, "EASE OFF!", x + w / 2, y + 60, 19, "#ffffff", "center");
  // Stamina + distance.
  text(ctx, "FISH STAMINA", x, y + 92, 16, "#cfe8ff");
  ctx.fillStyle = "#24384c"; rr(ctx, x, y + 102, w * 0.62, 16, 7); ctx.fill();
  ctx.fillStyle = "#5fb3e8"; rr(ctx, x, y + 102, w * 0.62 * clamp(f.stamina / f.maxStamina, 0, 1), 16, 7); ctx.fill();
  text(ctx, "DISTANCE", x + w * 0.66, y + 92, 16, "#cfe8ff");
  ctx.fillStyle = "#24384c"; rr(ctx, x + w * 0.66, y + 102, w * 0.34, 16, 7); ctx.fill();
  ctx.fillStyle = "#ffd166"; rr(ctx, x + w * 0.66, y + 102, w * 0.34 * (1 - clamp(f.distance, 0, 1)), 16, 7); ctx.fill();
  text(ctx, f.slack > 0.4 ? "TOO MUCH SLACK — REEL!" : "Hold to reel in the green zone", x + w / 2, y + 140, 17, f.slack > 0.4 ? "#ff9f6e" : "#eaf6ff", "center", "normal");
}

function drawCatchCard(ctx, s) {
  if (s.phase !== "caught" || !s.lastCatch) return;
  const rec = s.lastCatch;
  const sp = fishById(rec.speciesId);
  if (!sp) return;
  const entry = s.logbook[rec.speciesId] || { count: 1, bestKg: rec.kg };
  const isRecord = rec.kg >= entry.bestKg - 0.001 && entry.count > 0;
  ctx.fillStyle = "rgba(4,14,24,0.45)";
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const x = 340, y = 132, w = 600, h = 452;
  ctx.fillStyle = "#fdf8ec"; rr(ctx, x, y, w, h, 20); ctx.fill();
  ctx.strokeStyle = RARITY[sp.rarity].color; ctx.lineWidth = 6; rr(ctx, x, y, w, h, 20); ctx.stroke();
  text(ctx, rec.shiny ? "✦ SHINY CATCH! ✦" : "YOU CAUGHT ONE!", x + w / 2, y + 42, 30, "#8a5a00", "center");
  drawFishShape(ctx, x + w / 2, y + 138, 120, sp.hue, -1, rec.shiny, s.time * 5);
  text(ctx, sp.name, x + w / 2, y + 214, 36, "#16324a", "center");
  text(ctx, RARITY[sp.rarity].label + "  ·  " + sp.blurb, x + w / 2, y + 246, 16.5, "#5a7186", "center", "normal");
  const stats = [
    ["Weight", rec.kg.toFixed(2) + " kg" + (isRecord ? "  ★ RECORD" : "")],
    ["Length", rec.cm + " cm"],
    ["Value", formatMoney(fishValue(rec))],
    ["Creel", s.creel.length + " fish · " + formatMoney(s.creel.reduce((a, r) => a + fishValue(r), 0))],
  ];
  stats.forEach((row, i) => {
    const sx = x + 60 + (i % 2) * 280, sy = y + 274 + Math.floor(i / 2) * 48;
    text(ctx, row[0].toUpperCase(), sx, sy, 14, "#8a9bab");
    text(ctx, row[1], sx, sy + 22, 23, "#16324a");
  });
  if (s.questBonusNote) text(ctx, s.questBonusNote, x + w / 2, y + 378, 19, "#2e7d32", "center");
  const speciesKnown = Object.keys(s.logbook).length;
  text(ctx, "Logbook: " + speciesKnown + " / " + FISH.length + " species  ·  Today: " + s.dayCatches.length + " fish, " + formatMoney(s.dayCatches.reduce((a, r) => a + fishValue(r), 0)) + " caught", x + w / 2, y + 404, 17.5, "#5a7186", "center", "normal");
  text(ctx, "Press SPACE to keep fishing", x + w / 2, y + h - 24, 18, "#5a7186", "center", "normal");
}

function drawShop(ctx, s) {
  const stats = deriveStats(s.owned);
  ctx.fillStyle = "rgba(4,14,24,0.55)";
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const x = 150, y = 92, w = 980, h = 596;
  ctx.fillStyle = "#fdf8ec"; rr(ctx, x, y, w, h, 20); ctx.fill();
  ctx.strokeStyle = "#b8860b"; ctx.lineWidth = 5; rr(ctx, x, y, w, h, 20); ctx.stroke();
  text(ctx, "DOCKSIDE TACKLE SHOP", x + 36, y + 42, 32, "#16324a");
  text(ctx, "Wallet " + formatMoney(s.money), x + w - 36, y + 42, 28, "#2e7d32", "right");
  const creelValue = s.creel.reduce((a, r) => a + fishValue(r), 0);
  // Sell row (selection 0), then gear rows, then spot unlocks.
  const rows = [];
  rows.push({ kind: "sell", title: "Sell creel (" + s.creel.length + " fish)", desc: s.creel.length ? "Today's catch so far — sell now or keep fishing." : "Creel is empty. Go catch something first!", price: creelValue, priceLabel: s.creel.length ? "+" + formatMoney(creelValue) : "—" });
  for (const g of GEAR) {
    const tier = s.owned[g.id] || 0;
    const maxed = tier >= g.tiers.length - 1;
    rows.push({ kind: "gear", gearId: g.id, title: g.name + ": " + g.tiers[tier].name, desc: maxed ? g.tiers[tier].desc + " (MAX)" : "Next: " + g.tiers[tier + 1].name + " — " + g.tiers[tier + 1].desc, price: maxed ? null : g.tiers[tier + 1].cost, priceLabel: maxed ? "MAX" : formatMoney(g.tiers[tier + 1].cost), tier, maxTier: g.tiers.length - 1 });
  }
  for (const spot of SPOTS) {
    if (s.unlockedSpots.includes(spot.id)) continue;
    rows.push({ kind: "spot", spotId: spot.id, title: "Unlock " + spot.name, desc: spot.tagline, price: spot.unlockCost, priceLabel: formatMoney(spot.unlockCost) });
  }
  s._shopRows = rows;
  // Scrolling window of 7 rows keeps the panel tidy from day 1 (9 rows) to endgame (6 rows).
  const visible = 7;
  const winStart = clamp(s.shopSelection - 3, 0, Math.max(0, rows.length - visible));
  if (winStart > 0) text(ctx, "▲ more above", x + w / 2, y + 72, 14, "#8a9bab", "center", "normal");
  rows.slice(winStart, winStart + visible).forEach((row, vi) => {
    const i = winStart + vi;
    const ry = y + 82 + vi * 56;
    const sel = s.shopSelection === i;
    ctx.fillStyle = sel ? "#ffe9a8" : "#f3ead2";
    rr(ctx, x + 24, ry, w - 48, 50, 10); ctx.fill();
    if (sel) { ctx.strokeStyle = "#b8860b"; ctx.lineWidth = 3; rr(ctx, x + 24, ry, w - 48, 50, 10); ctx.stroke(); }
    text(ctx, (sel ? "▶ " : "") + row.title, x + 42, ry + 17, 20, "#16324a");
    text(ctx, row.desc, x + 42, ry + 38, 15, "#5a7186", "left", "normal");
    const afford = row.kind === "sell" ? s.creel.length > 0 : row.price !== null && s.money >= row.price;
    text(ctx, row.priceLabel, x + w - 42, ry + 25, 22, row.price === null ? "#8a9bab" : afford ? "#2e7d32" : "#b03a37", "right");
    if (row.kind === "gear") {
      for (let t = 0; t <= row.maxTier; t++) {
        ctx.fillStyle = t <= row.tier ? "#2e7d32" : "#d8cfae";
        ctx.beginPath(); ctx.arc(x + w - 190 + t * 18, ry + 16, 6, 0, 6.29); ctx.fill();
      }
    }
  });
  if (winStart + visible < rows.length) text(ctx, "▼ " + (rows.length - winStart - visible) + " more below", x + w - 44, y + 476, 13.5, "#8a9bab", "right", "normal");
  // Day summary strip: what today has been worth so far.
  const sy = y + h - 110;
  ctx.fillStyle = "#eef6e9"; rr(ctx, x + 24, sy, w - 48, 62, 10); ctx.fill();
  ctx.strokeStyle = "#b9d6a8"; ctx.lineWidth = 2; rr(ctx, x + 24, sy, w - 48, 62, 10); ctx.stroke();
  const dayTotal = s.dayEarnings + creelValue;
  text(ctx, "TODAY AT THE " + spotById(s.spotId).name.toUpperCase(), x + 44, sy + 20, 15, "#2e7d32");
  text(ctx, s.dayCatches.length + " fish caught  ·  sold " + formatMoney(s.dayEarnings) + "  ·  creel " + formatMoney(creelValue) + "  ·  day total " + formatMoney(dayTotal) + " / goal " + formatMoney(goalOf(s)), x + 44, sy + 43, 18, "#16324a", "left", "normal");
  text(ctx, "Rod tolerance " + stats.tensionTolerance.toFixed(2) + "x · Line " + stats.lineStrength.toFixed(2) + "x · Bite " + stats.biteSpeed.toFixed(2) + "x · Luck " + Math.round(stats.luck * 100) + "% · Creel " + stats.creelCapacity, x + w / 2, y + h - 24, 16.5, "#5a7186", "center", "normal");
}

function drawLog(ctx, s) {
  ctx.fillStyle = "rgba(4,14,24,0.55)";
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const x = 170, y = 92, w = 940, h = 596;
  ctx.fillStyle = "#fdf8ec"; rr(ctx, x, y, w, h, 20); ctx.fill();
  ctx.strokeStyle = "#2a7fa8"; ctx.lineWidth = 5; rr(ctx, x, y, w, h, 20); ctx.stroke();
  const caughtCount = Object.keys(s.logbook).length;
  text(ctx, "ANGLER'S LOGBOOK", x + 36, y + 42, 32, "#16324a");
  text(ctx, caughtCount + " / " + FISH.length + " species · " + s.lifetimeCatches + " lifetime catches", x + w - 36, y + 42, 20, "#2a7fa8", "right", "normal");
  const list = FISH.slice().sort((a, b) => {
    const ca = s.logbook[a.id] ? 1 : 0, cb = s.logbook[b.id] ? 1 : 0;
    return cb - ca;
  });
  const perPage = 8;
  const start = clamp(s.logScroll, 0, Math.max(0, list.length - perPage));
  list.slice(start, start + perPage).forEach((sp, i) => {
    const ry = y + 82 + i * 60;
    const entry = s.logbook[sp.id];
    ctx.fillStyle = i % 2 ? "#f3ead2" : "#fbf4df";
    rr(ctx, x + 24, ry, w - 48, 54, 10); ctx.fill();
    if (entry) drawFishShape(ctx, x + 84, ry + 27, 34, sp.hue, -1, entry.shiny, s.time * 3 + i);
    else text(ctx, "?", x + 84, ry + 27, 28, "#b6c2cc", "center");
    text(ctx, entry ? sp.name + (entry.shiny ? " ✦" : "") : "Unknown species", x + 140, ry + 18, 20, entry ? "#16324a" : "#8a9bab");
    text(ctx, entry ? RARITY[sp.rarity].label + " · caught " + entry.count + "× · best " + entry.bestKg.toFixed(2) + " kg / " + entry.bestCm + " cm" : "Hint: try " + sp.spots.map((id) => spotById(id).name).join(", ") + " · " + RARITY[sp.rarity].label, x + 140, ry + 40, 15, "#5a7186", "left", "normal");
  });
  text(ctx, "↑ ↓ to scroll · Today's haul: " + s.dayCatches.length + " fish worth " + formatMoney(s.dayCatches.reduce((a, r) => a + fishValue(r), 0)), x + w / 2, y + h - 24, 17, "#5a7186", "center", "normal");
}

function drawDayEnd(ctx, s) {
  ctx.fillStyle = "rgba(4,14,24,0.6)";
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const x = 290, y = 120, w = 700, h = 520;
  ctx.fillStyle = "#fdf8ec"; rr(ctx, x, y, w, h, 20); ctx.fill();
  ctx.strokeStyle = "#b8860b"; ctx.lineWidth = 5; rr(ctx, x, y, w, h, 20); ctx.stroke();
  text(ctx, "DAY " + s.day + " COMPLETE", x + w / 2, y + 48, 34, "#16324a", "center");
  const goal = goalOf(s);
  const total = s.dayEarnings + s.creel.reduce((a, r) => a + fishValue(r), 0);
  const met = total >= goal;
  text(ctx, met ? "★ Day goal smashed! ★" : "Goal missed — tomorrow's another tide.", x + w / 2, y + 88, 21, met ? "#2e7d32" : "#b03a37", "center");
  const heaviest = s.dayCatches.slice().sort((a, b) => b.kg - a.kg)[0];
  const rows = [
    ["Casts made", String(s.castsToday)],
    ["Fish caught", String(s.dayCatches.length)],
    ["Sold today", formatMoney(s.dayEarnings)],
    ["Still in creel", formatMoney(s.creel.reduce((a, r) => a + fishValue(r), 0)) + " (" + s.creel.length + " fish)"],
    ["Day total vs goal", formatMoney(total) + " / " + formatMoney(goal)],
    ["Heaviest catch", heaviest ? (fishById(heaviest.speciesId)?.name || "") + " · " + heaviest.kg.toFixed(2) + " kg" : "—"],
    ["Orders completed", s.quests.filter((q) => q.done).length + " / " + s.quests.length],
    ["Wallet", formatMoney(s.money)],
  ];
  rows.forEach((row, i) => {
    const ry = y + 134 + i * 42;
    ctx.fillStyle = i % 2 ? "#f3ead2" : "#fbf4df";
    rr(ctx, x + 36, ry - 20, w - 72, 40, 9); ctx.fill();
    text(ctx, row[0], x + 56, ry, 20, "#5a7186", "left", "normal");
    text(ctx, row[1], x + w - 56, ry, 22, "#16324a", "right");
  });
  text(ctx, "Press ENTER for Day " + (s.day + 1), x + w / 2, y + h - 34, 21, "#8a5a00", "center");
}

function drawTitle(ctx, s) {
  drawSky(ctx, s);
  drawScenery(ctx, s);
  drawWater(ctx, s);
  drawAmbientFish(ctx, s, 0);
  const tip = drawDockAndAngler(ctx, s);
  // A hero cast: line out to a bobber with a fish circling.
  ctx.strokeStyle = "rgba(240,248,255,0.95)"; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(tip.tipX, tip.tipY);
  ctx.quadraticCurveTo(560, 300, 880, WATER_Y + 4); ctx.stroke();
  ctx.fillStyle = "#ff5252"; ctx.beginPath(); ctx.arc(880, WATER_Y + 5, 8, 0, 6.29); ctx.fill();
  ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(880, WATER_Y, 5, 0, 6.29); ctx.fill();
  drawFishShape(ctx, 930, WATER_Y + 90, 54, 350, -1, false, s.time * 4);
  drawFishShape(ctx, 760, WATER_Y + 150, 40, 48, 1, true, s.time * 3);
  // Title panel.
  ctx.fillStyle = "rgba(8,22,36,0.72)";
  rr(ctx, 300, 96, 680, 300, 24); ctx.fill();
  ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 4; rr(ctx, 300, 96, 680, 300, 24); ctx.stroke();
  text(ctx, "TIDE & TIMBER", 640, 158, 62, "#ffd166", "center");
  text(ctx, "A FISHING DAY", 640, 206, 26, "#a8e6ff", "center");
  text(ctx, "4 spots · 28 species · tackle shop · daily orders", 640, 246, 20, "#ffffff", "center", "normal");
  text(ctx, "Cast, hook, and fight the big ones to the dock.", 640, 278, 19, "#d7f0ff", "center", "normal");
  const pulse = 0.75 + Math.sin(s.time * 3.4) * 0.25;
  ctx.save(); ctx.globalAlpha = pulse;
  text(ctx, "▶  PRESS ENTER OR CLICK TO START  ◀", 640, 330, 24, "#7fd08a", "center");
  ctx.restore();
  text(ctx, "H for help · M mute · progress saves automatically", 640, 366, 16.5, "#9fc4dd", "center", "normal");
}

function drawHelp(ctx, s) {
  ctx.fillStyle = "rgba(4,14,24,0.62)";
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const x = 260, y = 110, w = 760, h = 560;
  ctx.fillStyle = "#fdf8ec"; rr(ctx, x, y, w, h, 20); ctx.fill();
  ctx.strokeStyle = "#2a7fa8"; ctx.lineWidth = 5; rr(ctx, x, y, w, h, 20); ctx.stroke();
  text(ctx, "HOW TO FISH", x + w / 2, y + 44, 32, "#16324a", "center");
  const lines = [
    ["Aim", "Move the mouse (or ↑ ↓) to set the cast angle."],
    ["Cast", "Hold SPACE / mouse to charge power, release to cast."],
    ["Hook", "When the bobber plunges and BITE flashes, press SPACE fast!"],
    ["Fight", "Hold to reel. Keep tension in the green — red snaps lines,"],
    ["", "slack lets fish shake free. Tire the fish out to land it."],
    ["Sell", "Press S for the shop: sell your creel, upgrade gear,"],
    ["", "and unlock the river, lake and pier."],
    ["Orders", "Daily orders pay bonuses for specific species."],
    ["Spots", "Keys 1-4 switch spots. Dawn, dusk and rain bite best."],
    ["Day", "The clock runs 6 AM–8 PM. Beat the day goal, then sleep."],
  ];
  lines.forEach((row, i) => {
    const ry = y + 100 + i * 40;
    if (row[0]) text(ctx, row[0], x + 48, ry, 20, "#b8860b");
    text(ctx, row[1], x + 150, ry, 19, "#16324a", "left", "normal");
  });
  text(ctx, "ESC / H to close", x + w / 2, y + h - 32, 18, "#5a7186", "center", "normal");
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext("2d");
  canvas.width = VIEW.w;
  canvas.height = VIEW.h;
  let lastT = 0;
  function draw(s) {
    const dt = Math.min(0.05, Math.max(0, s.time - lastT));
    lastT = s.time;
    ctx.clearRect(0, 0, VIEW.w, VIEW.h);
    if (s.screen === "title") { drawTitle(ctx, s); return; }
    drawSky(ctx, s);
    drawScenery(ctx, s);
    drawWater(ctx, s);
    drawAmbientFish(ctx, s, dt);
    const tip = drawDockAndAngler(ctx, s);
    drawLine(ctx, s, tip);
    drawAimGuide(ctx, s);
    drawParticles(ctx, s);
    drawHUD(ctx, s);
    drawFightMeters(ctx, s);
    drawCatchCard(ctx, s);
    if (s.phase === "shop") drawShop(ctx, s);
    if (s.phase === "log") drawLog(ctx, s);
    if (s.phase === "dayend") drawDayEnd(ctx, s);
    if (s.screen === "paused") {
      ctx.fillStyle = "rgba(4,14,24,0.55)"; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
      text(ctx, "PAUSED", 640, 370, 54, "#ffffff", "center");
      text(ctx, "P / ESC to resume", 640, 424, 22, "#cfe8ff", "center", "normal");
    }
    if (s.screen === "help") drawHelp(ctx, s);
    if (s.snapFlash > 0) {
      ctx.save(); ctx.globalAlpha = clamp(s.snapFlash, 0, 0.7);
      ctx.fillStyle = "#ff5252"; ctx.fillRect(0, 0, VIEW.w, 8); ctx.fillRect(0, VIEW.h - 8, VIEW.w, 8);
      ctx.restore();
    }
  }
  return { draw };
}
