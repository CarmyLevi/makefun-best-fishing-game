// Canvas renderer for Tide & Timber. Everything is drawn procedurally: sky,
// water, scenery, the angler, fish bodies from species data, particles and all
// HUD panels. A single draw(view) paints one frame; view.t drives ambient
// motion so screenshots are deterministic at a fixed t.

import { SPECIES_BY_ID, RARITY_NAMES, BOSS_LORE, GUILDS, guildOf } from './fish-data.js';
import { GEAR_LINES, fishPrice, creelValue, dayGoal, comboLabel, comboTier, comboBonus, nextComboAt, CRAFT_LURES, PART_TYPES, canCraft, craftCostLabel, BOATS, nextBoatCost, marketCreelValue, HOT_DEMAND_MULT } from './economy.js';
import { clockLabel, phaseForMinute, effectiveWeather, activeFront, activeRush, rushMinutesLeft, bossActive, tournamentStanding, aquariumList, skyAt, sunPosition, trophyWall, rivalTaunt, moonForState, moonForecast, albumStats, partsSummary, sonarBands, RARITY_FRAMES, frontForecast, FRONT_KINDS, marketForState, marketPriceFor, boatForState, regattaForDay } from './state.js';
import { BOSS_PHASES, bossEnraged } from './minigame.js';
import { SPOTS, SPOTS_BY_ID } from './spots.js';

export const W = 1280;
export const H = 800;

function isGoldenHour(view) {
  const phase = phaseForMinute(view.state.minute);
  return phase === 'dusk' || phase === 'dawn' || effectiveWeather(view.state) === 'golden';
}

