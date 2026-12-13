// Deterministic seeded randomness for Tide & Timber.
// Every roll that affects gameplay or screenshots flows through these helpers so a
// seed always reproduces the same day: same bites, same fish, same weather.

export function hashSeed(text) {
  let h = 2166136261 >>> 0;
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Rng {
  constructor(seed) {
    this.state = (typeof seed === 'string' ? hashSeed(seed) : seed >>> 0) || 1;
    this.nextFloat = mulberry32(this.state);
  }

  float() {
    return this.nextFloat();
  }

  range(min, max) {
    return min + this.nextFloat() * (max - min);
  }

  int(min, max) {
    return min + Math.floor(this.nextFloat() * (max - min + 1));
  }

  chance(p) {
    return this.nextFloat() < p;
  }

  pick(list) {
    return list[Math.floor(this.nextFloat() * list.length)];
  }

  weighted(entries) {
    let total = 0;
    for (const e of entries) total += e.weight;
    let roll = this.nextFloat() * total;
    for (const e of entries) {
      roll -= e.weight;
      if (roll <= 0) return e.value;
    }
    return entries[entries.length - 1].value;
  }

  shuffle(list) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(this.nextFloat() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  bell() {
    // Average of three uniforms: a cheap bell curve for fish sizes, so most
    // catches cluster mid-range and true trophies stay rare.
    return (this.nextFloat() + this.nextFloat() + this.nextFloat()) / 3;
  }

  fork(label) {
    return new Rng(hashSeed(`${this.state}:${label}`));
  }
}
