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

/** The syntonic comma: four pure fifths overshoot a pure major third (plus two octaves) by 81/80. */
export const SYNTONIC_COMMA = 81 / 80;

/** A pure fifth (3/2) in cents, about 701.955. */
export const PURE_FIFTH_CENTS = cents(3 / 2);

/**
 * A twelve-note temperament described as a chain of fifths, the way tuners actually lay a
 * bearing: start on one note and tune eleven fifths upwards, each of a given size in cents.
 * The twelfth fifth, which closes the circle back to the starting note, is whatever is left over.
 */
export interface Temperament {
  name: string;
  /** Pitch of each semitone above C (index 0..11), in cents within one octave, C = 0. */
  cents: number[];
  /** The twelve fifths of the circle in cents, starting from the lowest note of the chain. */
  fifths: { from: number; cents: number }[];
}

const wrap = (c: number): number => ((c % 1200) + 1200) % 1200;

/**
 * Build a temperament from the semitone (0..11, C = 0) where the chain starts and the eleven
 * fifth sizes, in cents, tuned upwards from it.
 */
export const fromFifthChain = (name: string, start: number, sizes: number[]): Temperament => {
  if (sizes.length !== 11) throw new Error(`A chain of fifths needs 11 sizes, got ${sizes.length}.`);
  const raw: number[] = new Array<number>(12).fill(0);
  const fifths: { from: number; cents: number }[] = [];
  let pc = ((start % 12) + 12) % 12;
  let pitch = 0;
  raw[pc] = 0;
  for (const size of sizes) {
    fifths.push({ from: pc, cents: size });
    pitch += size;
    pc = (pc + 7) % 12;
    raw[pc] = pitch;
  }
  // Twelve fifths must span exactly seven octaves, so the closing fifth takes up the slack.
  fifths.push({ from: pc, cents: 8400 - pitch });
  const c = raw[0]!;
  return { name, cents: raw.map((p) => wrap(p - c)), fifths };
};

/**
 * Quarter-comma meantone: every fifth is narrowed by a quarter of the syntonic comma
 * (to 5^(1/4), about 696.58 cents) so that four fifths make a pure 5/4 major third.
 * The usual keyboard layout runs from E-flat to G-sharp, which leaves the wolf on G#-Eb.
 */
export const quarterCommaMeantone: Temperament = fromFifthChain(
  "Quarter-comma meantone",
  3,
  new Array<number>(11).fill(cents(Math.pow(5, 1 / 4))),
);

/**
 * Werckmeister III (1691): the fifths C-G, G-D, D-A and B-F# are each narrowed by a quarter
 * of the Pythagorean comma and the other eight are pure, so every key is usable but each
 * has its own colour.
 */
export const werckmeisterIII: Temperament = (() => {
  const t = PURE_FIFTH_CENTS - cents(PYTHAGOREAN_COMMA) / 4;
  const p = PURE_FIFTH_CENTS;
  //                                   C-G G-D D-A A-E E-B B-F# F#-C# C#-G# G#-D# D#-A# A#-F
  return fromFifthChain("Werckmeister III", 0, [t, t, t, p, p, t, p, p, p, p, p]);
})();

/** The major third (four semitones) above each pitch class of a temperament, in cents. */
export const majorThirds = (t: Temperament): number[] =>
  t.cents.map((c, pc) => wrap(t.cents[(pc + 4) % 12]! - c));

/** A ratio as an exact fraction, with its size in cents and its distance from a target. */
export interface RatioApproximation {
  num: number;
  den: number;
  /** Size of num/den in cents. */
  cents: number;
  /** cents(num/den) minus the target, so positive means the fraction is sharp. */
  errorCents: number;
}

const approximation = (num: number, den: number, targetCents: number): RatioApproximation => {
  const c = cents(num / den);
  return { num, den, cents: c, errorCents: c - targetCents };
};

const checkTarget = (targetCents: number, maxDen: number): void => {
  if (!Number.isFinite(targetCents)) throw new Error(`Cents must be a finite number, got ${targetCents}.`);
  if (!Number.isInteger(maxDen) || maxDen < 1) throw new Error(`Max denominator must be a positive integer, got ${maxDen}.`);
};

/** Convergents of 2^(cents/1200) up to maxDen, including a leading 0/1 for intervals below unison. */
const rawConvergents = (targetCents: number, maxDen: number): RatioApproximation[] => {
  checkTarget(targetCents, maxDen);
  const x = Math.pow(2, targetCents / 1200);
  const out: RatioApproximation[] = [];
  // h/k are successive convergents, seeded with 0/1 and 1/0.
  let [h0, k0, h1, k1] = [0, 1, 1, 0];
  let rest = x;
  for (let i = 0; i < 64; i += 1) {
    const a = Math.floor(rest);
    const [h2, k2] = [a * h1 + h0, a * k1 + k0];
    if (k2 > maxDen) break;
    out.push(approximation(h2, k2, targetCents));
    [h0, k0, h1, k1] = [h1, k1, h2, k2];
    const frac = rest - a;
    // Stop once the fraction is exact (to floating-point precision).
    if (frac < 1e-9 || Math.abs(h2 / k2 - x) < 1e-12 * x) break;
    rest = 1 / frac;
  }
  return out;
};

/**
 * The continued-fraction convergents of the ratio 2^(cents/1200) whose denominators do not
 * exceed `maxDen`. Each one is closer to the interval than any fraction with a smaller
 * denominator, and they alternate flat and sharp around the target.
 */
export const convergents = (targetCents: number, maxDen: number): RatioApproximation[] =>
  rawConvergents(targetCents, maxDen).filter((c) => c.num > 0);

/**
 * The fraction closest to an interval in cents among all fractions with denominator at most
 * `maxDen` (a Stern-Brocot / Farey search). The answer is either the last convergent or a
 * semiconvergent between the last two, whichever is nearer in cents.
 */
export const nearestRatio = (targetCents: number, maxDen: number): RatioApproximation => {
  const cs = rawConvergents(targetCents, maxDen);
  const last = cs[cs.length - 1]!;
  if (Math.abs(last.errorCents) < 1e-9) return last;
  // The convergent before `last`, or the 1/0 seed when only the first one fits.
  const prev = cs.length >= 2 ? cs[cs.length - 2]! : { num: 1, den: 0 };
  // Largest semiconvergent (prev + j * last) that still fits under maxDen: it sits on the
  // other side of the target, so it is the only other candidate for the nearest fraction.
  const j = Math.floor((maxDen - prev.den) / last.den);
  const semi = approximation(prev.num + j * last.num, prev.den + j * last.den, targetCents);
  return Math.abs(semi.errorCents) < Math.abs(last.errorCents) ? semi : last;
};

export const degreeName = (d: number): string => {
  const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  return names[((d % 12) + 12) % 12] ?? "?";
};
