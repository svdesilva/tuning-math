/**
 * Beat rates: what a piano tuner listens for. Two tones a near-just interval apart have
 * harmonic partials that almost coincide (the 5th partial of C4 and the 4th of E4 for a
 * major third) and the mistuning is heard as a beating at the difference of those two
 * partial frequencies. Pure intervals do not beat; tempered ones beat at a rate that
 * follows directly from the frequencies, which is how a temperament is set by ear.
 */

import { cents } from "./tuning.js";
import { type Tuning, frequency, noteName } from "./scale.js";

export interface Coincidence {
  /** Partial number of the lower note (1 is the fundamental). */
  lowerPartial: number;
  /** Partial number of the upper note. */
  upperPartial: number;
  /** Frequency of each partial in hertz. */
  lowerPartialHz: number;
  upperPartialHz: number;
  /** Beats per second: the absolute difference of the two partial frequencies. */
  beatsPerSecond: number;
  /** How far the interval is from the pure ratio lowerPartial:upperPartial; positive means wide. */
  offsetCents: number;
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

const checkHz = (hz: number, what: string): void => {
  if (!Number.isFinite(hz) || hz <= 0) throw new Error(`${what} must be a positive frequency in Hz, got ${hz}.`);
};

/** Partials a tuner can actually pick out by ear; higher ones only decide intervals with no simple ratio. */
const TUNER_MAX_PARTIAL = 8;

/**
 * Every pair of partials (up to `maxPartial` of each note) that lies within `toleranceCents`
 * of coinciding, lowest partials first. Multiples of a lower pair (6:4 above 3:2) are kept:
 * they beat at a multiple of the rate and are also audible.
 */
export const coincidences = (lowerHz: number, upperHz: number, maxPartial = 16, toleranceCents = 50): Coincidence[] => {
  checkHz(lowerHz, "The lower frequency");
  checkHz(upperHz, "The upper frequency");
  if (upperHz < lowerHz) throw new Error("The upper note must not be below the lower note.");
  if (!Number.isInteger(maxPartial) || maxPartial < 1) throw new Error(`maxPartial must be a positive integer, got ${maxPartial}.`);
  const out: Coincidence[] = [];
  for (let m = 1; m <= maxPartial; m += 1) {
    for (let n = 1; n <= maxPartial; n += 1) {
      const lowerPartialHz = m * lowerHz;
      const upperPartialHz = n * upperHz;
      const offsetCents = cents(upperPartialHz / lowerPartialHz);
      if (Math.abs(offsetCents) >= toleranceCents) continue;
      out.push({
        lowerPartial: m,
        upperPartial: n,
        lowerPartialHz,
        upperPartialHz,
        beatsPerSecond: Math.abs(upperPartialHz - lowerPartialHz),
        offsetCents,
      });
    }
  }
  return out;
};

/**
 * The beat rate a tuner would count for the interval: of the pairs of partials in lowest
 * terms that a tuner can hear (both at most the 8th), the one the interval is nearest to;
 * only when none comes within `toleranceCents` do higher partials up to `maxPartial` count.
 * So a Pythagorean third is a wide 5:4, not a near 14:11, and a wolf fifth is a very wide
 * 3:2. Returns `undefined` when nothing comes close, as for a quarter-tone.
 */
export const beatRate = (lowerHz: number, upperHz: number, maxPartial = 16, toleranceCents = 50): Coincidence | undefined => {
  const lowestTerms = coincidences(lowerHz, upperHz, maxPartial, toleranceCents).filter((c) => gcd(c.lowerPartial, c.upperPartial) === 1);
  const audible = lowestTerms.filter((c) => c.lowerPartial <= TUNER_MAX_PARTIAL && c.upperPartial <= TUNER_MAX_PARTIAL);
  const pool = audible.length > 0 ? audible : lowestTerms;
  return pool.reduce<Coincidence | undefined>(
    (best, c) => (best === undefined || Math.abs(c.offsetCents) < Math.abs(best.offsetCents) ? c : best),
    undefined,
  );
};

/** The beating of two MIDI notes in a tuning, with the frequencies that go with it. */
export interface NoteBeats {
  lower: { midi: number; name: string; hz: number };
  upper: { midi: number; name: string; hz: number };
  /** Size of the interval in cents. */
  intervalCents: number;
  beats: Coincidence | undefined;
}

export const noteBeats = (t: Tuning, lowerMidi: number, upperMidi: number, a4 = 440): NoteBeats => {
  if (upperMidi < lowerMidi) throw new Error("The upper note must not be below the lower note.");
  const lowerHz = frequency(t, lowerMidi, a4);
  const upperHz = frequency(t, upperMidi, a4);
  return {
    lower: { midi: lowerMidi, name: noteName(lowerMidi), hz: lowerHz },
    upper: { midi: upperMidi, name: noteName(upperMidi), hz: upperHz },
    intervalCents: cents(upperHz / lowerHz),
    beats: beatRate(lowerHz, upperHz),
  };
};

/** The intervals a tuner checks while setting a temperament, as semitones above the lower note. */
export const TUNER_INTERVALS: { name: string; semitones: number }[] = [
  { name: "M3", semitones: 4 },
  { name: "P4", semitones: 5 },
  { name: "P5", semitones: 7 },
  { name: "M6", semitones: 9 },
];

/**
 * A tuner's table: for each of the twelve notes from the root up, the beat rate of the major
 * third, fourth, fifth and major sixth above it. In equal temperament every column grows by
 * 2^(1/12) per semitone, the smooth "ladder" a tuner listens for; in just intonation most
 * cells are zero and a few are wolves.
 */
export const beatTable = (t: Tuning, root = 53, a4 = 440): { lower: NoteBeats["lower"]; intervals: NoteBeats[] }[] => {
  const top = 127 - 11 - Math.max(...TUNER_INTERVALS.map((iv) => iv.semitones));
  if (!Number.isInteger(root) || root < 0 || root > top) throw new Error(`The root must be a MIDI note from 0 to ${top} (${noteName(top)}), got ${root}.`);
  return Array.from({ length: 12 }, (_, i) => {
    const lower = root + i;
    const intervals = TUNER_INTERVALS.map((iv) => noteBeats(t, lower, lower + iv.semitones, a4));
    return { lower: intervals[0]!.lower, intervals };
  });
};