function isNight(view) {
  return phaseForMinute(view.state.minute) === 'night';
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
  // body — a Path2D so patterns clip to the body itself, filled with a
  // vertical gradient (lit back, deep flank) instead of a flat colour
  const body = new Path2D();
  body.moveTo(-len * 0.45, 0);
  body.quadraticCurveTo(-len * 0.1, -hgt * 0.62, len * 0.3, -hgt * 0.4);
  body.quadraticCurveTo(len * 0.52, -hgt * 0.12, len * 0.52, 0);
  body.quadraticCurveTo(len * 0.52, hgt * 0.12, len * 0.3, hgt * 0.4);
  body.quadraticCurveTo(-len * 0.1, hgt * 0.62, -len * 0.45, 0);
  body.closePath();
  if (silhouette) {
    ctx.fillStyle = bodyCol;
  } else {
    const bg = ctx.createLinearGradient(0, -hgt * 0.62, 0, hgt * 0.62);
    bg.addColorStop(0, `hsl(${hue} 60% ${shiny ? 72 : 60}%)`);
    bg.addColorStop(0.45, bodyCol);
    bg.addColorStop(1, `hsl(${hue} 55% ${shiny ? 48 : 34}%)`);
    ctx.fillStyle = bg;
  }
  ctx.fill(body);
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
    ctx.clip(body);
    if (species.body.pattern === 'stripes') {
      ctx.fillStyle = 'rgba(15,25,35,0.42)';
      for (let i = 0; i < 4; i++) ctx.fillRect(-len * 0.3 + i * len * 0.16, -hgt * 0.6, len * 0.055, hgt * 1.2);
    } else if (species.body.pattern === 'spots') {
      ctx.fillStyle = 'rgba(15,25,35,0.45)';
      for (let i = 0; i < 11; i++) {
        ctx.beginPath();
        ctx.arc(-len * 0.35 + (i % 5) * len * 0.16, -hgt * 0.28 + Math.floor(i / 5) * hgt * 0.32, size * 0.04, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (species.body.pattern === 'scales') {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = Math.max(1.2, size * 0.012);
      for (let rI = 0; rI < 4; rI++) {
        for (let cI = 0; cI < 7; cI++) {
          ctx.beginPath();
          ctx.arc(-len * 0.34 + cI * len * 0.115 + (rI % 2) * len * 0.05, -hgt * 0.34 + rI * hgt * 0.22, size * 0.075, 0, Math.PI);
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

// Aurora ribbons: layered translucent sine curtains in green/teal/violet
// with vertical ray striations. Only over the fjord after dark — the spot's
// signature, and the cover's instant break from every dusk-lantern scene.
function drawAurora(ctx, view, strength = 1) {
  const { t } = view;
  const ribbons = [
    { baseY: 84, amp: 28, thick: 64, col: '110,242,192', alpha: 0.5, speed: 0.22, phase: 0 },
    { baseY: 132, amp: 36, thick: 84, col: '84,210,240', alpha: 0.38, speed: 0.16, phase: 2.1 },
    { baseY: 52, amp: 20, thick: 42, col: '168,140,250', alpha: 0.3, speed: 0.3, phase: 4.2 },
  ];
  for (const r of ribbons) {
    ctx.beginPath();
    for (let x = -20; x <= W + 20; x += 16) {
      const y = r.baseY + Math.sin(x * 0.006 + t * r.speed + r.phase) * r.amp + Math.sin(x * 0.017 - t * r.speed * 0.7) * 8;
      if (x === -20) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let x = W + 20; x >= -20; x -= 16) {
      const y = r.baseY + r.thick + Math.sin(x * 0.006 + t * r.speed + r.phase) * r.amp + Math.sin(x * 0.017 - t * r.speed * 0.7) * 8;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    const g = ctx.createLinearGradient(0, r.baseY - 10, 0, r.baseY + r.thick + 30);
    g.addColorStop(0, `rgba(${r.col},0)`);
    g.addColorStop(0.35, `rgba(${r.col},${r.alpha * strength})`);
    g.addColorStop(1, `rgba(${r.col},0)`);
    ctx.fillStyle = g;
    ctx.fill();
    // ray striations hanging from the ribbon's lower edge
    ctx.strokeStyle = `rgba(${r.col},${0.16 * strength})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 10; x < W; x += 26) {
      const y = r.baseY + r.thick * 0.6 + Math.sin(x * 0.006 + t * r.speed + r.phase) * r.amp;
      ctx.moveTo(x, y);
      ctx.lineTo(x + 3, y + 26 + 10 * Math.sin(x * 0.05 + t));
    }
    ctx.stroke();
  }
}

function drawSky(ctx, view) {
  const { spot, state, t } = view;
  const phase = phaseForMinute(state.minute);
  const weather = effectiveWeather(state);
  const sky = skyAt(state.minute);
  const sun = sunPosition(state.minute);
  // v6 front kinds share the old weather looks: stormsurge darkens like a
  // storm, squall/rainfront grey the clouds, fogbank is fog, heatwave and
  // goldencalm blaze brighter than a plain clear day
  const stormy = weather === 'storm' || weather === 'stormsurge';
  const foggy = weather === 'fog' || weather === 'fogbank';
  const blazing = weather === 'heatwave' || weather === 'goldencalm';
  const grad = ctx.createLinearGradient(0, 0, 0, 330);
  if (stormy) {
    grad.addColorStop(0, '#2e3748');
    grad.addColorStop(0.6, '#5a4a5e');
    grad.addColorStop(1, '#8a6a6a');
  } else if (foggy) {
    grad.addColorStop(0, '#aebfc4');
    grad.addColorStop(1, '#e3ecec');
  } else if (blazing && phase !== 'night') {
    grad.addColorStop(0, '#1fa8e8');
    grad.addColorStop(0.7, '#bdf0e8');
    grad.addColorStop(1, '#fff3c8');
  } else if (spot.scenery.aurora && (phase === 'night' || phase === 'dusk')) {
    grad.addColorStop(0, '#060f2a');
    grad.addColorStop(0.55, '#0d2a4a');
    grad.addColorStop(1, '#1d5a6e');
  } else {
    grad.addColorStop(0, sky.top);
    grad.addColorStop(0.72, sky.horizon);
    grad.addColorStop(1, sky.horizon);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, 330);
  const night = phase === 'night';
  // stars fade in with darkness
  if (sky.dark > 0.08 && !stormy) {
    ctx.fillStyle = `rgba(255,255,255,${Math.min(0.9, sky.dark * 2.4)})`;
    for (let i = 0; i < 70; i++) {
      const sx = (i * 173 + 41) % W;
      const sy = (i * 67 + 13) % 210;
      const tw = 1 + ((i * 7) % 3 === 0 ? 1 : 0);
      ctx.fillRect(sx, sy, tw, tw);
    }
  }
  if (spot.scenery.aurora && (night || phase === 'dusk') && !stormy) {
    drawAurora(ctx, view, night ? 1 : 0.55);
  }
  if (night) {
    // tonight's moon phase, high over the fjord: the lit disc is masked by a
    // shadow circle whose offset follows the 8-phase cycle, so a crescent
    // night genuinely looks different from a full-moon night
    const moon = moonForState(state);
    const mx = 880;
    const my = 92;
    const halo = ctx.createRadialGradient(mx, my, 10, mx, my, 150);
    halo.addColorStop(0, `rgba(230,242,255,${0.18 + moon.illumination * 0.4})`);
    halo.addColorStop(1, 'rgba(230,242,255,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(mx - 160, my - 160, 320, 320);
    ctx.save();
    ctx.beginPath(); ctx.arc(mx, my, 34, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#2a3a5e';
    ctx.fillRect(mx - 34, my - 34, 68, 68);
    ctx.fillStyle = '#f4f6e8';
    ctx.beginPath(); ctx.arc(mx, my, 34, 0, Math.PI * 2); ctx.fill();
    // shadow disc: centred at new moon, sliding fully off-disc by full moon
    // (left for waxing phases so the lit crescent grows from the right)
    const waxing = moon.index <= 4;
    const slide = moon.illumination * 72 * (waxing ? -1 : 1);
    ctx.fillStyle = '#16244a';
    ctx.beginPath(); ctx.arc(mx + slide, my, 31, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(190,200,190,0.45)';
    ctx.beginPath(); ctx.arc(mx - 10, my + 6, 7, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(mx + 12, my - 9, 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(230,242,255,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(mx, my, 34, 0, Math.PI * 2); ctx.stroke();
  } else if (!foggy && !stormy) {
    // the sun rides its arc across the day; low sun = big warm disc, and a
    // heatwave/golden-calm front makes it blaze bigger still
    const low = sun.elevation < 0.35;
    const sunR = (low ? 52 : 30) * (blazing ? 1.35 : 1);
    const glow = ctx.createRadialGradient(sun.x, sun.y, 8, sun.x, sun.y, low ? 270 : 130);
    glow.addColorStop(0, low ? 'rgba(255,180,90,0.95)' : 'rgba(255,243,176,0.95)');
    glow.addColorStop(0.35, low ? 'rgba(255,140,80,0.5)' : 'rgba(255,243,176,0.45)');
    glow.addColorStop(1, 'rgba(255,243,176,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sun.x - 290, sun.y - 290, 580, 580);
    ctx.fillStyle = low ? '#ffd27a' : spot.palette.sun;
    ctx.beginPath(); ctx.arc(sun.x, sun.y, sunR, 0, Math.PI * 2); ctx.fill();
    if (low) {
      ctx.fillStyle = 'rgba(255,120,70,0.5)';
      ctx.beginPath(); ctx.arc(sun.x, sun.y + 16, sunR, 0, Math.PI); ctx.fill();
    }
  }
  // clouds
  ctx.fillStyle = stormy ? 'rgba(52,64,82,0.92)' : weather === 'cloud' || weather === 'rain' || weather === 'squall' || weather === 'rainfront' ? 'rgba(210,224,236,0.9)' : night ? 'rgba(40,60,90,0.55)' : phase === 'dusk' ? 'rgba(255,180,140,0.75)' : 'rgba(255,255,255,0.8)';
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
  if (!night) {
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
}

function drawShore(ctx, view) {
  const { spot, t } = view;
  const p = spot.palette;
  const phase = phaseForMinute(view.state.minute);
  const dusk = phase === 'dusk' || phase === 'night';
  // glacier wall at the fjord: a pale blue ice face with crevasse streaks,
  // calving chunks at the waterline — the fjord's landmark
  if (spot.scenery.glacier) {
    const gg = ctx.createLinearGradient(0, 150, 0, 335);
    gg.addColorStop(0, '#dff2fb');
    gg.addColorStop(0.6, '#9fd0e8');
    gg.addColorStop(1, '#5e9cc4');
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.moveTo(760, 335);
    ctx.lineTo(820, 210);
    ctx.lineTo(900, 168);
    ctx.lineTo(1010, 196);
    ctx.lineTo(1090, 158);
    ctx.lineTo(1190, 205);
    ctx.lineTo(1280, 190);
    ctx.lineTo(1280, 335);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(70,130,170,0.55)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 7; i++) {
      const gx = 850 + i * 58;
      ctx.beginPath();
      ctx.moveTo(gx, 205 + (i % 3) * 18);
      ctx.lineTo(gx - 12, 300);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.ellipse(900, 172, 46, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(1090, 162, 52, 11, 0, 0, Math.PI * 2); ctx.fill();
  }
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
  const stormy = weather === 'storm' || weather === 'stormsurge';
  const foggy = weather === 'fog' || weather === 'fogbank';
  const grad = ctx.createLinearGradient(0, 330, 0, H);
  if (spot.scenery.aurora && phase === 'night' && !stormy) {
    grad.addColorStop(0, '#14506e');
    grad.addColorStop(0.3, '#0d3a58');
    grad.addColorStop(1, '#04182e');
  } else if (stormy) {
    grad.addColorStop(0, '#4a6a7e');
    grad.addColorStop(1, '#142c3e');
  } else if (phase === 'dusk') {
    grad.addColorStop(0, '#c96a5a');
    grad.addColorStop(0.25, '#7a5a7e');
    grad.addColorStop(1, '#1c3a54');
  } else if (phase === 'night') {
    grad.addColorStop(0, '#1c4a66');
    grad.addColorStop(1, '#081e33');
  } else if (foggy) {
    grad.addColorStop(0, '#9db8bc');
    grad.addColorStop(1, '#4a707c');
  } else {
    grad.addColorStop(0, p.waterTop);
    grad.addColorStop(1, p.waterDeep);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 330, W, H - 330);
  // aurora shimmer on the fjord water: green/teal/violet light pooling
  if (spot.scenery.aurora && phase === 'night' && weather !== 'storm') {
    const pools = [
      { x: 300, col: '110,242,192' },
      { x: 640, col: '84,210,240' },
      { x: 980, col: '168,140,250' },
    ];
    for (const pool of pools) {
      for (let i = 0; i < 16; i++) {
        const gy = 348 + i * 24;
        const spread = 60 + i * 9;
        const fade = 0.16 * (1 - i / 22) * (0.7 + 0.3 * Math.sin(t * 1.3 + i));
        ctx.fillStyle = `rgba(${pool.col},${fade})`;
        const dw = spread * (0.4 + 0.35 * Math.abs(Math.sin(i * 2.1 + t * 1.1)));
        ctx.fillRect(pool.x - dw / 2 + Math.sin(t * 1.6 + i * 1.4) * 12, gy, dw, 3.5);
      }
    }
  }
  // sun/moon reflection path: broken dashes widening toward the viewer,
  // tracking the sun's arc by day and the moon's column at night
  const sun = sunPosition(state.minute);
  const pathX = phase === 'night' ? 880 : sun.x;
  const lowSun = sun.elevation < 0.35 && phase !== 'night';
  const pathAlpha = phase === 'night' ? 0.4 : lowSun ? 0.55 : 0.16;
  if (weather !== 'storm') {
    for (let i = 0; i < 34; i++) {
      const gy = 342 + i * 13;
      const spread = lowSun || phase === 'night' ? 20 + i * 4.6 : 26 + i * 2;
      const fade = pathAlpha * (1 - i / 46);
      ctx.fillStyle = phase === 'night'
        ? `rgba(220,238,255,${fade})`
        : `rgba(255,${lowSun ? 195 : 246},${lowSun ? 115 : 190},${fade})`;
      const dashes = 2 + (i % 2);
      for (let d = 0; d < dashes; d++) {
        const dw = (spread / dashes) * (0.55 + 0.4 * Math.abs(Math.sin(i * 2.3 + d * 1.9 + t * 1.4)));
        const dx = pathX - spread / 2 + (spread / dashes) * d + Math.sin(t * 2 + i * 1.3 + d * 2.1) * 7;
        ctx.fillRect(dx, gy, dw, lowSun || phase === 'night' ? 4 : 3);
      }
    }
  }
  // drifting ice floes at the fjord
  if (spot.scenery.ice) {
    for (let i = 0; i < 9; i++) {
      const fx = ((i * 211 + t * (5 + i % 3)) % (W + 160)) - 80;
      const fy = 368 + ((i * 83) % 330);
      const fw = 34 + (i % 4) * 16;
      ctx.fillStyle = 'rgba(226,242,250,0.92)';
      ctx.beginPath();
      ctx.moveTo(fx - fw, fy);
      ctx.lineTo(fx - fw * 0.4, fy - 7);
      ctx.lineTo(fx + fw * 0.3, fy - 9);
      ctx.lineTo(fx + fw, fy - 2);
      ctx.lineTo(fx + fw * 0.6, fy + 5);
      ctx.lineTo(fx - fw * 0.5, fy + 5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(140,190,220,0.5)';
      ctx.fillRect(fx - fw * 0.5, fy + 2, fw, 2.5);
    }
  }
  // storm whitecaps (a squall whips them up too)
  if (stormy || weather === 'squall') {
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
  if (foggy) {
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
  // rain / storm downpour + rain rings on the surface (squall + rainfront too)
  const raining = weather === 'rain' || stormy || weather === 'squall' || weather === 'rainfront';
  if (raining) {
    ctx.strokeStyle = 'rgba(200,225,245,0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    const drops = stormy || weather === 'squall' ? 150 : 90;
    for (let i = 0; i < drops; i++) {
      const rx = (i * 149 + t * 340) % W;
      const ry = (i * 83 + t * 560) % H;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - (stormy || weather === 'squall' ? 9 : 4), ry + 13);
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

// The incoming front wall (v6): when today's front is covering a neighbouring
// spot and rolls toward yours within the hour, its weather shows on the
// horizon as a curtain — a slate rain wall for squall/stormsurge/rainfront, a
// pale fog bank, or a band of golden haze — so the chase is visible in the
// scene, not just in the forecast panel.
function drawFrontWall(ctx, view) {
  const { state, t } = view;
  if (view.screen !== 'play') return;
  const fc = frontForecast(state);
  if (fc.here) return; // the front is on you; the weather itself is the show
  const incoming = fc.next && fc.next.spotId === state.spotId && fc.next.etaMin <= 75;
  const passing = fc.activeSpotId && fc.activeSpotId !== state.spotId;
  if (!incoming && !passing) return;
  const kind = fc.kind;
  const wallX = incoming ? 900 : 1020;
  const alpha = incoming ? 0.72 : 0.45;
  if (kind === 'squall' || kind === 'stormsurge' || kind === 'rainfront') {
    const g = ctx.createLinearGradient(wallX - 160, 0, W, 0);
    g.addColorStop(0, 'rgba(52,64,82,0)');
    g.addColorStop(1, `rgba(52,64,82,${alpha})`);
    ctx.fillStyle = g;
    ctx.fillRect(wallX - 160, 40, W - wallX + 160, 300);
    ctx.strokeStyle = 'rgba(200,225,245,0.5)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let i = 0; i < 40; i++) {
      const rx = wallX + ((i * 37 + t * 120) % (W - wallX));
      const ry = 90 + ((i * 53 + t * 300) % 240);
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 5, ry + 12);
    }
    ctx.stroke();
    // towering front cloud
    ctx.fillStyle = `rgba(44,56,74,${alpha + 0.2})`;
    ctx.beginPath();
    ctx.ellipse(wallX + 120, 84, 150, 34, 0, 0, Math.PI * 2);
    ctx.ellipse(wallX + 60, 104, 110, 26, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'fogbank') {
    const g = ctx.createLinearGradient(wallX - 200, 0, W, 0);
    g.addColorStop(0, 'rgba(230,240,240,0)');
    g.addColorStop(1, `rgba(230,240,240,${alpha + 0.15})`);
    ctx.fillStyle = g;
    ctx.fillRect(wallX - 200, 120, W - wallX + 200, 220);
  } else {
    // heatwave / goldencalm: a shimmering band of bright haze
    const g = ctx.createLinearGradient(wallX - 200, 0, W, 0);
    g.addColorStop(0, 'rgba(255,240,180,0)');
    g.addColorStop(1, `rgba(255,240,180,${alpha})`);
    ctx.fillStyle = g;
    ctx.fillRect(wallX - 200, 60, W - wallX + 200, 280);
  }
}

// Sunlit Reef scenery (v6): coral gardens on the reef floor and the harbor
// regatta under sail on the horizon — the daylight mirror of the fjord's
// aurora and ice floes.
function drawReefScene(ctx, view) {
  const { spot, t } = view;
  if (!spot.scenery.reef) return;
  // coral gardens: branching staghorn + brain-coral domes along the floor
  const coralCols = ['#ff7a59', '#ff9fb2', '#ffb35c', '#c084fc'];
  for (let i = 0; i < 9; i++) {
    const cx = 470 + i * 92 + Math.sin(i * 3.7) * 14;
    const cy = 762 - (i % 3) * 10;
    ctx.strokeStyle = coralCols[i % 4];
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.sin(t * 0.8 + i) * 2, cy - 26);
    ctx.moveTo(cx, cy - 12);
    ctx.lineTo(cx - 13, cy - 30);
    ctx.moveTo(cx, cy - 16);
    ctx.lineTo(cx + 14, cy - 34);
    ctx.stroke();
    ctx.fillStyle = coralCols[(i + 1) % 4];
    ctx.beginPath();
    ctx.arc(cx + 26, cy - 4, 10, Math.PI, 0);
    ctx.fill();
  }
  ctx.lineCap = 'butt';
  // regatta sails racing the far water, pennants flying
  const sailCols = ['#ffffff', '#ffd166', '#ff7a59', '#7be495'];
  for (let i = 0; i < 4; i++) {
    const bx = 560 + ((i * 210 + t * (9 + i * 2)) % 760);
    const by = 356 + (i % 2) * 16;
    const bob = Math.sin(t * 1.6 + i * 2) * 2;
    ctx.fillStyle = '#5e4630';
    ctx.beginPath();
    ctx.moveTo(bx - 16, by + bob);
    ctx.lineTo(bx + 16, by + bob);
    ctx.lineTo(bx + 9, by + 6 + bob);
    ctx.lineTo(bx - 9, by + 6 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#3a2c1e';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(bx, by + bob);
    ctx.lineTo(bx, by - 30 + bob);
    ctx.stroke();
    ctx.fillStyle = sailCols[i];
    ctx.beginPath();
    ctx.moveTo(bx, by - 30 + bob);
    ctx.lineTo(bx, by - 2 + bob);
    ctx.lineTo(bx + 15, by - 3 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff5d73';
    ctx.beginPath();
    ctx.moveTo(bx, by - 30 + bob);
    ctx.lineTo(bx + 9, by - 27 + bob);
    ctx.lineTo(bx, by - 24 + bob);
    ctx.closePath();
    ctx.fill();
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
  const drops = size > 200 ? 52 : 26;
  for (let i = 0; i < drops; i++) {
    const a = -Math.PI * (0.12 + (i % 11) * 0.08);
    const dist = size * (0.3 + ((i * 37) % 48) / 100);
    const dx = x + Math.cos(a) * dist * (leap.flip ? -1 : 1);
    const dy = y + size * 0.3 + Math.sin(a) * dist * 0.7 - ((i * 53) % 34);
    ctx.beginPath(); ctx.arc(dx, dy, 1.8 + (i % 4), 0, Math.PI * 2); ctx.fill();
  }
  // white water column under a giant breach
  if (size > 200) {
    ctx.fillStyle = 'rgba(235,248,255,0.35)';
    ctx.beginPath();
    ctx.moveTo(x - size * 0.16, y + size * 0.36);
    ctx.quadraticCurveTo(x, y - size * 0.1, x + size * 0.16, y + size * 0.36);
    ctx.closePath();
    ctx.fill();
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
  // line — when a boss breaches, the line runs taut to the leaping fish's
  // mouth so the cover reads as one connected fight, not a fish pasted on
  const leap = view.leap;
  const target = leap
    ? { x: leap.x + (leap.flip ? -leap.size * 0.42 : leap.size * 0.42), y: leap.y - leap.size * 0.18 }
    : bobber ?? { x: rodTip.x + 14, y: rodTip.y + 30 };
  ctx.strokeStyle = leap ? 'rgba(255,255,255,0.95)' : 'rgba(240,248,250,0.85)';
  ctx.lineWidth = leap ? 2.2 : 1.6;
  ctx.beginPath();
  ctx.moveTo(rodTip.x, rodTip.y);
  const sag = leap ? 2 : fight ? 6 : 26;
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
  const weatherIcon = { clear: '☀ Clear', breeze: '🍃 Breeze', cloud: '☁ Cloudy', rain: '🌧 Rain', golden: '🌅 Golden', storm: '⛈ Storm front', fog: '🌫 Fog bank', squall: '🌧 Squall Line', heatwave: '☀ Heatwave', stormsurge: '⛈ Storm Surge', fogbank: '🌫 Fog Bank', goldencalm: '🌅 Golden Calm', rainfront: '🌦 Rain Front' }[effectiveWeather(state)];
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
  text(ctx, spot.name, 28, 92, { size: 19, weight: '800', color: '#ffffff' });
  text(ctx, spot.blurb, 28, 114, { size: 13, color: 'rgba(240,248,250,0.85)', weight: '500' });
  // COMBO pill: the hot-streak multiplier, big enough to read at a glance.
  // Tier colour heats up with the streak; the next tier target rides along.
  const streak = state.streak ?? 0;
  const tier = comboTier(streak);
  const tierCols = ['rgba(10,24,32,0.8)', 'rgba(90,60,10,0.9)', 'rgba(130,60,10,0.92)', 'rgba(150,30,20,0.94)', 'rgba(170,20,60,0.95)'];
  panel(ctx, 12, 126, 330, 52, tierCols[tier]);
  text(ctx, `🔥 COMBO ${comboLabel(streak)}`, 26, 145, { size: 24, weight: '900', color: tier > 0 ? '#ffd166' : '#bfe3ea' });
  const nextAt = nextComboAt(streak);
  text(ctx, `STREAK ${streak}${nextAt ? ` · next tier at ${nextAt}` : ' · MAX TIER'}`, 26, 167, { size: 12.5, color: '#ffe9a8', weight: '700' });
  // streak pips
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i < streak ? '#ff9f43' : 'rgba(255,255,255,0.22)';
    ctx.beginPath(); ctx.arc(216 + i * 10, 167, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  // event chips: rush countdown, legendary shadow, weather front
  const rush = activeRush(state);
  let chipY = 186;
  if (rush) {
    panel(ctx, 12, chipY, 380, 36, 'rgba(20,90,50,0.92)');
    text(ctx, `⚡ FEEDING RUSH — ${rushMinutesLeft(state)} min left · bites ×2 speed`, 24, chipY + 18, { size: 13.5, weight: '800', color: '#a8ffc8' });
    chipY += 44;
  } else if (state.rush) {
    panel(ctx, 12, chipY, 380, 32, 'rgba(10,24,32,0.7)');
    text(ctx, `⚡ Feeding Rush ${clockLabel(state.rush.startMinute)}–${clockLabel(state.rush.endMinute)}`, 24, chipY + 16, { size: 12.5, color: '#bfe3ea' });
    chipY += 40;
  }
  const boss = bossActive(state);
  const front = activeFront(state);
  if (boss) {
    panel(ctx, 12, chipY, 400, 36, 'rgba(80,26,40,0.9)');
    text(ctx, `👁 LEGENDARY SHADOW: ${SPECIES_BY_ID[boss.speciesId].name}!`, 24, chipY + 18, { size: 14, weight: '800', color: '#ffd166' });
    chipY += 44;
  } else if (state.boss) {
    panel(ctx, 12, chipY, 400, 32, 'rgba(10,24,32,0.7)');
    text(ctx, `👁 Shadow ${clockLabel(state.boss.startMinute)}–${clockLabel(state.boss.endMinute)} · ${SPECIES_BY_ID[state.boss.speciesId].name}`, 24, chipY + 16, { size: 12.5, color: '#bfe3ea' });
    chipY += 40;
  }
  if (front) {
    panel(ctx, 12, chipY, 380, 32, 'rgba(10,24,32,0.7)');
    const frontInfo = FRONT_KINDS[front.kind];
    text(ctx, frontInfo ? `${frontInfo.icon} ${frontInfo.name} HERE — favoured fish 2.1×` : front.kind === 'storm' ? '⛈ Storm front — bites surge' : front.kind === 'fog' ? '🌫 Fog bank — slow, spooky bites' : '🌅 Golden calm — everything feeds', 24, chipY + 16, { size: 12.5, color: '#ffe9a8' });
  }
}

// Front track (v6): today's moving front as a road map across the six waters —
// the covered spot lit, the next landfall timed, so the player can chase it.
// Sits where the fjord sonar sits (the sonar keeps the slot at the fjord).
function drawFrontTrack(ctx, view) {
  const { state } = view;
  if (state.spotId === 'fjord') return;
  const fc = frontForecast(state);
  panel(ctx, 12, 306, 380, 128, 'rgba(8,34,52,0.94)');
  text(ctx, `${fc.info.icon} FRONT TRACK`, 26, 326, { size: 14, weight: '900', color: '#a8ecff' });
  text(ctx, fc.here ? `${fc.info.name} · ● ON YOU` : fc.next ? `${fc.info.name} → ${SPOTS_BY_ID[fc.next.spotId].name.split(' ').slice(-1)[0]} ${clockLabel(fc.next.startMinute)}` : 'front has passed', 378, 326, { size: 11.5, weight: '800', align: 'right', color: fc.here ? '#7be495' : '#ffe9a8' });
  // six spot nodes along the track line
  const x0 = 44;
  const x1 = 360;
  ctx.strokeStyle = 'rgba(140,220,240,0.4)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x0, 356);
  ctx.lineTo(x1, 356);
  ctx.stroke();
  fc.legs.forEach((leg, i) => {
    const x = x0 + (i * (x1 - x0)) / (fc.legs.length - 1);
    const isNext = fc.next && fc.next.spotId === leg.spotId;
    ctx.beginPath();
    ctx.arc(x, 356, leg.active ? 10 : 7, 0, Math.PI * 2);
    ctx.fillStyle = leg.active ? '#ffd166' : leg.past ? 'rgba(140,220,240,0.35)' : '#a8ecff';
    ctx.fill();
    if (isNext) {
      ctx.strokeStyle = '#7be495';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(x, 356, 12, 0, Math.PI * 2);
      ctx.stroke();
    }
    text(ctx, SPOTS_BY_ID[leg.spotId].name.split(' ').slice(-1)[0], x, 378, { size: 10.5, weight: '800', align: 'center', color: leg.active ? '#ffd166' : '#cfeef8' });
    text(ctx, clockLabel(leg.startMinute).replace(' ', ''), x, 392, { size: 9.5, align: 'center', color: 'rgba(200,230,245,0.8)' });
  });
  text(ctx, fc.info.blurb, 26, 414, { size: 11.5, weight: '700', color: '#ffe9a8' });
  text(ctx, 'Travel with the front: its hunters bite 2.1× under it', 26, 428, { size: 10.5, color: 'rgba(220,240,250,0.8)' });
}

// Harbor market strip (v6): today's hot-demand species, what your creel
// fetches at the stall vs the tackle shop, and your boat + regatta status.
function drawMarketStrip(ctx, view) {
  const { state } = view;
  const market = marketForState(state);
  const hot = SPECIES_BY_ID[market.hotSpeciesId];
  const boat = boatForState(state);
  panel(ctx, 972, 572, 296, 118, 'rgba(36,24,8,0.94)');
  text(ctx, '⚖ HARBOR MARKET [N]', 988, 592, { size: 14, weight: '900', color: '#ffd166' });
  text(ctx, `🔥 HOT: ${hot.name} ×${HOT_DEMAND_MULT}`, 988, 614, { size: 13, weight: '800', color: '#ff9f68' });
  const marketVal = marketCreelValue(state.creel, market);
  const baseVal = creelValue(state.creel);
  text(ctx, `Creel at stall $${marketVal} (shop $${baseVal})`, 988, 634, { size: 12, color: '#f4f8f6' });
  text(ctx, state.auction ? `🔨 Auction: bid $${state.auction.bid} — push it in [N]` : 'Auction your best fish in [N]', 988, 652, { size: 11.5, weight: '700', color: '#7be495' });
  text(ctx, `${boat.icon} ${boat.name} · ${state.regattaDone ? `Regatta #${state.regattaResult.rank} (+$${state.regattaResult.prize})` : 'Regatta today [G]'}`, 988, 672, { size: 11.5, color: '#bfe3ea' });
}

// Moon dial (v5): tonight's phase as a ring of 8 phase pips with the current
// one lit, the phase name, the rotation crew feeding now, and tonight's
// favoured species — the whole day/night rotation system in one glance.
function drawMoonDial(ctx, view) {
  const { state } = view;
  const fc = moonForecast(state);
  const moon = fc.moon;
  panel(ctx, 440, 76, 400, 86, 'rgba(16,20,52,0.9)');
  text(ctx, `${moon.icon} MOON DIAL`, 456, 94, { size: 15, weight: '900', color: '#dbe7ff' });
  text(ctx, moon.name, 824, 94, { size: 15, weight: '900', align: 'right', color: '#f4f6e8' });
  // 8 phase pips in a ring arc
  for (let i = 0; i < 8; i++) {
    const px = 468 + i * 34;
    const py = 118;
    const lit = i === moon.index;
    ctx.beginPath(); ctx.arc(px, py, lit ? 11 : 8, 0, Math.PI * 2);
    ctx.fillStyle = lit ? '#f4f6e8' : 'rgba(180,200,240,0.25)';
    ctx.fill();
    if (lit) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(px, py, 13.5, 0, Math.PI * 2); ctx.stroke();
    }
    // phase shadow sliver on each pip: centred at new moon, off-disc at full
    const illum = [0.04, 0.22, 0.5, 0.78, 1, 0.78, 0.5, 0.22][i];
    ctx.save();
    ctx.beginPath(); ctx.arc(px, py, lit ? 11 : 8, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = 'rgba(16,20,52,0.9)';
    ctx.beginPath(); ctx.arc(px + (i <= 4 ? -1 : 1) * illum * 22, py, (lit ? 11 : 8) * 0.95, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  text(ctx, `${fc.crew.icon} ${fc.crew.name} feeding · Night Owls ×${fc.nightBoost.toFixed(2)}`, 456, 140, { size: 12.5, weight: '700', color: '#a8c8ff' });
  const fav = fc.favoured.length ? fc.favoured.map((s) => s.name).join(' · ') : 'no moon species unlocked yet';
  text(ctx, `Tonight favours: ${fav}`, 456, 154, { size: 11.5, color: 'rgba(219,231,255,0.85)' });
}

// Crafting bench strip (v5): parts wallet + equipped lure + next craftable
// tier, pinned under the combo pill so the bench is always one glance away.
function drawBenchStrip(ctx, view) {
  const { state } = view;
  const parts = partsSummary(state);
  panel(ctx, 12, 442, 380, 104, 'rgba(34,22,10,0.92)');
  text(ctx, '🔨 TACKLE BENCH [C]', 26, 460, { size: 15, weight: '900', color: '#ffcf8a' });
  const equipped = CRAFT_LURES.find((l) => l.tier === (state.equippedLure ?? 0));
  text(ctx, equipped ? `${equipped.icon} ${equipped.name} equipped · bites ×${equipped.biteRate}` : 'No crafted lure — craft one!', 26, 480, { size: 13, weight: '700', color: '#ffe9a8' });
  PART_TYPES.forEach((p, i) => {
    const px = 26 + i * 92;
    text(ctx, `${p.icon} ${parts[p.id] ?? 0}`, px, 502, { size: 14, weight: '800', color: '#f4f8f6' });
    text(ctx, p.name.split(' ')[0], px, 516, { size: 10, color: 'rgba(240,248,250,0.7)' });
  });
  const next = CRAFT_LURES.find((l) => !(state.craftedLures ?? []).includes(l.tier));
  if (next) {
    const ready = canCraft(parts, next.tier);
    text(ctx, ready ? `✦ ${next.name} READY to craft!` : `Next: ${next.name} (${craftCostLabel(next.tier)})`, 26, 534, { size: 11.5, weight: '700', color: ready ? '#7be495' : '#bfe3ea' });
  } else {
    text(ctx, '✦ All 3 lure tiers crafted!', 26, 534, { size: 11.5, weight: '700', color: '#7be495' });
  }
}

// Album strip (v5): completion ring + the six most recent cards as mini
// rarity-framed thumbnails under the daily orders.
function drawAlbumStrip(ctx, view) {
  const { state } = view;
  const album = albumStats(state);
  panel(ctx, 972, 436, 296, 128, 'rgba(24,14,40,0.92)');
  text(ctx, `🃏 FISH-CARD ALBUM [V] · ${album.pct}%`, 988, 456, { size: 14, weight: '900', color: '#d8b8ff' });
  // completion bar
  ctx.fillStyle = '#3a2a5e';
  rr(ctx, 988, 468, 264, 10, 5); ctx.fill();
  ctx.fillStyle = '#b07fe8';
  rr(ctx, 988, 468, 264 * (album.pct / 100), 10, 5); ctx.fill();
  text(ctx, `${album.known}/${album.total} cards · ✨${album.shinies} shinies${album.newCount ? ` · ${album.newCount} NEW!` : ''}`, 988, 492, { size: 11.5, color: '#e6dcff' });
  const recent = album.cards.filter((c) => c.entry).slice(-6);
  recent.forEach((c, i) => {
    const cx = 988 + i * 45;
    rr(ctx, cx, 504, 40, 48, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fill();
    ctx.strokeStyle = c.frame;
    ctx.lineWidth = c.species.rarity === 5 ? 2.4 : 1.4;
    ctx.stroke();
    drawFish(ctx, c.species, cx + 20, 524, 26, { shiny: c.entry.shiny > 0 });
    if (c.isNew) text(ctx, 'NEW', cx + 20, 545, { size: 8, weight: '900', align: 'center', color: '#7be495' });
  });
}

// Sonar mini-readout (v5, fjord only): five depth bands with fish blips; the
// band nearest your target depth is highlighted, and a match means the next
// cast at that depth gets the ice-match bonus.
function drawSonar(ctx, view) {
  const { state } = view;
  if (state.spotId !== 'fjord') return;
  const bands = sonarBands(state);
  panel(ctx, 12, 306, 380, 128, 'rgba(6,30,44,0.94)');
  text(ctx, state.ice?.drilled ? `🧊 ICE SONAR · hole ${state.ice.holeDepth.toFixed(1)}m · target ${state.ice.targetDepth.toFixed(1)}m [↑↓]` : '🧊 ICE FISHING — press [I] to drill a hole', 26, 326, { size: 13.5, weight: '900', color: '#a8ecff' });
  bands.forEach((b, i) => {
    const y = 348 + i * 17;
    if (b.active) {
      ctx.fillStyle = 'rgba(110,242,192,0.2)';
      rr(ctx, 20, y - 8, 364, 16, 5); ctx.fill();
    }
    text(ctx, `${b.depth.toFixed(1)}m`, 26, y, { size: 11.5, weight: '800', color: b.active ? '#6ef2c0' : '#7ab8cc' });
    b.blips.forEach((blip, j) => {
      const bx = 84 + j * 96;
      const r = 3 + Math.min(5, blip.strength * 2.4);
      ctx.fillStyle = b.active ? '#6ef2c0' : 'rgba(140,220,240,0.75)';
      ctx.beginPath(); ctx.arc(bx, y, r, 0, Math.PI * 2); ctx.fill();
      text(ctx, SPECIES_BY_ID[blip.speciesId].name.split(' ').slice(-1)[0], bx + 10, y, { size: 10.5, color: '#cfeef8' });
    });
    if (!b.blips.length) text(ctx, '— empty —', 84, y, { size: 10.5, color: 'rgba(160,200,215,0.55)' });
  });
}

// Ice sheet + drilled hole at the fjord (v5): a pale ice platform over the
// near water with a dark hole, auger and bucket when a hole is drilled.
function drawIceHole(ctx, view) {
  const { state, t } = view;
  if (state.spotId !== 'fjord' || view.screen !== 'play') return;
  const hx = 1092;
  const hy = 668;
  // ice platform (bottom-right, clear of the fight panel)
  ctx.fillStyle = 'rgba(226,242,250,0.95)';
  ctx.beginPath();
  ctx.moveTo(962, 700);
  ctx.quadraticCurveTo(1092, 648, 1232, 686);
  ctx.quadraticCurveTo(1252, 710, 1222, 726);
  ctx.lineTo(992, 726);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(140,190,220,0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(1002, 700); ctx.lineTo(1062, 684);
  ctx.moveTo(1132, 692); ctx.lineTo(1192, 704);
  ctx.stroke();
  if (state.ice?.drilled) {
    // dark hole with glowing rim + vertical line down to target depth
    ctx.fillStyle = '#06263e';
    ctx.beginPath(); ctx.ellipse(hx, hy, 34, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#6ef2c0';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(hx, hy, 34, 11, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,248,250,0.9)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(hx, hy - 4);
    ctx.lineTo(hx, hy + 30 + state.ice.targetDepth * 6);
    ctx.stroke();
    // auger leaning by the hole
    ctx.strokeStyle = '#c0392b';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(hx + 52, hy - 34); ctx.lineTo(hx + 40, hy + 6); ctx.stroke();
    ctx.strokeStyle = '#8b93a0';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(hx + 38, hy - 38); ctx.lineTo(hx + 66, hy - 30); ctx.stroke();
    // sonar ping rings
    ctx.strokeStyle = 'rgba(110,242,192,0.5)';
    ctx.lineWidth = 1.6;
    const ping = 12 + ((t * 18) % 30);
    ctx.beginPath(); ctx.ellipse(hx, hy, ping, ping * 0.32, 0, 0, Math.PI * 2); ctx.stroke();
    text(ctx, `🎯 ${state.ice.targetDepth.toFixed(1)}m`, hx, hy - 26, { size: 13, weight: '900', align: 'center', color: '#a8ecff' });
  } else {
    text(ctx, '🧊 press [I] to drill', hx, hy + 4, { size: 13, weight: '800', align: 'center', color: '#2a5a74' });
  }
}

// Compact live Weigh-In leaderboard pinned to the right edge during play:
// your rank and kg in big type, the nearest rivals above and below you.
function drawMiniLeaderboard(ctx, view) {
  const { state } = view;
  const standing = tournamentStanding(state);
  panel(ctx, 972, 84, 296, 208, 'rgba(10,24,32,0.88)');
  text(ctx, `🏆 WEIGH-IN · $${standing.prize}`, 988, 106, { size: 15, weight: '900', color: '#ffd166' });
  standing.rows.forEach((r, i) => {
    const y = 132 + i * 24;
    if (r.you) {
      ctx.fillStyle = 'rgba(255,209,102,0.22)';
      rr(ctx, 982, y - 11, 276, 22, 7); ctx.fill();
    }
    const shortName = r.name.split(' ').length > 2 ? r.name.split(' ')[0] : r.name;
    text(ctx, `${i + 1}. ${r.you ? 'YOU' : shortName}`, 988, y, { size: r.you ? 16 : 13, weight: r.you ? '900' : '600', color: r.you ? '#ffd166' : '#e8f2f4' });
    text(ctx, `${r.kg.toFixed(1)} kg`, 1252, y, { size: r.you ? 16 : 13, weight: r.you ? '900' : '600', align: 'right', color: r.you ? '#ffd166' : '#bfe3ea' });
  });
  text(ctx, `Your rank #${standing.rank} of 6 · settles at day end`, 988, 274, { size: 11.5, color: 'rgba(240,248,250,0.75)' });
}

function drawOrders(ctx, view) {
  const { state } = view;
  panel(ctx, 972, 304, 296, 122);
  text(ctx, '📋 Daily Orders', 988, 324, { size: 15, weight: '800', color: '#ffe9a8' });
  state.quests.forEach((q, i) => {
    const sp = SPECIES_BY_ID[q.speciesId];
    const y = 348 + i * 26;
    const done = q.done >= q.count;
    text(ctx, `${done ? '✅' : '•'} ${sp.name} ×${q.count}`, 988, y, { size: 13.5, color: done ? '#7be495' : '#f4f8f6' });
    text(ctx, q.claimed ? 'claimed' : `${q.done}/${q.count}`, 1252, y, { size: 13, align: 'right', color: '#bfe3ea' });
  });
}

function drawFightPanel(ctx, view) {
  const { fight } = view;
  if (!fight) return;
  panel(ctx, 310, fight.boss ? 612 : 648, 660, fight.boss ? 172 : 132, fight.boss ? 'rgba(60,16,34,0.94)' : undefined);
  const sp = fight.species;
  const titleY = fight.boss ? 638 : 672;
  text(ctx, `${fight.boss ? '👁 BOSS · ' : ''}${sp.name} · ${fight.fish.weightKg.toFixed(2)} kg${fight.fish.shiny ? ' ✨ SHINY' : ''}`, 332, titleY, { size: 20, weight: '900', color: '#ffe9a8' });
  text(ctx, fight.surging ? '⚠ SURGING — ease off!' : 'Hold SPACE / mouse to reel', 950, titleY, { size: 14, align: 'right', color: fight.surging ? '#ff9f68' : '#bfe3ea' });
  if (fight.boss) {
    // phase pips + boss stamina (HP) bar
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < fight.phase ? '#ff5d73' : '#4a2c3a';
      ctx.beginPath(); ctx.arc(340 + i * 24, 664, 8, 0, Math.PI * 2); ctx.fill();
    }
    const enraged = bossEnraged(fight);
    text(ctx, `PHASE ${fight.phase}/3 — ${BOSS_PHASES[fight.phase - 1].name.toUpperCase()}`, 420, 664, { size: 15, weight: '900', color: '#ffb3c0' });
    if (enraged) {
      rr(ctx, 648, 652, 108, 24, 12);
      ctx.fillStyle = '#c0392b';
      ctx.fill();
      text(ctx, '🔥 ENRAGED', 702, 664, { size: 12.5, weight: '900', align: 'center', color: '#ffe9a8' });
    }
    const hpX = enraged ? 768 : 650;
    const hpW = enraged ? 182 : 300;
    ctx.fillStyle = '#3a1626'; rr(ctx, hpX, 656, hpW, 15, 7); ctx.fill();
    ctx.fillStyle = '#ff5d73'; rr(ctx, hpX, 656, hpW * Math.max(0, fight.stamina / fight.maxStamina), 15, 7); ctx.fill();
    text(ctx, 'BOSS HP', 950, 684, { size: 11, align: 'right', color: '#ffb3c0' });
  }
  // tension bar with zones
  const bx = 332, bw = 618, by = 694;
  ctx.fillStyle = '#3d7a52'; rr(ctx, bx, by, bw * 0.45, 16, 8); ctx.fill();
  ctx.fillStyle = '#c9a13b'; rr(ctx, bx + bw * 0.45, by, bw * 0.3, 16, 0); ctx.fill();
  ctx.fillStyle = '#c0392b'; rr(ctx, bx + bw * 0.75, by, bw * 0.25, 16, 8); ctx.fill();
  const tx = bx + Math.min(1.15, fight.tension) / 1.15 * bw;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(tx, by - 6); ctx.lineTo(tx - 6, by - 16); ctx.lineTo(tx + 6, by - 16); ctx.closePath(); ctx.fill();
  text(ctx, 'TENSION', bx, by + 30, { size: 13, weight: '800', color: '#bfe3ea' });
  // stamina + distance
  text(ctx, 'STAMINA', bx + 210, by + 30, { size: 13, weight: '800', color: '#bfe3ea' });
  ctx.fillStyle = '#274b5c'; rr(ctx, bx + 282, by + 24, 150, 10, 5); ctx.fill();
  ctx.fillStyle = '#7be495'; rr(ctx, bx + 282, by + 24, 150 * Math.max(0, fight.stamina / fight.maxStamina), 10, 5); ctx.fill();
  text(ctx, `DIST ${Math.max(0, fight.distance).toFixed(1)}m`, bx + 500, by + 30, { size: 16, weight: '900', color: '#ffe9a8' });
  text(ctx, 'Slack line loses the fish · red zone snaps it', bx, by + 58, { size: 12, color: 'rgba(240,248,250,0.75)', weight: '500' });
}

function drawCatchCard(ctx, view) {
  const { lastCatch } = view;
  if (!lastCatch) return;
  const { fish, isRecord, isNew } = lastCatch;
  const sp = SPECIES_BY_ID[fish.speciesId];
  panel(ctx, 700, 230, 520, 362, fish.boss ? 'rgba(60,16,34,0.94)' : 'rgba(10,24,32,0.9)');
  text(ctx, fish.boss ? '👁 LEGENDARY SHADOW DEFEATED!' : isNew ? '🎉 NEW SPECIES!' : '🎣 CAUGHT!', 726, 262, { size: 23, weight: '900', color: '#ffd166' });
  drawFish(ctx, sp, 900, 340, 160, { shiny: fish.shiny });
  text(ctx, sp.name, 726, 418, { size: 22, weight: '800' });
  text(ctx, `${RARITY_NAMES[sp.rarity - 1]} · ${fish.weightKg.toFixed(2)} kg · ${fish.lengthCm.toFixed(0)} cm`, 726, 446, { size: 15, color: '#bfe3ea' });
  text(ctx, `Worth $${fishPrice(fish)}${fish.shiny ? ' · ✨ SHINY ×4' : ''}${fish.trophy ? ' · 🏆 TROPHY +25%' : ''}`, 726, 472, { size: 17, color: '#7be495', weight: '800' });
  const bonus = comboBonus(fish);
  if (bonus > 0) text(ctx, `🔥 COMBO ${comboLabel(fish.streak ?? 0)} · +$${bonus} streak bonus · streak ${fish.streak}`, 726, 498, { size: 15, color: '#ff9f43', weight: '800' });
  else if (fish.boss) text(ctx, '🏆 Boss trophy added to your Aquarium (A)', 726, 498, { size: 15, color: '#ffb3c0', weight: '800' });
  else if (isRecord) text(ctx, '🏆 NEW PERSONAL RECORD!', 726, 498, { size: 16, color: '#ffd166', weight: '800' });
  if (fish.boss) text(ctx, BOSS_LORE[fish.speciesId] ?? '', 726, 520, { size: 11, color: 'rgba(240,248,250,0.85)', weight: '500' });
  // harbor market value (v6) + parts drop + album strip
  const mPrice = fish.marketPrice ?? marketPriceFor(view.state, fish);
  text(ctx, `⚖ Harbor market today: $${mPrice}${fish.hotDemand ? ' 🔥 HOT DEMAND ×2.4!' : ''} · auction it in [N]`, 726, 540, { size: 13.5, weight: '800', color: fish.hotDemand ? '#ff9f68' : '#ffd166' });
  const album = albumStats(view.state);
  text(ctx, `🃏 Album: ${album.known}/${album.total} cards · ${album.pct}% · Boss wins: ${view.state.bossWins ?? 0} · Best streak: ${view.state.bestStreak ?? 0}`, 726, 560, { size: 13, color: 'rgba(240,248,250,0.8)' });
  const parts = fish.parts ?? {};
  const partBits = PART_TYPES.filter((p) => parts[p.id]).map((p) => `${p.icon}+${parts[p.id]}`).join(' ');
  if (partBits) text(ctx, `🔨 Parts: ${partBits}`, 726, 578, { size: 12.5, weight: '700', color: '#ffcf8a' });
}

function drawShop(ctx, view) {
  const { state } = view;
  panel(ctx, 190, 120, 900, 560, 'rgba(10,24,32,0.93)');
  text(ctx, '🏪 Tackle Shop', 222, 158, { size: 26, weight: '900', color: '#ffd166' });
  text(ctx, `💰 ${state.money}`, 1058, 158, { size: 20, align: 'right', color: '#ffd166', weight: '800' });
  text(ctx, `Sell creel (${state.creel.length} fish) → $${creelValue(state.creel)}  [S] · ⚖ harbor stall pays $${marketCreelValue(state.creel, marketForState(state))} today [N]`, 222, 192, { size: 15, color: '#7be495' });
  const shopParts = partsSummary(state);
  const shopLure = CRAFT_LURES.find((l) => l.tier === (state.equippedLure ?? 0));
  text(ctx, `🔨 Bench [C]: ${shopLure ? `${shopLure.name} equipped` : 'no crafted lure'} · parts 🐚${shopParts.scale} 🪶${shopParts.fin} ✨${shopParts.glow} 🔷${shopParts.prism} · 🃏 Album [V] ${albumStats(state).pct}%`, 222, 216, { size: 13, color: '#ffcf8a' });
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
  // spot cards: six waters with mini scenery swatches, price or ACTIVE tag
  const spotKeys = { pond: 'Q', river: 'W', lake: 'E', pier: 'R', fjord: 'F', reef: 'G' };
  SPOTS.forEach((sp, i) => {
    const cx = 222 + i * 146;
    const cy = 552;
    const owned = state.unlockedSpots.includes(sp.id);
    const active = state.spotId === sp.id;
    rr(ctx, cx, cy, 138, 78, 10);
    ctx.fillStyle = active ? 'rgba(255,209,102,0.2)' : 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.strokeStyle = active ? '#ffd166' : 'rgba(255,255,255,0.2)';
    ctx.lineWidth = active ? 2 : 1.2;
    ctx.stroke();
    const sw = ctx.createLinearGradient(0, cy + 8, 0, cy + 40);
    sw.addColorStop(0, sp.palette.skyTop);
    sw.addColorStop(1, sp.palette.waterDeep);
    ctx.fillStyle = sw;
    rr(ctx, cx + 8, cy + 8, 122, 30, 6); ctx.fill();
    if (sp.scenery.aurora) {
      ctx.strokeStyle = 'rgba(110,242,192,0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx + 12, cy + 20);
      ctx.quadraticCurveTo(cx + 66, cy + 8, cx + 126, cy + 22);
      ctx.stroke();
    }
    if (sp.scenery.reef) {
      ctx.fillStyle = '#ff7a59';
      ctx.beginPath();
      ctx.arc(cx + 34, cy + 30, 7, Math.PI, 0);
      ctx.arc(cx + 92, cy + 31, 5, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(cx + 62, cy + 14);
      ctx.lineTo(cx + 62, cy + 28);
      ctx.lineTo(cx + 74, cy + 27);
      ctx.closePath();
      ctx.fill();
    }
    text(ctx, `[${spotKeys[sp.id]}] ${sp.name}`, cx + 8, cy + 52, { size: 11, weight: '800', color: active ? '#ffd166' : '#f4f8f6' });
    const boatBlocked = !owned && (sp.requiresBoat ?? 0) > (state.boat ?? 0);
    text(ctx, active ? '● FISHING HERE' : owned ? 'unlocked' : boatBlocked ? `⛵ skiff + $${sp.unlock}` : `unlock $${sp.unlock}`, cx + 8, cy + 69, { size: 10.5, color: active ? '#7be495' : boatBlocked ? '#ff9f68' : '#bfe3ea' });
  });
  const s = view.summary;
  if (s) {
    text(ctx, `Day ${s.day} summary: earned $${s.earned} / goal $${s.goal} ${s.goalMet ? '✅ GOAL MET' : ''} · ${s.speciesKnown}/54 species known`, 222, 650, { size: 14.5, color: '#ffe9a8' });
  } else {
    text(ctx, 'Press B or Esc to return to the water', 222, 650, { size: 13, color: 'rgba(240,248,250,0.7)' });
  }
}

function drawLogbook(ctx, view) {
  const { state } = view;
  panel(ctx, 90, 100, 1100, 600, 'rgba(10,24,32,0.93)');
  text(ctx, `📖 Logbook — ${Object.keys(state.logbook).length}/54 species · see the card Album [V]`, 122, 136, { size: 24, weight: '900', color: '#ffd166' });
  const all = Object.values(SPECIES_BY_ID);
  all.forEach((sp, i) => {
    const col = i % 8;
    const row = Math.floor(i / 8);
    const x = 122 + col * 134;
    const y = 156 + row * 68;
    const entry = state.logbook[sp.id];
    if (entry) {
      drawFish(ctx, sp, x + 40, y + 16, 42, { shiny: entry.shiny > 0 });
      text(ctx, sp.name, x + 40, y + 42, { size: 11, weight: '700', align: 'center' });
      text(ctx, `×${entry.count} · ${entry.bestKg.toFixed(2)}kg`, x + 40, y + 57, { size: 10.5, color: '#bfe3ea', align: 'center' });
    } else {
      drawFish(ctx, sp, x + 40, y + 16, 42, { silhouette: true });
      text(ctx, sp.rarity === 5 ? '👁 ???' : '???', x + 40, y + 42, { size: 11, color: 'rgba(240,248,250,0.55)', align: 'center' });
      text(ctx, RARITY_NAMES[sp.rarity - 1], x + 40, y + 57, { size: 10.5, color: 'rgba(240,248,250,0.5)', align: 'center' });
    }
  });
  text(ctx, 'Press L or Esc to close', 222, 664, { size: 13, color: 'rgba(240,248,250,0.7)' });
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
  text(ctx, `Album ${albumStats(state).known}/54 (${albumStats(state).pct}%) · Boss wins ${state.bossWins ?? 0} · Tourney wins ${state.tourneyWins ?? 0} · Best streak ${state.bestStreak ?? 0} · Regatta wins ${state.regattaWins ?? 0}`, 102, 610, { size: 14, color: '#ffe9a8' });
  text(ctx, 'Press A or Esc to return to the water', 102, 644, { size: 13, color: 'rgba(240,248,250,0.7)' });
}

// Trophy Wall (key T): career plaques — gold frames for legendary boss
// trophies, personal-best weights, career numbers, the live Weigh-In board
// and the nearest rival's speech bubble. This is the "what was it all worth"
// screen: every system in the game leaves a mark here.
function drawTrophyWall(ctx, view) {
  const { state } = view;
  const wall = trophyWall(state);
  panel(ctx, 70, 92, 1140, 616, 'rgba(24,16,8,0.96)');
  text(ctx, '🏆 TROPHY WALL', 102, 128, { size: 26, weight: '900', color: '#ffd166' });
  text(ctx, `${wall.speciesKnown}/${wall.speciesTotal} species · ${wall.bossWins} boss wins · ${wall.tourneyWins} Weigh-In titles · best streak ${wall.bestStreak} · $${wall.totalEarned} career earnings`, 102, 156, { size: 13.5, color: '#ffe9a8' });
  // plaque grid: heaviest first, legendaries in gold
  const plaques = wall.plaques.slice(0, 12);
  plaques.forEach((p, i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const x = 102 + col * 176;
    const y = 180 + row * 128;
    const legendary = p.species.rarity === 5;
    rr(ctx, x, y, 164, 116, 10);
    ctx.fillStyle = legendary ? 'rgba(120,84,10,0.55)' : 'rgba(255,255,255,0.07)';
    ctx.fill();
    ctx.strokeStyle = legendary ? '#ffd166' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = legendary ? 2.4 : 1.2;
    ctx.stroke();
    drawFish(ctx, p.species, x + 82, y + 40, legendary ? 74 : 56, { shiny: p.entry.shiny > 0 });
    text(ctx, p.species.name, x + 82, y + 80, { size: 11.5, weight: '800', align: 'center', color: legendary ? '#ffd166' : '#f4f8f6' });
    text(ctx, `${p.entry.bestKg.toFixed(2)} kg · ×${p.entry.count}${p.entry.shiny ? ` · ✨${p.entry.shiny}` : ''}`, x + 82, y + 98, { size: 11, align: 'center', color: '#bfe3ea' });
  });
  if (!plaques.length) text(ctx, 'No trophies yet — land your first fish!', 450, 330, { size: 17, align: 'center', color: '#ffe9a8' });
  if (wall.heaviest) {
    text(ctx, `👑 Heaviest ever: ${wall.heaviest.species.name} — ${wall.heaviest.entry.bestKg.toFixed(2)} kg`, 102, 592, { size: 15, weight: '800', color: '#ffd166' });
  }
  text(ctx, 'Press T or Esc to return to the water', 102, 644, { size: 13, color: 'rgba(240,248,250,0.7)' });
  // right column: leaderboard + rival speech bubble
  drawTournamentPanel(ctx, view, 830, 180, 348);
  const taunt = rivalTaunt(state);
  if (taunt) {
    panel(ctx, 830, 448, 348, 150, 'rgba(250,246,235,0.97)');
    text(ctx, `💬 ${taunt.name}`, 848, 474, { size: 15, weight: '900', color: '#274b5c' });
    text(ctx, taunt.mood === 'close' ? 'neck-and-neck with you' : taunt.gapKg > 0 ? `${taunt.gapKg.toFixed(1)} kg ahead of you` : `${Math.abs(taunt.gapKg).toFixed(1)} kg behind you`, 848, 496, { size: 12, color: '#5a6a72' });
    // wrap the line at ~34 chars
    const words = taunt.line.split(' ');
    let line1 = '';
    let line2 = '';
    for (const w of words) {
      if ((line1 + ' ' + w).trim().length <= 34) line1 = (line1 + ' ' + w).trim();
      else line2 = (line2 + ' ' + w).trim();
    }
    text(ctx, line1, 848, 526, { size: 14.5, weight: '600', color: '#1c2c34' });
    if (line2) text(ctx, line2, 848, 550, { size: 14.5, weight: '600', color: '#1c2c34' });
    // bubble tail
    ctx.fillStyle = 'rgba(250,246,235,0.97)';
    ctx.beginPath();
    ctx.moveTo(880, 598); ctx.lineTo(896, 598); ctx.lineTo(884, 616);
    ctx.closePath(); ctx.fill();
  }
}

// Fish-Card Album (key V): all 54 species as collectible cards with rarity
// frames (grey/green/blue/purple/gold), shiny + trophy stars, NEW stamps,
// per-rarity completion bars and the overall collection percentage.
function drawAlbum(ctx, view) {
  const { state } = view;
  const album = albumStats(state);
  panel(ctx, 60, 84, 1160, 632, 'rgba(20,12,38,0.96)');
  text(ctx, `🃏 FISH-CARD ALBUM — ${album.known}/${album.total} · ${album.pct}% COMPLETE`, 92, 120, { size: 24, weight: '900', color: '#d8b8ff' });
  // per-rarity completion bars
  album.byRarity.forEach((r, i) => {
    const bx = 92 + i * 228;
    text(ctx, `${RARITY_NAMES[r.rarity - 1]} ${r.known}/${r.total}`, bx, 148, { size: 12, weight: '800', color: RARITY_FRAMES[r.rarity - 1] });
    ctx.fillStyle = '#2c1e4a';
    rr(ctx, bx, 158, 200, 9, 4); ctx.fill();
    ctx.fillStyle = RARITY_FRAMES[r.rarity - 1];
    rr(ctx, bx, 158, 200 * (r.pct / 100), 9, 4); ctx.fill();
  });
  // card grid: 8 columns x 7 rows (54 cards)
  album.cards.forEach((c, i) => {
    const col = i % 8;
    const row = Math.floor(i / 8);
    const x = 92 + col * 140;
    const y = 178 + row * 71;
    rr(ctx, x, y, 130, 64, 8);
    ctx.fillStyle = c.entry ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.03)';
    ctx.fill();
    ctx.strokeStyle = c.entry ? c.frame : 'rgba(255,255,255,0.14)';
    ctx.lineWidth = c.entry && c.species.rarity === 5 ? 2.6 : 1.4;
    ctx.stroke();
    if (c.entry) {
      drawFish(ctx, c.species, x + 65, y + 22, 38, { shiny: c.entry.shiny > 0 });
      text(ctx, c.species.name, x + 65, y + 46, { size: 10, weight: '800', align: 'center' });
      const stars = `${c.entry.shiny ? '✨' : ''}${c.entry.bestKg >= c.species.weightKg[1] * 0.85 ? '🏆' : ''}×${c.entry.count}`;
      text(ctx, stars, x + 65, y + 58, { size: 9.5, align: 'center', color: '#ffe9a8' });
      if (c.isNew) {
        ctx.fillStyle = '#7be495';
        rr(ctx, x + 92, y + 4, 34, 14, 7); ctx.fill();
        text(ctx, 'NEW', x + 109, y + 11, { size: 9, weight: '900', align: 'center', color: '#0d222e' });
      }
    } else {
      drawFish(ctx, c.species, x + 65, y + 22, 38, { silhouette: true });
      text(ctx, c.species.rarity === 5 ? '👁 ???' : '???', x + 65, y + 46, { size: 10, align: 'center', color: 'rgba(240,248,250,0.5)' });
      text(ctx, `${GUILDS[c.guild].icon} ${GUILDS[c.guild].name}`, x + 65, y + 58, { size: 9, align: 'center', color: 'rgba(200,215,255,0.6)' });
    }
  });
  text(ctx, 'Press V or Esc to return to the water', 92, 694, { size: 13, color: 'rgba(240,248,250,0.7)' });
}

// Tackle Crafting Bench (key C): parts wallet, three lure tiers with costs
// and bonuses, craft/equip keys. Crafted lures stack on bought gear.
function drawCraftBench(ctx, view) {
  const { state } = view;
  const parts = partsSummary(state);
  panel(ctx, 140, 100, 1000, 600, 'rgba(30,18,8,0.96)');
  text(ctx, '🔨 TACKLE CRAFTING BENCH', 172, 140, { size: 26, weight: '900', color: '#ffcf8a' });
  text(ctx, 'Landed fish drop parts. Craft lures that stack on your bought gear.', 172, 166, { size: 13.5, color: '#ffe9a8' });
  // parts wallet
  PART_TYPES.forEach((p, i) => {
    const x = 172 + i * 240;
    panel(ctx, x, 186, 220, 64, 'rgba(255,255,255,0.07)');
    text(ctx, `${p.icon} ${parts[p.id] ?? 0}`, x + 16, 212, { size: 22, weight: '900', color: '#f4f8f6' });
    text(ctx, p.name, x + 16, 236, { size: 12, color: '#ffcf8a' });
  });
  // lure tiers
  CRAFT_LURES.forEach((lure, i) => {
    const y = 272 + i * 118;
    const owned = (state.craftedLures ?? []).includes(lure.tier);
    const equipped = state.equippedLure === lure.tier;
    const ready = canCraft(parts, lure.tier);
    panel(ctx, 172, y, 956, 104, equipped ? 'rgba(90,60,10,0.95)' : 'rgba(255,255,255,0.06)');
    text(ctx, `${lure.icon} TIER ${lure.tier} · ${lure.name}`, 192, y + 26, { size: 19, weight: '900', color: equipped ? '#ffd166' : '#f4f8f6' });
    text(ctx, equipped ? '● EQUIPPED' : owned ? `[${lure.tier}] equip` : ready ? `[${lure.tier}] CRAFT NOW ✦` : `[${lure.tier}] craft`, 1108, y + 26, { size: 14, weight: '800', align: 'right', color: equipped ? '#7be495' : ready ? '#7be495' : '#bfe3ea' });
    text(ctx, lure.blurb, 192, y + 52, { size: 13.5, color: '#ffe9a8' });
    text(ctx, `Bites ×${lure.biteRate} · Rare ×${lure.rarityBias}${lure.shinyBonus ? ` · Shiny +${(lure.shinyBonus * 100).toFixed(1)}%` : ''} · Cost: ${craftCostLabel(lure.tier)}`, 192, y + 76, { size: 13, color: '#bfe3ea' });
    // lure glyph: spoon + hook
    ctx.fillStyle = lure.tier === 3 ? '#b07fe8' : lure.tier === 2 ? '#a8ffc8' : '#ffcf8a';
    ctx.beginPath(); ctx.ellipse(1050, y + 58, 26, 12, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#e8f2f4';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(1082, y + 70, 9, 0.4, 2.6); ctx.stroke();
  });
  text(ctx, 'Press 1-3 to craft/equip · 0 unequip · C or Esc to return', 172, 652, { size: 13, color: 'rgba(240,248,250,0.7)' });
}

// Harbor Market (key N, v6): the day's price board — rarity multipliers and
// the hot-demand species — your creel lots priced at the stall, and the
// auction block where three buyers bid your best fish up round by round.
function drawMarket(ctx, view) {
  const { state } = view;
  const market = marketForState(state);
  const hot = SPECIES_BY_ID[market.hotSpeciesId];
  panel(ctx, 150, 84, 980, 632, 'rgba(30,20,8,0.97)');
  text(ctx, '⚖ HARBOR MARKET', 182, 122, { size: 27, weight: '900', color: '#ffd166' });
  text(ctx, `💰 ${state.money}`, 1098, 122, { size: 20, align: 'right', color: '#ffd166', weight: '800' });
  text(ctx, market.trend, 182, 146, { size: 13.5, color: '#ffe9a8' });
  // hot demand card
  panel(ctx, 182, 160, 460, 120, 'rgba(120,50,16,0.92)');
  text(ctx, `🔥 HOT DEMAND ×${HOT_DEMAND_MULT}`, 200, 184, { size: 16, weight: '900', color: '#ffb35c' });
  drawFish(ctx, hot, 262, 228, 74, { shiny: true });
  text(ctx, hot.name, 330, 216, { size: 20, weight: '900', color: '#f4f8f6' });
  text(ctx, `${RARITY_NAMES[hot.rarity - 1]} · the stall pays ${HOT_DEMAND_MULT}× today`, 330, 240, { size: 13, color: '#ffe9a8' });
  text(ctx, `at ${hot.spots.map((s) => SPOTS_BY_ID[s].name).join(' · ')}`, 330, 260, { size: 12, color: '#bfe3ea' });
  // rarity price board
  panel(ctx, 662, 160, 436, 120, 'rgba(255,255,255,0.06)');
  text(ctx, 'TODAY\'S PRICE BOARD', 682, 184, { size: 14, weight: '900', color: '#bfe3ea' });
  market.rarityMult.forEach((m, i) => {
    const x = 682 + i * 86;
    text(ctx, RARITY_NAMES[i].slice(0, 4), x, 208, { size: 11, weight: '800', color: RARITY_FRAMES[i] });
    text(ctx, `×${m.toFixed(2)}`, x, 230, { size: 17, weight: '900', color: m >= 1.3 ? '#7be495' : m < 0.95 ? '#ff9f68' : '#f4f8f6' });
    ctx.fillStyle = '#3a2c14';
    rr(ctx, x, 242, 64, 8, 4); ctx.fill();
    ctx.fillStyle = RARITY_FRAMES[i];
    rr(ctx, x, 242, 64 * Math.min(1, m / 1.6), 8, 4); ctx.fill();
  });
  text(ctx, 'Multipliers re-roll every morning', 682, 266, { size: 11, color: 'rgba(240,248,250,0.7)' });
  // creel lots at stall prices
  text(ctx, `YOUR LOTS — creel fetches $${marketCreelValue(state.creel, market)} at the stall (shop $${creelValue(state.creel)})`, 182, 310, { size: 15, weight: '800', color: '#7be495' });
  const lots = state.creel.map((c) => ({ c, price: marketPriceFor(state, c) })).sort((a, b) => b.price - a.price).slice(0, 6);
  if (!lots.length) text(ctx, 'Creel is empty — land some fish first.', 182, 338, { size: 13, color: '#bfe3ea' });
  lots.forEach(({ c, price }, i) => {
    const sp = SPECIES_BY_ID[c.speciesId];
    const x = 182 + i * 154;
    const isLot = state.auction && state.creel[state.auction.lotIndex] === c;
    panel(ctx, x, 324, 146, 96, isLot ? 'rgba(255,209,102,0.22)' : 'rgba(255,255,255,0.06)');
    drawFish(ctx, sp, x + 73, 356, 44, { shiny: c.shiny });
    text(ctx, sp.name.split(' ').slice(-1)[0], x + 73, 388, { size: 11.5, weight: '800', align: 'center', color: '#f4f8f6' });
    text(ctx, `$${price}${c.speciesId === market.hotSpeciesId ? ' 🔥' : ''}`, x + 73, 406, { size: 12.5, weight: '900', align: 'center', color: '#7be495' });
  });
  // auction block
  panel(ctx, 182, 438, 916, 196, 'rgba(60,16,34,0.94)');
  text(ctx, '🔨 THE AUCTION BLOCK', 200, 466, { size: 18, weight: '900', color: '#ffb3c0' });
  const a = state.auction;
  if (a) {
    const lotSp = SPECIES_BY_ID[a.speciesId];
    drawFish(ctx, lotSp, 300, 540, 110, { shiny: true });
    text(ctx, lotSp.name, 200, 600, { size: 16, weight: '900', align: 'left', color: '#f4f8f6' });
    text(ctx, `stall value $${a.lotValue}`, 200, 620, { size: 12, color: '#bfe3ea' });
    text(ctx, `BID $${a.bid}`, 520, 520, { size: 30, weight: '900', color: '#ffd166' });
    text(ctx, a.leader ? `leading: ${a.leader}` : 'no bids yet — push to open', 520, 546, { size: 13.5, color: '#ffe9a8' });
    a.buyers.forEach((b, i) => {
      const x = 520 + i * 190;
      panel(ctx, x, 560, 178, 52, b.name === a.leader ? 'rgba(255,209,102,0.25)' : 'rgba(255,255,255,0.06)');
      text(ctx, b.name.split(' ').slice(-1)[0], x + 12, 580, { size: 12.5, weight: '800', color: '#f4f8f6' });
      text(ctx, b.passed ? 'passed' : b.name === a.leader ? '● LEADING' : 'watching…', x + 12, 600, { size: 11, weight: '700', color: b.passed ? '#ff9f68' : '#7be495' });
    });
    text(ctx, a.log[a.log.length - 1] ?? '', 520, 486, { size: 13, weight: '700', color: '#ffb3c0' });
    text(ctx, '[P] push the bid · [Enter] take the money · 3 passes ends it', 520, 628, { size: 12.5, color: '#bfe3ea' });
  } else {
    text(ctx, state.creel.length ? 'Put your best fish on the block: three buyers, hidden ceilings up to 2.4×.' : 'Nothing to auction yet.', 200, 520, { size: 15, color: '#f4f8f6' });
    text(ctx, '[A] start auction on your best lot · [S] sell whole creel at stall prices', 200, 552, { size: 14, weight: '800', color: '#7be495' });
    text(ctx, 'Push too greedily and the buyers pass — the hammer falls at the standing bid.', 200, 582, { size: 12.5, color: '#bfe3ea' });
  }
  text(ctx, 'N or Esc to return to the water', 182, 668, { size: 13, color: 'rgba(240,248,250,0.7)' });
}

// Harbor Regatta + boat yard (key G, v6): five racing lanes under sail, the
// boat ladder that opens the Sunlit Reef, and today's prize table.
function drawRegatta(ctx, view) {
  const { state } = view;
  const boat = boatForState(state);
  const regatta = regattaForDay(state.seed, state.day);
  panel(ctx, 150, 84, 980, 632, 'rgba(8,36,54,0.97)');
  text(ctx, '⛵ HARBOR REGATTA', 182, 122, { size: 27, weight: '900', color: '#a8ecff' });
  text(ctx, `💰 ${state.money}`, 1098, 122, { size: 20, align: 'right', color: '#ffd166', weight: '800' });
  text(ctx, `Your hull: ${boat.icon} ${boat.name} · speed ${boat.speed} · livewell +${boat.livewell} · wins ${state.regattaWins ?? 0}`, 182, 148, { size: 14, color: '#ffe9a8' });
  // race lanes
  const rows = state.regattaResult?.rows ?? [...regatta.rivals.map((r) => ({ ...r, you: false })), { name: 'You', speed: boat.speed, you: true }];
  const maxSpeed = Math.max(...rows.map((r) => r.speed), 100);
  rows.forEach((r, i) => {
    const y = 186 + i * 52;
    panel(ctx, 182, y, 916, 44, r.you ? 'rgba(255,209,102,0.2)' : 'rgba(255,255,255,0.05)');
    text(ctx, `${state.regattaResult ? `${i + 1}. ` : ''}${r.you ? 'YOU' : r.name}`, 198, y + 22, { size: 14, weight: '900', color: r.you ? '#ffd166' : '#f4f8f6' });
    const bx = 360 + (r.speed / maxSpeed) * 560;
    // little sailboat glyph at its lane position
    ctx.fillStyle = r.you ? '#ffd166' : '#bfe3ea';
    ctx.beginPath();
    ctx.moveTo(bx, y + 6);
    ctx.lineTo(bx, y + 26);
    ctx.lineTo(bx + 16, y + 25);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5e4630';
    ctx.fillRect(bx - 6, y + 28, 26, 5);
    text(ctx, `${r.speed}`, 1082, y + 22, { size: 14, weight: '800', align: 'right', color: '#bfe3ea' });
  });
  if (state.regattaResult) {
    text(ctx, `🏁 You finished #${state.regattaResult.rank} — +$${state.regattaResult.prize} prize! Come back tomorrow.`, 182, 462, { size: 16, weight: '900', color: '#7be495' });
  } else {
    text(ctx, `[R] RACE TODAY — prizes $${regatta.prizes.join(' / $')} · hull speed + luck decides`, 182, 462, { size: 15, weight: '800', color: '#7be495' });
  }
  // boat ladder
  text(ctx, 'BOAT YARD — a skiff opens the Sunlit Reef', 182, 498, { size: 15, weight: '900', color: '#ffd166' });
  BOATS.forEach((b, i) => {
    const x = 182 + i * 232;
    const owned = (state.boat ?? 0) >= b.tier;
    const isNext = b.tier === (state.boat ?? 0) + 1;
    panel(ctx, x, 512, 220, 118, owned && b.tier === (state.boat ?? 0) ? 'rgba(255,209,102,0.22)' : 'rgba(255,255,255,0.06)');
    text(ctx, `${b.icon} ${b.name}`, x + 14, 536, { size: 14.5, weight: '900', color: '#f4f8f6' });
    text(ctx, `speed ${b.speed} · livewell +${b.livewell}`, x + 14, 558, { size: 12, color: '#bfe3ea' });
    text(ctx, b.tier === (state.boat ?? 0) ? '● YOUR BOAT' : owned ? 'owned' : isNext ? `[${b.tier}] buy $${b.cost}` : `$${b.cost}`, x + 14, 580, { size: 12.5, weight: '800', color: isNext ? '#7be495' : '#ffe9a8' });
    text(ctx, b.blurb.split('. ')[0], x + 14, 600, { size: 10.5, color: 'rgba(240,248,250,0.75)' });
  });
  text(ctx, 'G or Esc to return to the water · reef travel is in the shop [B] then [G]', 182, 668, { size: 13, color: 'rgba(240,248,250,0.7)' });
}

function drawTitle(ctx, view) {
  panel(ctx, 250, 150, 780, 470, 'rgba(10,24,32,0.88)');
  text(ctx, '🎣 TIDE & TIMBER', 640, 206, { size: 46, weight: '900', color: '#ffd166', align: 'center' });
  text(ctx, '54 species · 7 legends · 6 spots · moving fronts · harbor market · regatta', 640, 246, { size: 16, color: '#bfe3ea', align: 'center' });
  text(ctx, '🌦 Chase the moving weather front across six waters — its hunters bite 2.1×', 640, 282, { size: 15, align: 'center', color: '#a8ecff' });
  text(ctx, '⚖ Sell at the harbor stall, auction your best fish, race the daily regatta', 640, 310, { size: 15, align: 'center', color: '#ffd166' });
  text(ctx, '🌕 Moon Dial crews · 🔨 crafting bench · 🃏 54-card album · 🧊 ice sonar', 640, 338, { size: 15, align: 'center', color: '#d8b8ff' });
  text(ctx, '👁 3-phase Legendary Shadows · 🔥 combo ×3 · ⚡ Feeding Rush · 🏆 Weigh-In', 640, 366, { size: 15, align: 'center', color: '#ffb3c0' });
  text(ctx, 'Hold SPACE to charge a cast · tap SPACE on the bite · reel with care', 640, 402, { size: 15, align: 'center' });
  text(ctx, '▶ Press ENTER or click to start the day', 640, 452, { size: 20, weight: '800', color: '#7be495', align: 'center' });
  text(ctx, 'B shop · N market · G regatta · C bench · V album · L logbook · A aquarium · T trophies · H help', 640, 500, { size: 13, color: 'rgba(240,248,250,0.7)', align: 'center' });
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
    '🔥 Landed fish build a streak: combo tiers pay ×1.5/×2/×2.5/×3.',
    'A snap or escape breaks the streak. Perfect hooks add +1.',
    '⚡ The daily Feeding Rush: fast bites, big fish, double streak.',
    '🏆 Every fish adds kg to the daily Weigh-In vs 5 rivals.',
    '🌦 A weather front rolls across all six waters each day: the',
    'forecast shows where it lands next — travel with it, its',
    'favoured species bite 2.1x under it (squall, heatwave, surge…).',
    '⚖ The harbor market (N) reprices daily: rarity multipliers +',
    'one HOT species at 2.4x. Auction your best fish to 3 buyers —',
    'push the bid, but three passes drop the hammer.',
    '⛵ Boats (G): a skiff opens the Sunlit Reef; race the daily',
    'regatta for prizes. Bigger hulls carry bigger livewells.',
    '🌕 The Moon Dial cycles 8 phases: crews rotate dawn→night and',
    '6 moon species hunt hardest on their favoured phase.',
    '🔨 Landed fish drop parts — craft 3 lure tiers at the bench (C).',
    '🃏 Every species is a card: complete the album (V) for 100%.',
    '🧊 At the Aurora Fjord press I to drill, ↑↓ sets sonar depth;',
    'casts landing on a sonar blip band bite 1.8x harder.',
    'Sell at the shop (B) or the harbor stall (N), upgrade, unlock.',
    'Keys: 1-5 gear · Q/W/E/R/F/G travel · L logbook · A aquarium · T trophies',
    'P pause · M mute · H this help · Esc close panels',
  ];
  lines.forEach((line, i) => text(ctx, line, 640, 178 + i * 16.5, { size: 12, align: 'center', weight: '500' }));
}

function drawSummary(ctx, view) {
  const s = view.summary;
  if (!s) return;
  panel(ctx, 340, 220, 600, 320, 'rgba(10,24,32,0.92)');
  text(ctx, `🌇 Day ${s.day} complete`, 640, 268, { size: 28, weight: '900', color: '#ffd166', align: 'center' });
  text(ctx, `Earned $${s.earned} of $${s.goal} goal ${s.goalMet ? '✅' : ''}`, 640, 320, { size: 18, align: 'center' });
  text(ctx, `Species known: ${s.speciesKnown}/54 · Money: $${s.money}`, 640, 356, { size: 16, align: 'center', color: '#bfe3ea' });
  if (s.tourneyRank) text(ctx, `🏆 Weigh-In rank #${s.tourneyRank}${s.tourneyPrize ? ` · +$${s.tourneyPrize} prize!` : ''} · Boss wins: ${s.bossWins ?? 0} · Best streak: ${s.bestStreak ?? 0}`, 640, 386, { size: 15, align: 'center', color: '#ffb3c0' });
  text(ctx, `🃏 Album ${s.albumPct ?? 0}% · 🌕 ${s.moonName ?? ''} · ⚖ hot: ${s.marketHot ?? ''}${s.regattaRank ? ` · ⛵ regatta #${s.regattaRank}` : ''}`, 640, 412, { size: 14, align: 'center', color: '#d8b8ff' });
  text(ctx, 'Press ENTER for the next day', 640, 430, { size: 18, weight: '800', color: '#7be495', align: 'center' });
}

// Feeding Rush sparkles: golden motes rising off the water while the rush
// lasts, so the event is visible in the scene, not just in a HUD chip.
function drawRushSparkles(ctx, view) {
  if (!activeRush(view.state) || view.screen !== 'play') return;
  const t = view.t;
  ctx.fillStyle = 'rgba(255,224,130,0.9)';
  for (let i = 0; i < 26; i++) {
    const sx = 430 + ((i * 149 + Math.sin(t * 0.9 + i * 2.2) * 26) % 780);
    const sy = 640 - ((t * 34 + i * 61) % 280);
    const a = 0.35 + 0.6 * Math.abs(Math.sin(t * 2.2 + i * 1.7));
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 5); ctx.lineTo(sx + 2, sy); ctx.lineTo(sx, sy + 5); ctx.lineTo(sx - 2, sy);
    ctx.closePath(); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function draw(ctx, view) {
  ctx.clearRect(0, 0, W, H);
  drawSky(ctx, view);
  drawFrontWall(ctx, view);
  drawShore(ctx, view);
  drawWater(ctx, view);
  drawReefScene(ctx, view);
  drawForeground(ctx, view);
  drawIceHole(ctx, view);
  drawAnglerAndLine(ctx, view);
  drawLeapingFish(ctx, view);
  drawRushSparkles(ctx, view);
  drawParticles(ctx, view);
  const dark = skyAt(view.state.minute).dark;
  if (dark > 0.02) {
    ctx.fillStyle = `rgba(6,10,30,${dark * 0.55})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (view.screen === 'title') {
    drawTitle(ctx, view);
    return;
  }
  drawHud(ctx, view);
  if (view.screen === 'play') {
    drawMoonDial(ctx, view);
    drawMiniLeaderboard(ctx, view);
    drawOrders(ctx, view);
    drawAlbumStrip(ctx, view);
    drawSonar(ctx, view);
    drawFrontTrack(ctx, view);
    drawBenchStrip(ctx, view);
    drawMarketStrip(ctx, view);
  }
  if (view.message) {
    panel(ctx, 390, 168, 500, 40);
    text(ctx, view.message, 640, 188, { size: 16, align: 'center', weight: '700' });
  }
  if (view.banner) {
    panel(ctx, 340, 168, 600, 52, 'rgba(80,26,40,0.92)');
    text(ctx, view.banner, 640, 194, { size: 20, align: 'center', weight: '900', color: '#ffd166' });
  }
  if (view.fight) drawFightPanel(ctx, view);
  if (view.screen === 'caught') drawCatchCard(ctx, view);
  if (view.screen === 'shop') drawShop(ctx, view);
  if (view.screen === 'logbook') drawLogbook(ctx, view);
  if (view.screen === 'aquarium') drawAquarium(ctx, view);
  if (view.screen === 'trophy') drawTrophyWall(ctx, view);
  if (view.screen === 'album') drawAlbum(ctx, view);
  if (view.screen === 'craft') drawCraftBench(ctx, view);
  if (view.screen === 'market') drawMarket(ctx, view);
  if (view.screen === 'regatta') drawRegatta(ctx, view);
  if (view.screen === 'help') drawHelp(ctx);
  if (view.screen === 'summary') drawSummary(ctx, view);
  if (view.screen === 'play' && !view.fight) {
    text(ctx, view.hint ?? '', 640, 772, { size: 15, align: 'center', color: 'rgba(240,248,250,0.9)' });
  }
}
