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
