// Procedural WebAudio sounds: no audio files, everything is oscillators and filtered noise.
// Created lazily on the first user gesture; every call is safe when audio is unavailable.

let ctx = null;
let master = null;
let muted = false;

export function ensureAudio() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume().catch(() => {}); return ctx; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);
  } catch { ctx = null; }
  return ctx;
}

export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.35; }
export function isMuted() { return muted; }

function tone(freq, dur, type = "sine", vol = 0.5, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain); gain.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, vol, freq, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter(); filter.type = "bandpass"; filter.frequency.value = freq; filter.Q.value = 0.8;
  const gain = ctx.createGain(); gain.gain.value = vol;
  src.connect(filter); filter.connect(gain); gain.connect(master);
  src.start(t0);
}

export const sfx = {
  cast() { noiseBurst(0.18, 0.25, 1800); tone(520, 0.16, "sine", 0.12, 240); },
  splash() { noiseBurst(0.22, 0.4, 900); noiseBurst(0.3, 0.2, 500, 0.04); },
  nibble() { tone(880, 0.07, "sine", 0.18); },
  bite() { tone(1180, 0.1, "square", 0.16); tone(1180, 0.1, "square", 0.16, null, 0.12); noiseBurst(0.15, 0.3, 1200); },
  hook() { tone(300, 0.12, "triangle", 0.4, 620); },
  reelTick() { tone(1400 + Math.random() * 300, 0.03, "square", 0.05); },
  creak() { tone(160 + Math.random() * 60, 0.09, "sawtooth", 0.07, 110); },
  struggle() { noiseBurst(0.12, 0.22, 700); },
  snap() { tone(900, 0.2, "sawtooth", 0.3, 120); noiseBurst(0.2, 0.35, 2400); },
  escape() { tone(500, 0.25, "sine", 0.25, 180); },
  catchJingle(rarity) {
    const base = rarity === "legendary" ? [523, 659, 784, 1046, 1318] : rarity === "epic" ? [523, 659, 784, 1046] : rarity === "rare" ? [523, 659, 784] : [523, 659];
    base.forEach((f, i) => tone(f, 0.22, "triangle", 0.32, null, i * 0.09));
  },
  coin() { tone(990, 0.08, "square", 0.14); tone(1320, 0.14, "square", 0.14, null, 0.07); },
  buy() { tone(660, 0.09, "triangle", 0.3); tone(880, 0.12, "triangle", 0.3, null, 0.08); tone(1174, 0.16, "triangle", 0.25, null, 0.16); },
  denied() { tone(180, 0.16, "square", 0.2, 140); },
  questDone() { [784, 988, 1175].forEach((f, i) => tone(f, 0.18, "triangle", 0.28, null, i * 0.08)); },
  dayEnd() { [392, 523, 659, 784].forEach((f, i) => tone(f, 0.3, "sine", 0.25, null, i * 0.14)); },
  ui() { tone(740, 0.05, "sine", 0.12); },
};
