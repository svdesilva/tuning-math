// Browser port of src/rhythm.ts, plus the pulse clock that drives playback.
// test/site/parity.test.mjs checks the ported functions against the TypeScript library.

export const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));

export const lcm = (a, b) => (a * b) / gcd(a, b);

export const grid = (a, b, steps) => {
  for (const [name, n] of [["a", a], ["b", b], ["steps", steps]]) {
    if (!Number.isInteger(n) || n <= 0) throw new Error(`${name} must be a positive integer.`);
  }
  const cycle = lcm(a, b);
  const top = [];
  const bottom = [];
  const together = [];
  const cycleStarts = [];
  for (let t = 0; t < steps; t += 1) {
    if (t > 0 && t % cycle === 0) {
      top.push("|");
      bottom.push("|");
      together.push("|");
    }
    if (t % cycle === 0) cycleStarts.push(t);
    const hitA = t % a === 0;
    const hitB = t % b === 0;
    top.push(hitA ? "●" : "·");
    bottom.push(hitB ? "○" : "·");
    together.push(hitA && hitB ? "!" : " ");
  }
  return { cycle, top: top.join(""), bottom: bottom.join(""), together: together.join(""), cycleStarts };
};

export const lcmAll = (ns) => ns.reduce((acc, n) => lcm(acc, n), 1);

export const GLYPHS = ["●", "○", "◆", "◇"];

export const layers = (beats, cycles = 2) => {
  if (beats.length < 2 || beats.length > GLYPHS.length) throw new Error(`Give between 2 and ${GLYPHS.length} voices.`);
  for (const b of beats) {
    if (!Number.isInteger(b) || b <= 0) throw new Error("Beat counts must be positive integers.");
  }
  if (!Number.isInteger(cycles) || cycles <= 0) throw new Error("cycles must be a positive integer.");
  const cycle = lcmAll(beats);
  const every = beats.map((b) => cycle / b);
  const hits = every.map((e) => Array.from({ length: cycle }, (_, t) => t % e === 0));
  const rows = beats.map(() => []);
  const together = [];
  for (let t = 0; t < cycles * cycle; t += 1) {
    if (t > 0 && t % cycle === 0) {
      rows.forEach((r) => r.push("|"));
      together.push("|");
    }
    const p = t % cycle;
    let count = 0;
    hits.forEach((h, v) => {
      rows[v].push(h[p] ? GLYPHS[v] : "·");
      if (h[p]) count += 1;
    });
    together.push(count === beats.length ? "!" : count >= 2 ? ":" : " ");
  }
  return { cycle, every, rows: rows.map((r) => r.join("")), together: together.join(""), hits };
};

export const parseRatio = (raw) => {
  if (!/^\d+(:\d+)+$/.test(raw.trim())) throw new Error(`Expected beat counts like 3:4 or 3:4:5, got "${raw}".`);
  return raw.trim().split(":").map(Number);
};

/* ---------- site-only ---------- */

/** Pulses of one bar where at least two voices attack, with how many do. */
export const coincidences = (hits) => {
  const out = [];
  for (let p = 0; p < hits[0].length; p += 1) {
    const n = hits.reduce((acc, h) => acc + (h[p] ? 1 : 0), 0);
    if (n >= 2) out.push({ pulse: p, voices: n });
  }
  return out;
};

/** Bar length in seconds when the tempo counts the beats of voice `countVoice`. */
export const barSeconds = (beats, bpm, countVoice = 1) => (beats[countVoice] * 60) / bpm;

/** How many bars of ASCII score fit legibly, or 0 when a bar is too long to print. */
export const scoreBars = (cycle) => (cycle <= 36 ? 2 : cycle <= 96 ? 1 : 0);

/**
 * The timing core of the player, kept free of Web Audio so it can be tested. A lookahead
 * scheduler calls take(until) every few milliseconds and schedules each returned event at
 * its exact context time; tempo and pattern changes apply from the next pulse.
 */
export class PulseClock {
  constructor({ beats, bpm, start = 0, countVoice = 1 }) {
    this.countVoice = countVoice;
    this.nextTime = start;
    this.setPattern(beats, bpm);
  }

  setPattern(beats, bpm = this.bpm) {
    const l = layers(beats, 1);
    this.beats = [...beats];
    this.cycle = l.cycle;
    this.hits = l.hits;
    this.pulse = 0;
    this.setTempo(bpm);
  }

  setTempo(bpm) {
    this.bpm = bpm;
    this.pulseDur = barSeconds(this.beats, bpm, this.countVoice) / this.cycle;
  }

  /** Every pulse due before `until`: { time, pulse, voices: [voice indices attacking] }. */
  take(until) {
    const out = [];
    while (this.nextTime < until) {
      const voices = [];
      this.hits.forEach((h, v) => h[this.pulse] && voices.push(v));
      out.push({ time: this.nextTime, pulse: this.pulse, dur: this.pulseDur, voices });
      this.pulse = (this.pulse + 1) % this.cycle;
      this.nextTime += this.pulseDur;
    }
    return out;
  }
}
