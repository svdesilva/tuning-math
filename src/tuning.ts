/** Tuning math: cents, equal temperament, just intonation and Pythagorean ratios. */

export const cents = (ratio: number): number => 1200 * Math.log2(ratio);

export const etRatio = (semitones: number): number => Math.pow(2, semitones / 12);

/** Just intonation ratios for a major scale starting on C (degree 0 = unison). */
export const justMajor: Record<number, string> = {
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

export const parseFraction = (s: string): number => {
  const [num, den] = s.split("/").map((x) => Number(x));
  if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) {
    throw new Error(`Bad fraction: ${s}`);
  }
  return num / den;
};

/**
 * How many perfect fifths (3/2) to stack from C to reach a semitone, folded into
 * -5..6: F is one fifth down, F# six fifths up (the augmented fourth, 729/512).
 */
export const fifthsFor = (semitones: number): number => {
  const s = ((semitones % 12) + 12) % 12;
  const k = (7 * s) % 12; // 7 is its own inverse mod 12
  return k > 6 ? k - 12 : k;
};

/**
 * The Pythagorean ratio for a semitone above C, built only from pure fifths and
 * octaves, as an exact fraction of powers of 3 and 2.
 */
export const pythagorean = (semitones: number): { ratio: number; fraction: string; fifths: number } => {
  const k = fifthsFor(semitones);
  const power3 = 3n ** BigInt(Math.abs(k));
  let power2 = 1n;
  if (k >= 0) {
    // 3^k / 2^m with 2^m the largest power of two not above 3^k, so the ratio sits in [1, 2).
    while (power2 * 2n <= power3) power2 *= 2n;
    return { ratio: Number(power3) / Number(power2), fraction: `${power3}/${power2}`, fifths: k };
  }
  // 2^m / 3^|k| with 2^m the smallest power of two at least 3^|k|.
  while (power2 < power3) power2 *= 2n;
  return { ratio: Number(power2) / Number(power3), fraction: `${power2}/${power3}`, fifths: k };
};

/** The Pythagorean comma: twelve pure fifths overshoot seven octaves by this ratio. */
export const PYTHAGOREAN_COMMA = 531441 / 524288;

export const degreeName = (d: number): string => {
  const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  return names[((d % 12) + 12) % 12] ?? "?";
};

/** The syntonic comma: a Pythagorean major third (81/64) is this much wider than a just one (5/4). */
export const SYNTONIC_COMMA = 81 / 80;

export type Tuning = "equal" | "just" | "pythagorean";
export const TUNINGS: readonly Tuning[] = ["equal", "just", "pythagorean"];

/** Frequency ratio above C for a semitone count in a tuning; whole octaves multiply by 2. */
export const ratioFor = (tuning: Tuning, semitones: number): number => {
  if (!Number.isInteger(semitones)) throw new Error("Semitones must be an integer.");
  const octaves = Math.floor(semitones / 12);
  const d = semitones - 12 * octaves;
  const base = tuning === "equal" ? etRatio(d) : tuning === "just" ? parseFraction(justMajor[d]!) : pythagorean(d).ratio;
  return base * 2 ** octaves;
};

/** Middle C in equal temperament for a reference A4; every tuning here shares this C. */
export const middleC = (a4 = 440): number => a4 * 2 ** (-9 / 12);

/** Frequency in Hz of the note `semitones` above middle C, tuned from C. */
export const frequency = (tuning: Tuning, semitones: number, a4 = 440): number => middleC(a4) * ratioFor(tuning, semitones);

/** How far a degree sits from equal temperament, in cents (positive = sharp). */
export const deviation = (tuning: Tuning, semitones: number): number => cents(ratioFor(tuning, semitones)) - 100 * semitones;

/**
 * Beats per second between two sustained tones whose ratio is near p/q: the p-th harmonic
 * of the lower note against the q-th harmonic of the upper. 0 when the interval is pure.
 */
export const beatRate = (lower: number, upper: number, p: number, q: number): number => Math.abs(q * upper - p * lower);

export interface Row {
  degree: number;
  name: string;
  etRatio: number;
  etCents: number;
  justFraction: string;
  justCents: number;
  pythFraction: string;
  pythCents: number;
  /** Frequencies above middle C at the given A4. */
  hz: Record<Tuning, number>;
}

/** The twelve-degree comparison table the CLI prints and the website shows. */
export const table = (a4 = 440): Row[] =>
  Array.from({ length: 12 }, (_, d) => {
    const pyt = pythagorean(d);
    return {
      degree: d,
      name: degreeName(d),
      etRatio: etRatio(d),
      etCents: cents(etRatio(d)),
      justFraction: justMajor[d]!,
      justCents: cents(ratioFor("just", d)),
      pythFraction: pyt.fraction,
      pythCents: cents(pyt.ratio),
      hz: { equal: frequency("equal", d, a4), just: frequency("just", d, a4), pythagorean: frequency("pythagorean", d, a4) },
    };
  });
