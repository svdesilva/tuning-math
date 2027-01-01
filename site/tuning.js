// Browser port of src/tuning.ts, plus what the website needs to compare tunings by ear.
// test/site/parity.test.mjs checks the ported functions against the TypeScript library.

export const cents = (ratio) => 1200 * Math.log2(ratio);

export const etRatio = (semitones) => Math.pow(2, semitones / 12);

export const justMajor = {
  0: "1/1",
  1: "16/15",
  2: "9/8",
  3: "6/5",
  4: "5/4",
  5: "4/3",
  6: "45/32",
  7: "3/2",
  8: "8/5",
  9: "5/3",
  10: "9/5",
  11: "15/8",
};

export const parseFraction = (s) => {
  const [num, den] = s.split("/").map((x) => Number(x));
  if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) {
    throw new Error(`Bad fraction: ${s}`);
  }
  return num / den;
};

export const fifthsFor = (semitones) => {
  const s = ((semitones % 12) + 12) % 12;
  const k = (7 * s) % 12;
  return k > 6 ? k - 12 : k;
};

export const pythagorean = (semitones) => {
  const k = fifthsFor(semitones);
  const power3 = 3n ** BigInt(Math.abs(k));
  let power2 = 1n;
  if (k >= 0) {
    while (power2 * 2n <= power3) power2 *= 2n;
    return { ratio: Number(power3) / Number(power2), fraction: `${power3}/${power2}`, fifths: k };
  }
  while (power2 < power3) power2 *= 2n;
  return { ratio: Number(power2) / Number(power3), fraction: `${power2}/${power3}`, fifths: k };
};

export const PYTHAGOREAN_COMMA = 531441 / 524288;

export const degreeName = (d) => {
  const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  return names[((d % 12) + 12) % 12] ?? "?";
};

export const SYNTONIC_COMMA = 81 / 80;

export const TUNINGS = ["equal", "just", "pythagorean"];

export const ratioFor = (tuning, semitones) => {
  if (!Number.isInteger(semitones)) throw new Error("Semitones must be an integer.");
  const octaves = Math.floor(semitones / 12);
  const d = semitones - 12 * octaves;
  const base = tuning === "equal" ? etRatio(d) : tuning === "just" ? parseFraction(justMajor[d]) : pythagorean(d).ratio;
  return base * 2 ** octaves;
};

export const middleC = (a4 = 440) => a4 * 2 ** (-9 / 12);

export const frequency = (tuning, semitones, a4 = 440) => middleC(a4) * ratioFor(tuning, semitones);

export const deviation = (tuning, semitones) => cents(ratioFor(tuning, semitones)) - 100 * semitones;

export const beatRate = (lower, upper, p, q) => Math.abs(q * upper - p * lower);

export const table = (a4 = 440) =>
  Array.from({ length: 12 }, (_, d) => {
    const pyt = pythagorean(d);
    return {
      degree: d,
      name: degreeName(d),
      etRatio: etRatio(d),
      etCents: cents(etRatio(d)),
      justFraction: justMajor[d],
      justCents: cents(ratioFor("just", d)),
      pythFraction: pyt.fraction,
      pythCents: cents(pyt.ratio),
      hz: { equal: frequency("equal", d, a4), just: frequency("just", d, a4), pythagorean: frequency("pythagorean", d, a4) },
    };
  });

/* ---------- site-only ---------- */

export const TUNING_LABELS = { equal: "Equal", just: "Just", pythagorean: "Pythagorean" };

/** Display names for the degrees above C, flats where a major-key reader expects them. */
export const NOTE_LABELS = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B", "C"];

/**
 * Intervals and chords to compare by ear. `pairs` lists the intervals whose beating we report:
 * [lower degree, upper degree, p, q] where the pure ratio is p/q.
 */
export const COMPARISONS = [
  { id: "M3", name: "Major third", notes: [0, 4], pairs: [[0, 4, 5, 4]] },
  { id: "P5", name: "Perfect fifth", notes: [0, 7], pairs: [[0, 7, 3, 2]] },
  { id: "m3", name: "Minor third", notes: [0, 3], pairs: [[0, 3, 6, 5]] },
  { id: "P4", name: "Perfect fourth", notes: [0, 5], pairs: [[0, 5, 4, 3]] },
  { id: "M6", name: "Major sixth", notes: [0, 9], pairs: [[0, 9, 5, 3]] },
  { id: "maj", name: "C major triad", notes: [0, 4, 7], pairs: [[0, 4, 5, 4], [0, 7, 3, 2]] },
  { id: "min", name: "C minor triad", notes: [0, 3, 7], pairs: [[0, 3, 6, 5], [0, 7, 3, 2]] },
];

const INTERVAL_NAMES = { 3: "minor third", 4: "major third", 5: "fourth", 7: "fifth", 9: "major sixth" };

/** Everything the compare panel shows for one comparison in one tuning. */
export const compare = (item, tuning, a4 = 440) => {
  const freqs = item.notes.map((d) => frequency(tuning, d, a4));
  const beats = item.pairs.map(([lo, hi, p, q]) => {
    const size = cents(ratioFor(tuning, hi) / ratioFor(tuning, lo));
    const pure = cents(p / q);
    return {
      label: INTERVAL_NAMES[hi - lo] ?? `${hi - lo} semitones`,
      size,
      offPure: size - pure,
      rate: beatRate(frequency(tuning, lo, a4), frequency(tuning, hi, a4), p, q),
    };
  });
  return { tuning, freqs, beats };
};

/** Human wording for a beat rate. */
export const describeBeats = (rate) => {
  if (rate < 0.05) return "pure: no beating";
  if (rate < 1) return `a slow wobble, once every ${(1 / rate).toFixed(1)} s`;
  return `beats ${rate.toFixed(1)} times a second`;
};

/**
 * Twelve pure fifths, stacked from C and folded into one octave: where each lands on the pitch
 * circle (in cents above C). The thirteenth point is B♯, a Pythagorean comma above C.
 */
export const fifthsSpiral = () =>
  Array.from({ length: 13 }, (_, k) => {
    const c = k * cents(3 / 2);
    return { k, pc: (7 * k) % 12, cents: c - 1200 * Math.floor(c / 1200 + 1e-12) };
  });

/** Computer-keyboard keys for the 13 on-screen keys, C to C, in the usual DAW layout. */
export const KEYMAP = ["a", "w", "s", "e", "d", "f", "t", "g", "y", "h", "u", "j", "k"];
