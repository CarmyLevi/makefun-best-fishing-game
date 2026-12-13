// Seeded deterministic RNG (mulberry32) plus small helpers the whole game shares.
// Same seed always gives the same stream, which is what makes tests and screenshots stable.

export function createRng(seed) {
  let a = (seed >>> 0) || 1;
  function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    range(lo, hi) { return lo + next() * (hi - lo); },
    int(lo, hi) { return lo + Math.floor(next() * (hi - lo + 1)); },
    pick(list) { return list[Math.floor(next() * list.length)]; },
    chance(p) { return next() < p; },
    // Weighted pick: entries are { item, weight }; returns the chosen item.
    weighted(entries) {
      let total = 0;
      for (const e of entries) total += Math.max(0, e.weight);
      if (total <= 0) return entries[0] ? entries[0].item : null;
      let roll = next() * total;
      for (const e of entries) {
        roll -= Math.max(0, e.weight);
        if (roll <= 0) return e.item;
      }
      return entries[entries.length - 1].item;
    },
    // Bell-ish roll in [0,1] centred on 0.5: average of three draws.
    bell() { return (next() + next() + next()) / 3; },
    // Fisher-Yates shuffle of a copy; the input list is left untouched.
    shuffle(list) {
      const out = list.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
    state() { return a >>> 0; },
  };
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
export function formatMoney(n) { return "$" + Math.round(n).toLocaleString("en-US"); }
export function formatKg(kg) { return kg < 1 ? Math.round(kg * 1000) + " g" : kg.toFixed(2) + " kg"; }
export function formatClock(minutes) {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  const suffix = h < 12 ? "AM" : "PM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return h12 + ":" + String(mm).padStart(2, "0") + " " + suffix;
}
