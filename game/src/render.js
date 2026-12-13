// Canvas renderer for Tide & Timber. Everything is drawn procedurally: sky,
// water, scenery, the angler, fish bodies from species data, particles and all
// HUD panels. A single draw(view) paints one frame; view.t drives ambient
// motion so screenshots are deterministic at a fixed t.

import { SPECIES_BY_ID, RARITY_NAMES } from './fish-data.js';
import { GEAR_LINES, fishPrice, creelValue, dayGoal } from './economy.js';
import { clockLabel, phaseForMinute } from './state.js';

export const W = 1280;
export const H = 800;

const PHASE_TINT = {
  dawn: { sky: 'rgba(255,183,120,0.25)', sunY: 250, dark: 0 },
  day: { sky: 'rgba(255,255,255,0)', sunY: 90, dark: 0 },
  dusk: { sky: 'rgba(255,140,90,0.3)', sunY: 270, dark: 0.08 },
  night: { sky: 'rgba(10,16,60,0.45)', sunY: 110, dark: 0.35 },
};

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function panel(ctx, x, y, w, h, fill = 'rgba(12,26,34,0.82)') {
  rr(ctx, x, y, w, h, 14);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, { size = 16, color = '#f4f8f6', weight = '600', align = 'left', font = 'system-ui, sans-serif' } = {}) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function drawFish(ctx, species, x, y, size, { shiny = false, flip = false, alpha = 1, silhouette = false } = {}) {
  const len = size * species.body.len;
  const hgt = size * 0.42;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  const hue = shiny ? 48 : species.body.hue;
  const bodyCol = silhouette ? 'rgba(8,30,38,0.55)' : `hsl(${hue} 55% ${shiny ? 62 : 48}%)`;
  const bellyCol = silhouette ? 'rgba(8,30,38,0.4)' : species.body.belly;

  // tail
  ctx.fillStyle = bodyCol;
  ctx.beginPath();
  ctx.moveTo(-len * 0.42, 0);
  ctx.lineTo(-len * 0.68, -hgt * 0.62);
  ctx.lineTo(-len * 0.62, 0);
  ctx.lineTo(-len * 0.68, hgt * 0.62);
  ctx.closePath();
  ctx.fill();
  // body
  ctx.beginPath();
  ctx.moveTo(-len * 0.45, 0);
  ctx.quadraticCurveTo(-len * 0.1, -hgt * 0.62, len * 0.3, -hgt * 0.4);
  ctx.quadraticCurveTo(len * 0.52, -hgt * 0.12, len * 0.52, 0);
  ctx.quadraticCurveTo(len * 0.52, hgt * 0.12, len * 0.3, hgt * 0.4);
  ctx.quadraticCurveTo(-len * 0.1, hgt * 0.62, -len * 0.45, 0);
  ctx.closePath();
  ctx.fillStyle = bodyCol;
  ctx.fill();
  // belly
  ctx.beginPath();
  ctx.moveTo(-len * 0.4, hgt * 0.12);
  ctx.quadraticCurveTo(0, hgt * 0.5, len * 0.4, hgt * 0.14);
  ctx.quadraticCurveTo(0, hgt * 0.3, -len * 0.4, hgt * 0.12);
  ctx.fillStyle = bellyCol;
  ctx.fill();
  // dorsal fin
  ctx.fillStyle = bodyCol;
  ctx.beginPath();
  ctx.moveTo(-len * 0.15, -hgt * 0.5);
  ctx.quadraticCurveTo(len * 0.02, -hgt * 0.95, len * 0.18, -hgt * 0.42);
  ctx.closePath();
  ctx.fill();

  if (!silhouette) {
    ctx.save();
    ctx.clip();
    if (species.body.pattern === 'stripes') {
      ctx.fillStyle = 'rgba(20,30,40,0.35)';
      for (let i = 0; i < 4; i++) ctx.fillRect(-len * 0.3 + i * len * 0.16, -hgt * 0.6, len * 0.05, hgt * 1.2);
    } else if (species.body.pattern === 'spots') {
      ctx.fillStyle = 'rgba(20,30,40,0.4)';
      for (let i = 0; i < 9; i++) {
        ctx.beginPath();
        ctx.arc(-len * 0.35 + (i % 5) * len * 0.16, -hgt * 0.25 + Math.floor(i / 5) * hgt * 0.4, size * 0.035, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (species.body.pattern === 'scales') {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.2;
      for (let rI = 0; rI < 3; rI++) {
        for (let cI = 0; cI < 6; cI++) {
          ctx.beginPath();
          ctx.arc(-len * 0.32 + cI * len * 0.12, -hgt * 0.3 + rI * hgt * 0.3, size * 0.07, 0, Math.PI);
          ctx.stroke();
        }
      }
    } else if (species.body.pattern === 'patches') {
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.ellipse(-len * 0.1, -hgt * 0.15, len * 0.14, hgt * 0.3, 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(len * 0.2, hgt * 0.1, len * 0.1, hgt * 0.24, -0.3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    // gill + eye + mouth
    ctx.strokeStyle = 'rgba(20,30,40,0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(len * 0.3, 0, hgt * 0.42, -1.1, 1.1);
    ctx.stroke();
    ctx.fillStyle = '#10202a';
    ctx.beginPath(); ctx.arc(len * 0.4, -hgt * 0.12, Math.max(2, size * 0.045), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(len * 0.41, -hgt * 0.15, Math.max(1, size * 0.016), 0, Math.PI * 2); ctx.fill();
  }
  if (shiny && !silhouette) {
    ctx.fillStyle = 'rgba(255,240,170,0.9)';
    for (let i = 0; i < 3; i++) {
      const sx = -len * 0.2 + i * len * 0.22;
      const sy = -hgt * 0.7 - (i % 2) * 4;
      ctx.beginPath();
      ctx.moveTo(sx, sy - 5); ctx.lineTo(sx + 2, sy); ctx.lineTo(sx, sy + 5); ctx.lineTo(sx - 2, sy);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}

function drawSky(ctx, view) {
  const { spot, state, t } = view;
  const phase = phaseForMinute(state.minute);
  const tint = PHASE_TINT[phase];
  const grad = ctx.createLinearGradient(0, 0, 0, 330);
  grad.addColorStop(0, spot.palette.skyTop);
  grad.addColorStop(1, spot.palette.skyBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, 330);
  // sun or moon
  const sunX = 1050;
  if (phase === 'night') {
    ctx.fillStyle = '#f4f1d8';
    ctx.beginPath(); ctx.arc(sunX, tint.sunY, 30, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = spot.palette.skyTop;
    ctx.beginPath(); ctx.arc(sunX + 14, tint.sunY - 8, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 40; i++) {
      const sx = (i * 173) % W;
      const sy = (i * 67) % 200;
      ctx.fillRect(sx, sy, 2, 2);
    }
  } else {
    const glow = ctx.createRadialGradient(sunX, tint.sunY, 8, sunX, tint.sunY, 130);
    glow.addColorStop(0, 'rgba(255,243,176,0.95)');
    glow.addColorStop(0.35, 'rgba(255,243,176,0.45)');
    glow.addColorStop(1, 'rgba(255,243,176,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 140, tint.sunY - 140, 280, 280);
    ctx.fillStyle = spot.palette.sun;
    ctx.beginPath(); ctx.arc(sunX, tint.sunY, 30, 0, Math.PI * 2); ctx.fill();
  }
  // clouds
  ctx.fillStyle = state.weather === 'cloud' || state.weather === 'rain' ? 'rgba(230,238,244,0.85)' : 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 5; i++) {
    const cx = ((i * 290 + t * (6 + i * 2)) % (W + 260)) - 130;
    const cy = 46 + (i % 3) * 38;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 64, 17, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 38, cy + 5, 46, 13, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 40, cy + 6, 42, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // birds
  if (phase !== 'night') {
    ctx.strokeStyle = 'rgba(30,50,60,0.7)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const bx = ((i * 380 + t * 26) % (W + 120)) - 60;
      const by = 90 + i * 26 + Math.sin(t * 2 + i) * 4;
      const flap = Math.sin(t * 7 + i * 2) * 5;
      ctx.beginPath();
      ctx.moveTo(bx - 10, by + flap);
      ctx.quadraticCurveTo(bx - 3, by - 3, bx, by);
      ctx.quadraticCurveTo(bx + 3, by - 3, bx + 10, by + flap);
      ctx.stroke();
    }
  }
  ctx.fillStyle = tint.sky;
  ctx.fillRect(0, 0, W, 330);
}

function drawShore(ctx, view) {
  const { spot, t } = view;
  const p = spot.palette;
  // far hills
  ctx.fillStyle = p.far;
  ctx.beginPath();
  ctx.moveTo(0, 330);
  for (let x = 0; x <= W; x += 80) ctx.lineTo(x, 292 + Math.sin(x * 0.008 + 2) * 22);
  ctx.lineTo(W, 330);
  ctx.closePath();
  ctx.fill();
  // far trees
  ctx.fillStyle = p.near;
  for (let i = 0; i < spot.scenery.trees + 6; i++) {
    const tx = 40 + i * (W / (spot.scenery.trees + 6)) + Math.sin(i * 7) * 12;
    const th = 44 + (i % 3) * 12;
    ctx.beginPath();
    ctx.moveTo(tx, 330 - th);
    ctx.lineTo(tx - 16, 330);
    ctx.lineTo(tx + 16, 330);
    ctx.closePath();
    ctx.fill();
  }
  // rocks
  ctx.fillStyle = '#8b93a0';
  for (let i = 0; i < spot.scenery.rocks; i++) {
    const rx = 120 + i * 210 + Math.sin(i * 3.3) * 30;
    ctx.beginPath();
    ctx.ellipse(rx, 336, 22 + (i % 3) * 7, 9, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  }
  void t;
}

function drawWater(ctx, view) {
  const { spot, state, t, ambientFish } = view;
  const p = spot.palette;
  const grad = ctx.createLinearGradient(0, 330, 0, H);
  grad.addColorStop(0, p.waterTop);
  grad.addColorStop(1, p.waterDeep);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 330, W, H - 330);
  // sun glitter path
  ctx.fillStyle = 'rgba(255,246,190,0.16)';
  for (let i = 0; i < 26; i++) {
    const gy = 345 + i * 16;
    const gw = 30 + Math.sin(t * 2 + i * 1.7) * 18 + i * 2;
    ctx.fillRect(1050 - gw / 2, gy, gw, 3);
  }
  // ripples
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 14; i++) {
    const rx = (i * 173 + 60) % W;
    const ry = 380 + ((i * 97) % 340);
    const rad = 8 + ((t * 14 + i * 9) % 26);
    ctx.globalAlpha = Math.max(0, 0.5 - rad / 60);
    ctx.beginPath();
    ctx.ellipse(rx, ry, rad, rad * 0.32, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // ambient fish shadows
  for (const f of ambientFish) {
    drawFish(ctx, f.species, f.x, f.y, f.size, { silhouette: true, flip: f.flip, alpha: 0.8 });
  }
  // rain
  if (state.weather === 'rain') {
    ctx.strokeStyle = 'rgba(200,225,245,0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const rx = (i * 149 + t * 320) % W;
      const ry = (i * 83 + t * 520) % H;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 4, ry + 13);
    }
    ctx.stroke();
  }
}

function drawForeground(ctx, view) {
  const { spot, t } = view;
  const p = spot.palette;
  // near bank wedge bottom-left
  ctx.fillStyle = p.bank;
  ctx.beginPath();
  ctx.moveTo(0, H);
  ctx.lineTo(0, 600);
  ctx.quadraticCurveTo(190, 545, 360, 640);
  ctx.quadraticCurveTo(430, 700, 470, H);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = p.near;
  ctx.beginPath();
  ctx.moveTo(0, 612);
  ctx.quadraticCurveTo(190, 555, 360, 648);
  ctx.quadraticCurveTo(200, 600, 0, 640);
  ctx.closePath();
  ctx.fill();
  // reeds
  ctx.strokeStyle = p.near;
  ctx.lineWidth = 3;
  for (let i = 0; i < spot.scenery.reeds; i++) {
    const rx = 330 + i * 26 + Math.sin(i * 5) * 8;
    const sway = Math.sin(t * 1.6 + i) * 5;
    ctx.beginPath();
    ctx.moveTo(rx, 660);
    ctx.quadraticCurveTo(rx + sway, 610, rx + sway * 1.6, 566 - (i % 3) * 14);
    ctx.stroke();
  }
  // dock
  if (spot.scenery.dock) {
    ctx.fillStyle = p.wood;
    ctx.fillRect(120, 612, 300, 16);
    for (let i = 0; i < 6; i++) ctx.fillRect(140 + i * 48, 612, 8, 60);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let i = 0; i < 7; i++) ctx.fillRect(122 + i * 43, 612, 3, 16);
  }
  // boat
  if (spot.scenery.boat) {
    const bx = 880 + Math.sin(t * 0.7) * 6;
    const by = 372 + Math.sin(t * 1.3) * 2;
    ctx.fillStyle = '#7c4a2d';
    ctx.beginPath();
    ctx.moveTo(bx - 46, by);
    ctx.lineTo(bx + 46, by);
    ctx.lineTo(bx + 32, by + 16);
    ctx.lineTo(bx - 32, by + 16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f2ead8';
    ctx.beginPath();
    ctx.moveTo(bx, by - 44);
    ctx.lineTo(bx, by);
    ctx.lineTo(bx + 26, by);
    ctx.closePath();
    ctx.fill();
  }
}

function drawAnglerAndLine(ctx, view) {
  const { cast, fight, bobber, t, charging } = view;
  const ax = 215;
  const ay = 612;
  // angler silhouette with hat
  ctx.fillStyle = '#274b5c';
  ctx.beginPath(); ctx.arc(ax, ay - 88, 13, 0, Math.PI * 2); ctx.fill(); // head
  ctx.fillStyle = '#d9a441';
  ctx.beginPath(); ctx.ellipse(ax, ay - 97, 22, 6, 0, 0, Math.PI * 2); ctx.fill(); // hat brim
  ctx.fillRect(ax - 11, ay - 110, 22, 12);
  ctx.fillStyle = '#2f6d8f';
  rr(ctx, ax - 12, ay - 76, 24, 46, 8); ctx.fill(); // torso
  ctx.fillStyle = '#3a4a52';
  ctx.fillRect(ax - 11, ay - 32, 9, 32);
  ctx.fillRect(ax + 3, ay - 32, 9, 32);
  // arm to rod
  const rodTip = { x: ax + 118, y: ay - 150 + (charging ? Math.sin(t * 10) * 2 : 0) };
  ctx.strokeStyle = '#2f6d8f';
  ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(ax + 8, ay - 66); ctx.lineTo(ax + 44, ay - 52); ctx.stroke();
  // rod
  ctx.strokeStyle = '#5d4028';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(ax + 34, ay - 46);
  ctx.quadraticCurveTo(ax + 84, ay - 104, rodTip.x, rodTip.y);
  ctx.stroke();
  // line
  const target = bobber ?? { x: rodTip.x + 14, y: rodTip.y + 30 };
  ctx.strokeStyle = 'rgba(240,248,250,0.85)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(rodTip.x, rodTip.y);
  const sag = fight ? 6 : 26;
  ctx.quadraticCurveTo((rodTip.x + target.x) / 2, Math.max(rodTip.y, target.y) + sag, target.x, target.y);
  ctx.stroke();
  if (bobber) {
    // bobber
    ctx.fillStyle = '#e64545';
    ctx.beginPath(); ctx.arc(target.x, target.y - 3, 6, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(target.x, target.y - 3, 6, 0, Math.PI); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.ellipse(target.x, target.y + 2, 12 + Math.sin(t * 3) * 2, 4, 0, 0, Math.PI * 2); ctx.stroke();
    // depth marker: a dashed guide from the bobber down to the hook depth
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(target.x, target.y + 4);
    ctx.lineTo(target.x, target.y + 54);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (cast && cast.flying) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(cast.x, cast.y, 4, 0, Math.PI * 2); ctx.fill();
  }
  // fish on the line during a fight
  if (fight) {
    const fx = target.x - 6;
    const fy = target.y + 26 + Math.sin(t * 6) * 3;
    drawFish(ctx, fight.species, fx, fy, 58, { shiny: fight.fish.shiny, flip: true });
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.ellipse(fx, target.y + 6, 26 + Math.sin(t * 8) * 4, 7, 0, 0, Math.PI * 2); ctx.stroke();
  }
  // power meter while charging
  if (charging) {
    const pw = view.power01;
    panel(ctx, ax - 70, ay - 190, 190, 34);
    text(ctx, 'POWER', ax - 58, ay - 173, { size: 13, color: '#bfe3ea' });
    ctx.fillStyle = '#274b5c';
    rr(ctx, ax + 4, ay - 181, 104, 14, 7); ctx.fill();
    ctx.fillStyle = pw > 0.85 ? '#ff7b54' : '#ffd166';
    rr(ctx, ax + 4, ay - 181, 104 * pw, 14, 7); ctx.fill();
  }
}

function drawParticles(ctx, view) {
  for (const p of view.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawHud(ctx, view) {
  const { state, spot } = view;
  panel(ctx, 12, 10, 1256, 58, 'rgba(10,24,32,0.78)');
  text(ctx, `Day ${state.day}`, 28, 39, { size: 21, weight: '800' });
  text(ctx, clockLabel(state.minute), 118, 39, { size: 19, color: '#ffe9a8' });
  const weatherIcon = { clear: '☀ Clear', breeze: '🍃 Breeze', cloud: '☁ Cloudy', rain: '🌧 Rain', golden: '🌅 Golden' }[state.weather];
  text(ctx, weatherIcon, 232, 39, { size: 16, color: '#bfe3ea' });
  text(ctx, `💰 ${state.money}`, 392, 39, { size: 19, color: '#ffd166', weight: '800' });
  text(ctx, `🧺 Creel ${state.creel.length} · $${creelValue(state.creel)}`, 520, 39, { size: 17 });
  text(ctx, `🎣 Caught ${state.caught}`, 770, 39, { size: 17 });
  // goal bar
  const goal = dayGoal(state.day);
  const ratio = Math.min(1, state.earnedToday / goal);
  text(ctx, `Goal $${state.earnedToday}/$${goal}`, 920, 28, { size: 14, color: '#bfe3ea' });
  ctx.fillStyle = '#274b5c';
  rr(ctx, 920, 42, 300, 12, 6); ctx.fill();
  ctx.fillStyle = ratio >= 1 ? '#7be495' : '#ffd166';
  rr(ctx, 920, 42, 300 * ratio, 12, 6); ctx.fill();
  text(ctx, spot.name, 28, 92, { size: 17, weight: '800', color: '#ffffff' });
  text(ctx, spot.blurb, 28, 114, { size: 13, color: 'rgba(240,248,250,0.85)', weight: '500' });
}

function drawOrders(ctx, view) {
  const { state } = view;
  panel(ctx, 990, 84, 278, 148);
  text(ctx, '📋 Daily Orders', 1006, 106, { size: 16, weight: '800', color: '#ffe9a8' });
  state.quests.forEach((q, i) => {
    const sp = SPECIES_BY_ID[q.speciesId];
    const y = 134 + i * 34;
    const done = q.done >= q.count;
    text(ctx, `${done ? '✅' : '•'} ${sp.name} ×${q.count}`, 1006, y, { size: 14, color: done ? '#7be495' : '#f4f8f6' });
    text(ctx, q.claimed ? 'claimed' : `${q.done}/${q.count}`, 1252, y, { size: 13, align: 'right', color: '#bfe3ea' });
  });
}

function drawFightPanel(ctx, view) {
  const { fight } = view;
  if (!fight) return;
  panel(ctx, 330, 648, 620, 132);
  const sp = fight.species;
  text(ctx, `${sp.name} · ${fight.fish.weightKg.toFixed(2)} kg${fight.fish.shiny ? ' ✨ SHINY' : ''}`, 350, 672, { size: 17, weight: '800', color: '#ffe9a8' });
  text(ctx, fight.surging ? '⚠ SURGING — ease off!' : 'Hold SPACE / mouse to reel', 930, 672, { size: 14, align: 'right', color: fight.surging ? '#ff9f68' : '#bfe3ea' });
  // tension bar with zones
  const bx = 350, bw = 580, by = 694;
  ctx.fillStyle = '#3d7a52'; rr(ctx, bx, by, bw * 0.45, 16, 8); ctx.fill();
  ctx.fillStyle = '#c9a13b'; rr(ctx, bx + bw * 0.45, by, bw * 0.3, 16, 0); ctx.fill();
  ctx.fillStyle = '#c0392b'; rr(ctx, bx + bw * 0.75, by, bw * 0.25, 16, 8); ctx.fill();
  const tx = bx + Math.min(1.15, fight.tension) / 1.15 * bw;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(tx, by - 6); ctx.lineTo(tx - 6, by - 16); ctx.lineTo(tx + 6, by - 16); ctx.closePath(); ctx.fill();
  text(ctx, 'TENSION', bx, by + 30, { size: 12, color: '#bfe3ea' });
  // stamina + distance
  text(ctx, 'STAMINA', bx + 200, by + 30, { size: 12, color: '#bfe3ea' });
  ctx.fillStyle = '#274b5c'; rr(ctx, bx + 268, by + 24, 150, 10, 5); ctx.fill();
  ctx.fillStyle = '#7be495'; rr(ctx, bx + 268, by + 24, 150 * Math.max(0, fight.stamina / fight.maxStamina), 10, 5); ctx.fill();
  text(ctx, `DIST ${Math.max(0, fight.distance).toFixed(1)}m`, bx + 440, by + 30, { size: 13, color: '#ffe9a8' });
  text(ctx, 'Slack line loses the fish · red zone snaps it', bx, by + 58, { size: 12, color: 'rgba(240,248,250,0.75)', weight: '500' });
}

function drawCatchCard(ctx, view) {
  const { lastCatch } = view;
  if (!lastCatch) return;
  const { fish, isRecord, isNew } = lastCatch;
  const sp = SPECIES_BY_ID[fish.speciesId];
  panel(ctx, 700, 250, 520, 300, 'rgba(10,24,32,0.9)');
  text(ctx, isNew ? '🎉 NEW SPECIES!' : '🎣 CAUGHT!', 726, 282, { size: 24, weight: '900', color: '#ffd166' });
  drawFish(ctx, sp, 900, 356, 150, { shiny: fish.shiny });
  text(ctx, sp.name, 726, 428, { size: 22, weight: '800' });
  text(ctx, `${RARITY_NAMES[sp.rarity - 1]} · ${fish.weightKg.toFixed(2)} kg · ${fish.lengthCm.toFixed(0)} cm`, 726, 456, { size: 15, color: '#bfe3ea' });
  text(ctx, `Worth $${fishPrice(fish)}${fish.shiny ? ' · ✨ SHINY ×4' : ''}${fish.trophy ? ' · 🏆 TROPHY +25%' : ''}`, 726, 482, { size: 16, color: '#7be495', weight: '700' });
  if (isRecord) text(ctx, '🏆 NEW PERSONAL RECORD!', 726, 510, { size: 16, color: '#ffd166', weight: '800' });
  // logbook strip
  text(ctx, `Logbook: ${Object.keys(view.state.logbook).length}/28 species`, 726, 534, { size: 13, color: 'rgba(240,248,250,0.8)' });
}

function drawShop(ctx, view) {
  const { state } = view;
  panel(ctx, 190, 120, 900, 560, 'rgba(10,24,32,0.93)');
  text(ctx, '🏪 Tackle Shop', 222, 158, { size: 26, weight: '900', color: '#ffd166' });
  text(ctx, `💰 ${state.money}`, 1058, 158, { size: 20, align: 'right', color: '#ffd166', weight: '800' });
  text(ctx, `Sell creel (${state.creel.length} fish) → $${creelValue(state.creel)}  [S]`, 222, 192, { size: 16, color: '#7be495' });
  GEAR_LINES.forEach((line, i) => {
    const y = 238 + i * 62;
    const tier = state.gear[line.id];
    const next = line.tiers[tier + 1];
    text(ctx, `${line.icon} ${line.name}: ${line.tiers[tier].name}`, 222, y, { size: 17, weight: '700' });
    for (let p = 0; p < 4; p++) {
      ctx.fillStyle = p <= tier ? '#ffd166' : '#274b5c';
      ctx.beginPath(); ctx.arc(560 + p * 22, y, 7, 0, Math.PI * 2); ctx.fill();
    }
    text(ctx, next ? `→ ${next.name} · $${next.cost}  [${i + 1}]` : 'MAX', 1058, y, { size: 15, align: 'right', color: next ? '#bfe3ea' : '#7be495' });
  });
  text(ctx, 'Spots: [Q] Willow Pond · [W] Heron River $120 · [E] Mirror Lake $350 · [R] Salt Pier $800', 222, 566, { size: 14, color: '#bfe3ea' });
  const s = view.summary;
  if (s) {
    text(ctx, `Day ${s.day} summary: earned $${s.earned} / goal $${s.goal} ${s.goalMet ? '✅ GOAL MET' : ''} · ${s.speciesKnown}/28 species known`, 222, 600, { size: 15, color: '#ffe9a8' });
  }
  text(ctx, 'Press B or Esc to return to the water', 222, 640, { size: 13, color: 'rgba(240,248,250,0.7)' });
}

function drawLogbook(ctx, view) {
  const { state } = view;
  panel(ctx, 190, 120, 900, 560, 'rgba(10,24,32,0.93)');
  text(ctx, `📖 Logbook — ${Object.keys(state.logbook).length}/28 species`, 222, 158, { size: 24, weight: '900', color: '#ffd166' });
  const all = Object.values(SPECIES_BY_ID);
  all.forEach((sp, i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const x = 222 + col * 218;
    const y = 196 + row * 64;
    const entry = state.logbook[sp.id];
    if (entry) {
      drawFish(ctx, sp, x + 34, y + 14, 44, { shiny: entry.shiny > 0 });
      text(ctx, sp.name, x + 72, y + 6, { size: 13, weight: '700' });
      text(ctx, `×${entry.count} · best ${entry.bestKg.toFixed(2)}kg`, x + 72, y + 26, { size: 12, color: '#bfe3ea' });
    } else {
      drawFish(ctx, sp, x + 34, y + 14, 44, { silhouette: true });
      text(ctx, '???', x + 72, y + 6, { size: 13, color: 'rgba(240,248,250,0.5)' });
      text(ctx, RARITY_NAMES[sp.rarity - 1], x + 72, y + 26, { size: 12, color: 'rgba(240,248,250,0.5)' });
    }
  });
  text(ctx, 'Press L or Esc to close', 222, 640, { size: 13, color: 'rgba(240,248,250,0.7)' });
}

function drawTitle(ctx, view) {
  panel(ctx, 290, 180, 700, 400, 'rgba(10,24,32,0.88)');
  text(ctx, '🎣 TIDE & TIMBER', 640, 250, { size: 44, weight: '900', color: '#ffd166', align: 'center' });
  text(ctx, 'A Fishing Day — 28 species · 4 spots · 20 gear upgrades', 640, 292, { size: 17, color: '#bfe3ea', align: 'center' });
  text(ctx, 'Hold SPACE to charge a cast · tap SPACE on the bite · reel with care', 640, 340, { size: 15, align: 'center' });
  text(ctx, 'Sell your creel, finish daily orders, chase the three legends', 640, 368, { size: 15, align: 'center' });
  text(ctx, '▶ Press ENTER or click to start the day', 640, 430, { size: 20, weight: '800', color: '#7be495', align: 'center' });
  text(ctx, 'B shop · L logbook · H help · M mute', 640, 478, { size: 13, color: 'rgba(240,248,250,0.7)', align: 'center' });
  void view;
}

function drawHelp(ctx) {
  panel(ctx, 290, 150, 700, 470, 'rgba(10,24,32,0.93)');
  text(ctx, 'How to fish', 640, 192, { size: 26, weight: '900', color: '#ffd166', align: 'center' });
  const lines = [
    'Hold SPACE (or mouse) to charge the cast, release to throw.',
    'Longer casts reach deeper water and deeper species.',
    'Watch the bobber: nibbles tease, a sharp dip is the bite.',
    'Tap SPACE inside the hook window — a fast tap stuns the fish.',
    'Hold to reel, release when the fish surges. Keep tension',
    'out of the red zone and never let the line go slack.',
    'Sell the creel at the shop (B), upgrade gear, unlock spots.',
    'Finish daily orders for bonus coins. Day ends at 8 PM.',
    'Keys: 1-5 buy gear in shop · Q/W/E/R travel · L logbook',
    'P pause · M mute · H this help · Esc close panels',
  ];
  lines.forEach((line, i) => text(ctx, line, 640, 240 + i * 32, { size: 15, align: 'center', weight: '500' }));
}

function drawSummary(ctx, view) {
  const s = view.summary;
  if (!s) return;
  panel(ctx, 340, 220, 600, 320, 'rgba(10,24,32,0.92)');
  text(ctx, `🌇 Day ${s.day} complete`, 640, 268, { size: 28, weight: '900', color: '#ffd166', align: 'center' });
  text(ctx, `Earned $${s.earned} of $${s.goal} goal ${s.goalMet ? '✅' : ''}`, 640, 320, { size: 18, align: 'center' });
  text(ctx, `Species known: ${s.speciesKnown}/28 · Money: $${s.money}`, 640, 356, { size: 16, align: 'center', color: '#bfe3ea' });
  text(ctx, 'Press ENTER for the next day', 640, 430, { size: 18, weight: '800', color: '#7be495', align: 'center' });
}

export function draw(ctx, view) {
  ctx.clearRect(0, 0, W, H);
  drawSky(ctx, view);
  drawShore(ctx, view);
  drawWater(ctx, view);
  drawForeground(ctx, view);
  drawAnglerAndLine(ctx, view);
  drawParticles(ctx, view);
  const phase = phaseForMinute(view.state.minute);
  if (PHASE_TINT[phase].dark > 0) {
    ctx.fillStyle = `rgba(6,10,30,${PHASE_TINT[phase].dark})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (view.screen === 'title') {
    drawTitle(ctx, view);
    return;
  }
  drawHud(ctx, view);
  if (view.screen === 'play' || view.screen === 'caught') drawOrders(ctx, view);
  if (view.message) {
    panel(ctx, 390, 76, 500, 40);
    text(ctx, view.message, 640, 96, { size: 16, align: 'center', weight: '700' });
  }
  if (view.fight) drawFightPanel(ctx, view);
  if (view.screen === 'caught') drawCatchCard(ctx, view);
  if (view.screen === 'shop') drawShop(ctx, view);
  if (view.screen === 'logbook') drawLogbook(ctx, view);
  if (view.screen === 'help') drawHelp(ctx);
  if (view.screen === 'summary') drawSummary(ctx, view);
  if (view.screen === 'play' && !view.fight) {
    text(ctx, view.hint ?? '', 640, 772, { size: 15, align: 'center', color: 'rgba(240,248,250,0.9)' });
  }
}
