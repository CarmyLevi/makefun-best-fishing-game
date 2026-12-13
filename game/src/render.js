// Canvas renderer for Tide & Timber. Everything is drawn procedurally: sky,
// water, scenery, the angler, fish bodies from species data, particles and all
// HUD panels. A single draw(view) paints one frame; view.t drives ambient
// motion so screenshots are deterministic at a fixed t.

import { SPECIES_BY_ID, RARITY_NAMES, BOSS_LORE } from './fish-data.js';
import { GEAR_LINES, fishPrice, creelValue, dayGoal } from './economy.js';
import { clockLabel, phaseForMinute, effectiveWeather, activeFront, bossActive, tournamentStanding, aquariumList } from './state.js';
import { BOSS_PHASES } from './minigame.js';

export const W = 1280;
export const H = 800;

const PHASE_TINT = {
  dawn: { sky: 'rgba(255,183,120,0.25)', sunY: 250, dark: 0 },
  day: { sky: 'rgba(255,255,255,0)', sunY: 90, dark: 0 },
  dusk: { sky: 'rgba(255,120,70,0.38)', sunY: 292, dark: 0.1 },
  night: { sky: 'rgba(10,16,60,0.45)', sunY: 110, dark: 0.35 },
};

function isGoldenHour(view) {
  const phase = phaseForMinute(view.state.minute);
  return phase === 'dusk' || phase === 'dawn' || effectiveWeather(view.state) === 'golden';
}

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
  const weather = effectiveWeather(state);
  const grad = ctx.createLinearGradient(0, 0, 0, 330);
  if (weather === 'storm') {
    grad.addColorStop(0, '#2e3748');
    grad.addColorStop(0.6, '#5a4a5e');
    grad.addColorStop(1, '#8a6a6a');
  } else if (phase === 'dusk') {
    grad.addColorStop(0, '#3b3a6e');
    grad.addColorStop(0.45, '#9a4a72');
    grad.addColorStop(0.78, '#e8744a');
    grad.addColorStop(1, '#ffb35c');
  } else if (phase === 'dawn') {
    grad.addColorStop(0, '#5a6aa8');
    grad.addColorStop(0.6, '#e89a7a');
    grad.addColorStop(1, '#ffd9a0');
  } else if (weather === 'fog') {
    grad.addColorStop(0, '#aebfc4');
    grad.addColorStop(1, '#e3ecec');
  } else {
    grad.addColorStop(0, spot.palette.skyTop);
    grad.addColorStop(1, spot.palette.skyBottom);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, 330);
  // sun or moon (at dusk the sun sits centre-frame, sinking between peaks)
  const sunX = phase === 'dusk' ? 620 : 1050;
  const sunY = phase === 'dusk' ? 248 : tint.sunY;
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
  } else if (weather !== 'fog' && weather !== 'storm') {
    const sunR = phase === 'dusk' ? 56 : phase === 'dawn' ? 40 : 30;
    const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, phase === 'dusk' ? 280 : 130);
    glow.addColorStop(0, phase === 'dusk' ? 'rgba(255,180,90,0.95)' : 'rgba(255,243,176,0.95)');
    glow.addColorStop(0.35, phase === 'dusk' ? 'rgba(255,140,80,0.5)' : 'rgba(255,243,176,0.45)');
    glow.addColorStop(1, 'rgba(255,243,176,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 290, sunY - 290, 580, 580);
    ctx.fillStyle = phase === 'dusk' ? '#ffd27a' : spot.palette.sun;
    ctx.beginPath(); ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2); ctx.fill();
    if (phase === 'dusk') {
      ctx.fillStyle = 'rgba(255,120,70,0.55)';
      ctx.beginPath(); ctx.arc(sunX, sunY + 18, sunR, 0, Math.PI); ctx.fill();
    }
  }
  // clouds
  ctx.fillStyle = weather === 'storm' ? 'rgba(52,64,82,0.92)' : weather === 'cloud' || weather === 'rain' ? 'rgba(230,238,244,0.85)' : phase === 'dusk' ? 'rgba(255,180,140,0.75)' : 'rgba(255,255,255,0.8)';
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
  const phase = phaseForMinute(view.state.minute);
  const dusk = phase === 'dusk' || phase === 'night';
  // far mountain layer (snow-kissed ridge at golden hour)
  ctx.fillStyle = dusk ? '#4a4470' : '#9db8cc';
  ctx.beginPath();
  ctx.moveTo(0, 330);
  const peaks = [[0, 268], [140, 196], [260, 252], [420, 168], [560, 244], [720, 188], [880, 256], [1020, 176], [1160, 248], [1280, 210]];
  for (const [px, py] of peaks) ctx.lineTo(px, py);
  ctx.lineTo(W, 330);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = dusk ? 'rgba(255,210,160,0.85)' : 'rgba(255,255,255,0.9)';
  for (const [px, py] of [[140, 196], [420, 168], [1020, 176]]) {
    ctx.beginPath();
    ctx.moveTo(px - 18, py + 20); ctx.lineTo(px, py); ctx.lineTo(px + 18, py + 20);
    ctx.lineTo(px + 6, py + 14); ctx.lineTo(px, py + 22); ctx.lineTo(px - 7, py + 13);
    ctx.closePath(); ctx.fill();
  }
  // near hills
  ctx.fillStyle = dusk ? '#2e3a4a' : p.far;
  ctx.beginPath();
  ctx.moveTo(0, 330);
  for (let x = 0; x <= W; x += 80) ctx.lineTo(x, 292 + Math.sin(x * 0.008 + 2) * 22);
  ctx.lineTo(W, 330);
  ctx.closePath();
  ctx.fill();
  // pine shore silhouettes (two depths)
  for (const layer of [0, 1]) {
    ctx.fillStyle = dusk ? (layer ? '#16242e' : '#22384a') : p.near;
    const n = spot.scenery.trees + 6 + layer * 5;
    for (let i = 0; i < n; i++) {
      const tx = 30 + i * (W / n) + Math.sin(i * 7 + layer * 3) * 12;
      const th = (layer ? 58 : 40) + (i % 3) * 13;
      const base = 330 + layer * 4;
      ctx.beginPath();
      ctx.moveTo(tx, base - th);
      ctx.lineTo(tx - 9, base - th * 0.55); ctx.lineTo(tx - 3, base - th * 0.55);
      ctx.lineTo(tx - 15, base); ctx.lineTo(tx + 15, base);
      ctx.lineTo(tx + 3, base - th * 0.55); ctx.lineTo(tx + 9, base - th * 0.55);
      ctx.closePath();
      ctx.fill();
    }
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
  const phase = phaseForMinute(state.minute);
  const weather = effectiveWeather(state);
  const grad = ctx.createLinearGradient(0, 330, 0, H);
  if (phase === 'dusk') {
    grad.addColorStop(0, '#c96a5a');
    grad.addColorStop(0.25, '#7a5a7e');
    grad.addColorStop(1, '#1c3a54');
  } else if (weather === 'storm') {
    grad.addColorStop(0, '#4a6a7e');
    grad.addColorStop(1, '#142c3e');
  } else if (weather === 'fog') {
    grad.addColorStop(0, '#9db8bc');
    grad.addColorStop(1, '#4a707c');
  } else {
    grad.addColorStop(0, p.waterTop);
    grad.addColorStop(1, p.waterDeep);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 330, W, H - 330);
  // sun reflection path (the golden road to the horizon): broken dashes that
  // widen and scatter as they come toward the viewer
  const pathX = phase === 'dusk' ? 620 : 1050;
  const pathAlpha = phase === 'dusk' ? 0.55 : 0.16;
  if (weather !== 'storm') {
    for (let i = 0; i < 34; i++) {
      const gy = 342 + i * 13;
      const spread = phase === 'dusk' ? 20 + i * 4.6 : 26 + i * 2;
      const fade = pathAlpha * (1 - i / 46);
      ctx.fillStyle = `rgba(255,${phase === 'dusk' ? 195 : 246},${phase === 'dusk' ? 115 : 190},${fade})`;
      const dashes = 2 + (i % 2);
      for (let d = 0; d < dashes; d++) {
        const dw = (spread / dashes) * (0.55 + 0.4 * Math.abs(Math.sin(i * 2.3 + d * 1.9 + t * 1.4)));
        const dx = pathX - spread / 2 + (spread / dashes) * d + Math.sin(t * 2 + i * 1.3 + d * 2.1) * 7;
        ctx.fillRect(dx, gy, dw, phase === 'dusk' ? 4 : 3);
      }
    }
  }
  // storm whitecaps
  if (weather === 'storm') {
    ctx.strokeStyle = 'rgba(230,245,250,0.6)';
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 22; i++) {
      const wx = (i * 173 + t * 90) % (W + 80) - 40;
      const wy = 360 + ((i * 89) % 380);
      ctx.beginPath();
      ctx.moveTo(wx - 18, wy);
      ctx.quadraticCurveTo(wx, wy - 7, wx + 18, wy);
      ctx.stroke();
    }
  }
  // fog banks drifting over the far water
  if (weather === 'fog') {
    for (let i = 0; i < 5; i++) {
      const fx = ((i * 340 + t * 16) % (W + 420)) - 210;
      const fy = 348 + i * 46;
      const fg = ctx.createRadialGradient(fx, fy, 10, fx, fy, 210);
      fg.addColorStop(0, 'rgba(235,242,242,0.5)');
      fg.addColorStop(1, 'rgba(235,242,242,0)');
      ctx.fillStyle = fg;
      ctx.fillRect(fx - 220, fy - 60, 440, 120);
    }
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
  // rain / storm downpour + rain rings on the surface
  if (weather === 'rain' || weather === 'storm') {
    ctx.strokeStyle = 'rgba(200,225,245,0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    const drops = weather === 'storm' ? 150 : 90;
    for (let i = 0; i < drops; i++) {
      const rx = (i * 149 + t * 340) % W;
      const ry = (i * 83 + t * 560) % H;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - (weather === 'storm' ? 9 : 4), ry + 13);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(220,240,250,0.5)';
    ctx.lineWidth = 1.3;
    for (let i = 0; i < 26; i++) {
      const rx = (i * 211 + 40) % W;
      const ry = 350 + ((i * 67) % 400);
      const rad = 3 + ((t * 22 + i * 7) % 15);
      ctx.globalAlpha = Math.max(0, 0.7 - rad / 22);
      ctx.beginPath();
      ctx.ellipse(rx, ry, rad, rad * 0.34, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  // legendary shadow: a huge dark shape cruising under the surface (hidden
  // once the boss is hooked or caught — the real fish replaces the shadow)
  const boss = bossActive(state);
  if (boss && !view.fight && !view.leap && view.screen === 'play') {
    const bx = 640 + Math.sin(t * 0.35) * 260;
    const by = 470 + Math.sin(t * 0.8) * 18;
    drawFish(ctx, SPECIES_BY_ID[boss.speciesId], bx, by, 190, { silhouette: true, flip: Math.cos(t * 0.35) < 0, alpha: 0.5 });
    ctx.strokeStyle = 'rgba(255,209,102,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(bx, by - 46, 90 + Math.sin(t * 2) * 8, 14, 0, 0, Math.PI * 2);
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
  // dock with lanterns (lit at dusk/night, reflections in the water)
  if (spot.scenery.dock) {
    ctx.fillStyle = p.wood;
    ctx.fillRect(120, 612, 300, 16);
    for (let i = 0; i < 6; i++) ctx.fillRect(140 + i * 48, 612, 8, 60);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let i = 0; i < 7; i++) ctx.fillRect(122 + i * 43, 612, 3, 16);
    const phase = phaseForMinute(view.state.minute);
    const lit = phase === 'dusk' || phase === 'night' || phase === 'dawn';
    for (const lx of [150, 280, 405]) {
      ctx.strokeStyle = '#4a3620';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(lx, 612); ctx.lineTo(lx, 566); ctx.stroke();
      if (lit) {
        const flicker = 0.85 + Math.sin(t * 9 + lx) * 0.15;
        const glow = ctx.createRadialGradient(lx, 556, 2, lx, 556, 52);
        glow.addColorStop(0, `rgba(255,200,110,${0.75 * flicker})`);
        glow.addColorStop(1, 'rgba(255,180,80,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(lx - 54, 502, 108, 108);
        ctx.fillStyle = '#ffd98a';
        ctx.beginPath(); ctx.arc(lx, 556, 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(255,200,110,${0.3 * flicker})`;
        for (let rI = 0; rI < 6; rI++) ctx.fillRect(lx - 8 + Math.sin(t * 3 + rI * 2) * 3, 636 + rI * 9, 16 - rI, 2.5);
      } else {
        ctx.fillStyle = '#e8e2cc';
        ctx.beginPath(); ctx.arc(lx, 556, 6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#3a2c18';
      ctx.fillRect(lx - 8, 544, 16, 4);
    }
    if (lit) {
      // fireflies over the reeds
      ctx.fillStyle = 'rgba(255,240,160,0.9)';
      for (let i = 0; i < 14; i++) {
        const fx = 320 + ((i * 67 + Math.sin(t * 0.7 + i * 2.4) * 30) % 260);
        const fy = 540 + ((i * 37) % 90) + Math.cos(t * 1.1 + i) * 6;
        ctx.globalAlpha = 0.35 + 0.6 * Math.abs(Math.sin(t * 1.6 + i * 1.9));
        ctx.beginPath(); ctx.arc(fx, fy, 2.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }
  // boat
  if (spot.scenery.boat) {
    const bx = 1150 + Math.sin(t * 0.7) * 6;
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

// A legendary fish breaching mid-fight: arced body, splash crown, droplet
// spray and expanding rings. view.leap = {speciesId, x, y, size, flip, shiny}.
function drawLeapingFish(ctx, view) {
  const leap = view.leap;
  if (!leap) return;
  const sp = SPECIES_BY_ID[leap.speciesId];
  const { x, y, size } = leap;
  const t = view.t;
  // splash crown + rings at the waterline
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 3; i++) {
    ctx.globalAlpha = 0.75 - i * 0.2;
    ctx.beginPath();
    ctx.ellipse(x, y + size * 0.34, size * (0.42 + i * 0.22) + Math.sin(t * 4 + i) * 4, size * (0.1 + i * 0.05), 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(240,250,255,0.9)';
  for (let i = 0; i < 26; i++) {
    const a = -Math.PI * (0.15 + (i % 9) * 0.09);
    const dist = size * (0.3 + ((i * 37) % 40) / 100);
    const dx = x + Math.cos(a) * dist * (leap.flip ? -1 : 1);
    const dy = y + size * 0.3 + Math.sin(a) * dist * 0.7 - ((i * 53) % 26);
    ctx.beginPath(); ctx.arc(dx, dy, 1.8 + (i % 3), 0, Math.PI * 2); ctx.fill();
  }
  // arced body, nose up
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((leap.flip ? 1 : -1) * 0.62);
  ctx.translate(-x, -y);
  drawFish(ctx, sp, x, y, size, { shiny: leap.shiny, flip: leap.flip });
  ctx.restore();
  // golden spray sparkles for legendaries
  if (sp.rarity === 5) {
    ctx.fillStyle = 'rgba(255,220,130,0.95)';
    for (let i = 0; i < 8; i++) {
      const sx = x - size * 0.4 + i * size * 0.11;
      const sy = y - size * 0.42 - ((i * 29) % 30);
      ctx.beginPath();
      ctx.moveTo(sx, sy - 6); ctx.lineTo(sx + 2.5, sy); ctx.lineTo(sx, sy + 6); ctx.lineTo(sx - 2.5, sy);
      ctx.closePath(); ctx.fill();
    }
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
  // fish on the line during a fight (the leaping boss replaces it mid-breach)
  if (fight && !view.leap) {
    const fx = target.x - 6;
    const fy = target.y + 26 + Math.sin(t * 6) * 3;
    drawFish(ctx, fight.species, fx, fy, fight.boss ? 84 : 58, { shiny: fight.fish.shiny, flip: true });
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
  const weatherIcon = { clear: '☀ Clear', breeze: '🍃 Breeze', cloud: '☁ Cloudy', rain: '🌧 Rain', golden: '🌅 Golden', storm: '⛈ Storm front', fog: '🌫 Fog bank' }[effectiveWeather(state)];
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
  // event chips: tournament rank, legendary shadow, weather front
  const standing = tournamentStanding(state);
  panel(ctx, 12, 128, 300, 34, 'rgba(10,24,32,0.78)');
  text(ctx, `🏆 Weigh-In #${standing.rank} · ${(state.tourneyKg ?? 0).toFixed(1)}kg · prize $${standing.prize}`, 24, 145, { size: 13, color: '#ffe9a8' });
  const boss = bossActive(state);
  const front = activeFront(state);
  if (boss) {
    panel(ctx, 12, 168, 380, 34, 'rgba(80,26,40,0.85)');
    text(ctx, `👁 LEGENDARY SHADOW: ${SPECIES_BY_ID[boss.speciesId].name}!`, 24, 185, { size: 13, weight: '800', color: '#ffd166' });
  } else if (state.boss) {
    panel(ctx, 12, 168, 380, 34, 'rgba(10,24,32,0.7)');
    text(ctx, `👁 Shadow window ${clockLabel(state.boss.startMinute)}–${clockLabel(state.boss.endMinute)} · ${SPECIES_BY_ID[state.boss.speciesId].name}`, 24, 185, { size: 12, color: '#bfe3ea' });
  }
  if (front) {
    panel(ctx, 12, 208, 300, 30, 'rgba(10,24,32,0.7)');
    text(ctx, front.kind === 'storm' ? '⛈ Storm front passing — bites surge' : front.kind === 'fog' ? '🌫 Fog bank — slow, spooky bites' : '🌅 Golden calm — everything feeds', 24, 223, { size: 12, color: '#ffe9a8' });
  }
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
  panel(ctx, 330, fight.boss ? 618 : 648, 620, fight.boss ? 162 : 132, fight.boss ? 'rgba(60,16,34,0.92)' : undefined);
  const sp = fight.species;
  const titleY = fight.boss ? 640 : 672;
  text(ctx, `${fight.boss ? '👁 BOSS · ' : ''}${sp.name} · ${fight.fish.weightKg.toFixed(2)} kg${fight.fish.shiny ? ' ✨ SHINY' : ''}`, 350, titleY, { size: 17, weight: '800', color: '#ffe9a8' });
  text(ctx, fight.surging ? '⚠ SURGING — ease off!' : 'Hold SPACE / mouse to reel', 930, titleY, { size: 14, align: 'right', color: fight.surging ? '#ff9f68' : '#bfe3ea' });
  if (fight.boss) {
    // phase pips + boss stamina (HP) bar
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < fight.phase ? '#ff5d73' : '#4a2c3a';
      ctx.beginPath(); ctx.arc(356 + i * 22, 664, 7, 0, Math.PI * 2); ctx.fill();
    }
    text(ctx, `Phase ${fight.phase}/3 — ${BOSS_PHASES[fight.phase - 1].name}`, 432, 664, { size: 13, weight: '800', color: '#ffb3c0' });
    ctx.fillStyle = '#3a1626'; rr(ctx, 620, 657, 310, 13, 6); ctx.fill();
    ctx.fillStyle = '#ff5d73'; rr(ctx, 620, 657, 310 * Math.max(0, fight.stamina / fight.maxStamina), 13, 6); ctx.fill();
    text(ctx, 'BOSS HP', 930, 682, { size: 11, align: 'right', color: '#ffb3c0' });
  }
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
  panel(ctx, 700, 230, 520, 340, fish.boss ? 'rgba(60,16,34,0.94)' : 'rgba(10,24,32,0.9)');
  text(ctx, fish.boss ? '👁 LEGENDARY SHADOW DEFEATED!' : isNew ? '🎉 NEW SPECIES!' : '🎣 CAUGHT!', 726, 262, { size: 23, weight: '900', color: '#ffd166' });
  drawFish(ctx, sp, 900, 340, 160, { shiny: fish.shiny });
  text(ctx, sp.name, 726, 418, { size: 22, weight: '800' });
  text(ctx, `${RARITY_NAMES[sp.rarity - 1]} · ${fish.weightKg.toFixed(2)} kg · ${fish.lengthCm.toFixed(0)} cm`, 726, 446, { size: 15, color: '#bfe3ea' });
  text(ctx, `Worth $${fishPrice(fish)}${fish.shiny ? ' · ✨ SHINY ×4' : ''}${fish.trophy ? ' · 🏆 TROPHY +25%' : ''}`, 726, 472, { size: 16, color: '#7be495', weight: '700' });
  if (fish.boss) text(ctx, '🏆 Boss trophy added to your Aquarium (A)', 726, 498, { size: 15, color: '#ffb3c0', weight: '800' });
  else if (isRecord) text(ctx, '🏆 NEW PERSONAL RECORD!', 726, 498, { size: 16, color: '#ffd166', weight: '800' });
  if (fish.boss) text(ctx, BOSS_LORE[fish.speciesId] ?? '', 726, 524, { size: 12, color: 'rgba(240,248,250,0.85)', weight: '500' });
  // logbook strip
  text(ctx, `Logbook: ${Object.keys(view.state.logbook).length}/36 species · Boss wins: ${view.state.bossWins ?? 0}`, 726, 548, { size: 13, color: 'rgba(240,248,250,0.8)' });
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
    text(ctx, `Day ${s.day} summary: earned $${s.earned} / goal $${s.goal} ${s.goalMet ? '✅ GOAL MET' : ''} · ${s.speciesKnown}/36 species known`, 222, 600, { size: 15, color: '#ffe9a8' });
  }
  text(ctx, 'Press B or Esc to return to the water', 222, 640, { size: 13, color: 'rgba(240,248,250,0.7)' });
}

function drawLogbook(ctx, view) {
  const { state } = view;
  panel(ctx, 90, 100, 1100, 600, 'rgba(10,24,32,0.93)');
  text(ctx, `📖 Logbook — ${Object.keys(state.logbook).length}/36 species`, 122, 136, { size: 24, weight: '900', color: '#ffd166' });
  const all = Object.values(SPECIES_BY_ID);
  all.forEach((sp, i) => {
    const col = i % 6;
    const row = Math.floor(i / 6);
    const x = 122 + col * 178;
    const y = 168 + row * 78;
    const entry = state.logbook[sp.id];
    if (entry) {
      drawFish(ctx, sp, x + 40, y + 18, 46, { shiny: entry.shiny > 0 });
      text(ctx, sp.name, x + 40, y + 48, { size: 11.5, weight: '700', align: 'center' });
      text(ctx, `×${entry.count} · ${entry.bestKg.toFixed(2)}kg`, x + 40, y + 64, { size: 11, color: '#bfe3ea', align: 'center' });
    } else {
      drawFish(ctx, sp, x + 40, y + 18, 46, { silhouette: true });
      text(ctx, sp.rarity === 5 ? '👁 ???' : '???', x + 40, y + 48, { size: 11.5, color: 'rgba(240,248,250,0.55)', align: 'center' });
      text(ctx, RARITY_NAMES[sp.rarity - 1], x + 40, y + 64, { size: 11, color: 'rgba(240,248,250,0.5)', align: 'center' });
    }
  });
  text(ctx, 'Press L or Esc to close', 222, 640, { size: 13, color: 'rgba(240,248,250,0.7)' });
}

function drawTournamentPanel(ctx, view, x, y, w) {
  const standing = tournamentStanding(view.state);
  panel(ctx, x, y, w, 252, 'rgba(10,24,32,0.92)');
  text(ctx, `🏆 ${standing.name}`, x + 18, y + 26, { size: 17, weight: '900', color: '#ffd166' });
  text(ctx, `Prize $${standing.prize} · heaviest total wins`, x + 18, y + 48, { size: 12, color: '#bfe3ea' });
  standing.rows.forEach((r, i) => {
    const ry = y + 78 + i * 27;
    if (r.you) {
      ctx.fillStyle = 'rgba(255,209,102,0.18)';
      rr(ctx, x + 10, ry - 12, w - 20, 24, 8); ctx.fill();
    }
    text(ctx, `${i + 1}. ${r.name}`, x + 18, ry, { size: 14, weight: r.you ? '800' : '600', color: r.you ? '#ffd166' : '#f4f8f6' });
    text(ctx, `${r.kg.toFixed(1)} kg`, x + w - 18, ry, { size: 14, align: 'right', color: '#bfe3ea' });
  });
  text(ctx, 'Every fish you land counts. Settles at day end.', x + 18, y + 234, { size: 12, color: 'rgba(240,248,250,0.75)' });
}

function drawAquarium(ctx, view) {
  const { state, t } = view;
  panel(ctx, 70, 92, 1140, 616, 'rgba(8,22,34,0.95)');
  text(ctx, `🐠 Aquarium — ${aquariumList(state).length}/12 trophies`, 102, 128, { size: 24, weight: '900', color: '#ffd166' });
  text(ctx, 'Boss catches swim here forever. Press A on a catch to keep it.', 102, 154, { size: 13, color: '#bfe3ea' });
  // tank
  const tank = ctx.createLinearGradient(0, 176, 0, 560);
  tank.addColorStop(0, '#2a7a9e');
  tank.addColorStop(1, '#0e3a56');
  ctx.fillStyle = tank;
  rr(ctx, 102, 176, 700, 384, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(190,230,245,0.6)';
  ctx.lineWidth = 3;
  rr(ctx, 102, 176, 700, 384, 16); ctx.stroke();
  // plants + gravel
  ctx.fillStyle = '#c9b189';
  ctx.beginPath(); ctx.ellipse(452, 556, 350, 16, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#3f9c6a';
  ctx.lineWidth = 4;
  for (let i = 0; i < 9; i++) {
    const px = 150 + i * 72;
    ctx.beginPath();
    ctx.moveTo(px, 552);
    ctx.quadraticCurveTo(px + Math.sin(t * 1.4 + i) * 8, 480, px + Math.sin(t * 1.1 + i * 2) * 12, 430 - (i % 3) * 22);
    ctx.stroke();
  }
  // bubbles
  ctx.fillStyle = 'rgba(220,245,255,0.7)';
  for (let i = 0; i < 18; i++) {
    const bx = 140 + ((i * 97) % 620);
    const by = 540 - ((t * 26 + i * 53) % 340);
    ctx.beginPath(); ctx.arc(bx, by, 2 + (i % 3), 0, Math.PI * 2); ctx.fill();
  }
  const list = aquariumList(state);
  if (!list.length) {
    text(ctx, 'Empty tank — land a legendary shadow boss!', 452, 368, { size: 17, align: 'center', color: '#ffe9a8' });
  }
  list.forEach((item, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const fx = 230 + col * 220 + Math.sin(t * 0.9 + i * 1.7) * 22;
    const fy = 262 + row * 92 + Math.cos(t * 1.2 + i) * 8;
    const flip = Math.sin(t * 0.9 + i * 1.7) < 0;
    drawFish(ctx, item.species, fx, fy, item.species.rarity === 5 ? 92 : 62, { shiny: item.entry.shiny > 0, flip });
    text(ctx, item.species.name, fx, fy + 42, { size: 12, align: 'center', color: '#eaf6fa', weight: '700' });
    text(ctx, `best ${item.entry.bestKg.toFixed(2)} kg`, fx, fy + 58, { size: 11, align: 'center', color: '#bfe3ea' });
  });
  drawTournamentPanel(ctx, view, 830, 176, 348);
  text(ctx, `Logbook ${Object.keys(state.logbook).length}/36 · Boss wins ${state.bossWins ?? 0} · Tourney wins ${state.tourneyWins ?? 0}`, 102, 610, { size: 14, color: '#ffe9a8' });
  text(ctx, 'Press A or Esc to return to the water', 102, 644, { size: 13, color: 'rgba(240,248,250,0.7)' });
}

function drawTitle(ctx, view) {
  panel(ctx, 250, 150, 780, 470, 'rgba(10,24,32,0.88)');
  text(ctx, '🎣 TIDE & TIMBER', 640, 212, { size: 46, weight: '900', color: '#ffd166', align: 'center' });
  text(ctx, '36 species · 5 legends · 4 spots · 20 gear upgrades', 640, 254, { size: 17, color: '#bfe3ea', align: 'center' });
  text(ctx, '👁 Hunt the daily Legendary Shadow — a 3-phase boss fight', 640, 296, { size: 15, align: 'center', color: '#ffb3c0' });
  text(ctx, '🏆 Win the daily Weigh-In tournament vs 5 AI anglers', 640, 324, { size: 15, align: 'center', color: '#ffe9a8' });
  text(ctx, '🐠 Keep boss trophies swimming in your Aquarium · ⛈ ride weather fronts', 640, 352, { size: 15, align: 'center', color: '#bfe3ea' });
  text(ctx, 'Hold SPACE to charge a cast · tap SPACE on the bite · reel with care', 640, 392, { size: 15, align: 'center' });
  text(ctx, '▶ Press ENTER or click to start the day', 640, 452, { size: 20, weight: '800', color: '#7be495', align: 'center' });
  text(ctx, 'B shop · L logbook · A aquarium · H help · M mute', 640, 500, { size: 13, color: 'rgba(240,248,250,0.7)', align: 'center' });
  void view;
}

function drawHelp(ctx) {
  panel(ctx, 250, 120, 780, 540, 'rgba(10,24,32,0.93)');
  text(ctx, 'How to fish', 640, 156, { size: 26, weight: '900', color: '#ffd166', align: 'center' });
  const lines = [
    'Hold SPACE (or mouse) to charge the cast, release to throw.',
    'Longer casts reach deeper water and deeper species.',
    'Watch the bobber: nibbles tease, a sharp dip is the bite.',
    'Tap SPACE inside the hook window — a fast tap stuns the fish.',
    'Hold to reel, release when the fish surges. Keep tension',
    'out of the red zone and never let the line go slack.',
    '👁 A Legendary Shadow stalks one spot daily: hook it in its',
    'window for a 3-phase boss fight (Fury, then Last Stand).',
    '🏆 Every fish adds kg to the daily Weigh-In vs 5 rivals.',
    '⛈ Weather fronts (storm/fog/golden) roll through and bend bites.',
    'Sell the creel at the shop (B), upgrade gear, unlock spots.',
    'Keys: 1-5 buy gear · Q/W/E/R travel · L logbook · A aquarium',
    'P pause · M mute · H this help · Esc close panels',
  ];
  lines.forEach((line, i) => text(ctx, line, 640, 196 + i * 30, { size: 15, align: 'center', weight: '500' }));
}

function drawSummary(ctx, view) {
  const s = view.summary;
  if (!s) return;
  panel(ctx, 340, 220, 600, 320, 'rgba(10,24,32,0.92)');
  text(ctx, `🌇 Day ${s.day} complete`, 640, 268, { size: 28, weight: '900', color: '#ffd166', align: 'center' });
  text(ctx, `Earned $${s.earned} of $${s.goal} goal ${s.goalMet ? '✅' : ''}`, 640, 320, { size: 18, align: 'center' });
  text(ctx, `Species known: ${s.speciesKnown}/36 · Money: $${s.money}`, 640, 356, { size: 16, align: 'center', color: '#bfe3ea' });
  if (s.tourneyRank) text(ctx, `🏆 Weigh-In rank #${s.tourneyRank}${s.tourneyPrize ? ` · +$${s.tourneyPrize} prize!` : ''} · Boss wins: ${s.bossWins ?? 0}`, 640, 388, { size: 15, align: 'center', color: '#ffb3c0' });
  text(ctx, 'Press ENTER for the next day', 640, 430, { size: 18, weight: '800', color: '#7be495', align: 'center' });
}

export function draw(ctx, view) {
  ctx.clearRect(0, 0, W, H);
  drawSky(ctx, view);
  drawShore(ctx, view);
  drawWater(ctx, view);
  drawForeground(ctx, view);
  drawAnglerAndLine(ctx, view);
  drawLeapingFish(ctx, view);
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
  if (view.banner) {
    panel(ctx, 340, 120, 600, 52, 'rgba(80,26,40,0.92)');
    text(ctx, view.banner, 640, 146, { size: 20, align: 'center', weight: '900', color: '#ffd166' });
  }
  if (view.fight) drawFightPanel(ctx, view);
  if (view.screen === 'caught') drawCatchCard(ctx, view);
  if (view.screen === 'shop') drawShop(ctx, view);
  if (view.screen === 'logbook') drawLogbook(ctx, view);
  if (view.screen === 'aquarium') drawAquarium(ctx, view);
  if (view.screen === 'help') drawHelp(ctx);
  if (view.screen === 'summary') drawSummary(ctx, view);
  if (view.screen === 'play' && !view.fight) {
    text(ctx, view.hint ?? '', 640, 772, { size: 15, align: 'center', color: 'rgba(240,248,250,0.9)' });
  }
}
