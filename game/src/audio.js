// Procedural WebAudio sound: no audio files, every effect is synthesized.
// The context is created lazily on the first user gesture; in shot mode and in
// Node tests the module stays silent.

let ctx = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function ensureCtx() {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone({ freq = 440, end = null, type = 'sine', dur = 0.15, gain = 0.12, delay = 0 }) {
  const ac = ensureCtx();
  if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (end) osc.frequency.exponentialRampToValueAtTime(Math.max(20, end), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise({ dur = 0.2, gain = 0.08, delay = 0, lowpass = 1200 }) {
  const ac = ensureCtx();
  if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const buffer = ac.createBuffer(1, Math.floor(ac.sampleRate * dur), ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(t0);
}

export const SFX = {
  cast() { noise({ dur: 0.25, gain: 0.05, lowpass: 2400 }); tone({ freq: 500, end: 900, type: 'sine', dur: 0.18, gain: 0.04 }); },
  splash() { noise({ dur: 0.3, gain: 0.12, lowpass: 900 }); tone({ freq: 300, end: 90, dur: 0.2, gain: 0.06 }); },
  nibble() { tone({ freq: 700, dur: 0.05, gain: 0.05 }); },
  bite() { tone({ freq: 950, dur: 0.07, gain: 0.1 }); tone({ freq: 1250, dur: 0.09, gain: 0.1, delay: 0.07 }); },
  hook() { tone({ freq: 600, end: 1100, type: 'triangle', dur: 0.12, gain: 0.12 }); },
  reelTick() { tone({ freq: 180, type: 'square', dur: 0.03, gain: 0.03 }); },
  surge() { noise({ dur: 0.35, gain: 0.09, lowpass: 700 }); },
  snap() { tone({ freq: 1400, end: 120, type: 'sawtooth', dur: 0.25, gain: 0.14 }); noise({ dur: 0.15, gain: 0.1, lowpass: 3000 }); },
  escape() { tone({ freq: 500, end: 160, dur: 0.3, gain: 0.08 }); },
  catchFish() { [523, 659, 784].forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 0.16, gain: 0.1, delay: i * 0.08 })); },
  record() { [659, 784, 988, 1319].forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 0.18, gain: 0.11, delay: i * 0.09 })); },
  coin() { tone({ freq: 988, dur: 0.06, gain: 0.08 }); tone({ freq: 1319, dur: 0.12, gain: 0.08, delay: 0.05 }); },
  buy() { tone({ freq: 784, dur: 0.08, gain: 0.09 }); tone({ freq: 1047, dur: 0.14, gain: 0.09, delay: 0.07 }); },
  quest() { [587, 880].forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 0.14, gain: 0.1, delay: i * 0.1 })); },
  // combo tier-up: a rising arpeggio that climbs with the tier
  combo(tier = 1) { const base = 523 * Math.pow(1.122, tier); [0, 4, 7, 12].forEach((s, i) => tone({ freq: base * Math.pow(2, s / 12), type: 'triangle', dur: 0.15, gain: 0.1, delay: i * 0.06 })); },
  // feeding rush: a bubbling swell as the water boils
  rush() { noise({ dur: 0.6, gain: 0.07, lowpass: 1600 }); [392, 523, 659].forEach((f, i) => tone({ freq: f, type: 'sine', dur: 0.2, gain: 0.07, delay: i * 0.09 })); },
  // boss enrage: a low saw growl under the splash
  enrage() { tone({ freq: 98, end: 65, type: 'sawtooth', dur: 0.5, gain: 0.12 }); noise({ dur: 0.4, gain: 0.1, lowpass: 600 }); },
  denied() { tone({ freq: 220, end: 160, type: 'square', dur: 0.15, gain: 0.07 }); },
  dayEnd() { [392, 330, 262].forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 0.22, gain: 0.09, delay: i * 0.14 })); },
};

// Gentle looping water ambience: filtered noise swells. Started once after the
// first gesture; safe to call repeatedly and silent when muted.
let ambientStarted = false;
export function startAmbience() {
  const ac = ensureCtx();
  if (!ac || ambientStarted) return;
  ambientStarted = true;
  const buffer = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  const g = ac.createGain();
  g.gain.value = muted ? 0 : 0.018;
  const lfo = ac.createOscillator();
  lfo.frequency.value = 0.14;
  const lfoGain = ac.createGain();
  lfoGain.gain.value = 0.008;
  lfo.connect(lfoGain).connect(g.gain);
  src.connect(filter).connect(g).connect(ac.destination);
  src.start();
  lfo.start();
}
