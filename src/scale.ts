/** Concert pitch: MIDI note numbers and frequencies in hertz for any of the tunings. */

import {
  type Temperament,
  cents,
  degreeName,
  justMajor,
  parseFraction,
  pythagorean,
  quarterCommaMeantone,
  werckmeisterIII,
} from "./tuning.js";

/** A twelve-note tuning as cents above C within one octave (index 0 = C, 9 = A). */
export interface Tuning {
  name: string;
  cents: number[];
  /** Exact fractions for each degree, when the tuning is defined by ratios rather than by cents. */
  ratios?: string[];
}

const fromTemperament = (t: Temperament): Tuning => ({ name: t.name, cents: [...t.cents] });

/** The tunings the CLI knows, by the short names used on the command line. */
export const tunings: Record<string, Tuning> = {
  et: { name: "12-tone equal temperament", cents: Array.from({ length: 12 }, (_, d) => 100 * d) },
  just: {
    name: "Just intonation (5-limit, C major)",
    cents: Array.from({ length: 12 }, (_, d) => cents(parseFraction(justMajor[d] ?? "1/1"))),
    ratios: Array.from({ length: 12 }, (_, d) => justMajor[d] ?? "1/1"),
  },
  pythagorean: {
    name: "Pythagorean",
    cents: Array.from({ length: 12 }, (_, d) => cents(pythagorean(d).ratio)),
    ratios: Array.from({ length: 12 }, (_, d) => pythagorean(d).fraction),
  },
  meantone: fromTemperament(quarterCommaMeantone),
  werckmeister: fromTemperament(werckmeisterIII),
};

/** Look a tuning up by its short name, case-insensitively. */
export const tuning = (name: string): Tuning => {
  const t = tunings[name.toLowerCase()];
  if (!t) throw new Error(`Unknown tuning: ${name}. Choose one of ${Object.keys(tunings).join(", ")}.`);
  return t;
};

const MIDI_A4 = 69;

const checkMidi = (midi: number): void => {
  if (!Number.isInteger(midi) || midi < 0 || midi > 127) throw new Error(`MIDI note must be an integer from 0 to 127, got ${midi}.`);
};

const checkA4 = (a4: number): void => {
  if (!Number.isFinite(a4) || a4 <= 0) throw new Error(`A4 must be a positive frequency in Hz, got ${a4}.`);
};

/** Scientific pitch notation for a MIDI note: 60 is C4, 69 is A4, 0 is C-1. */
export const noteName = (midi: number): string => `${degreeName(midi)}${Math.floor(midi / 12) - 1}`;

/**
 * Parse a note as a MIDI number ("60") or in scientific pitch notation ("C4", "F#3", "Bb3",
 * "C-1"). Sharps and flats are the ASCII `#` and `b`.
 */
export const parseNote = (raw: string): number => {
  const asNumber = Number(raw);
  if (raw.trim() !== "" && Number.isFinite(asNumber)) {
    checkMidi(asNumber);
    return asNumber;
  }
  const m = /^([A-Ga-g])([#b]?)(-?\d+)$/.exec(raw.trim());
  if (!m) throw new Error(`Bad note: ${raw}. Use a MIDI number (60) or a name like C4, F#3 or Bb3.`);
  const letters: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const pc = letters[m[1]!.toUpperCase()]! + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
  const midi = 12 * (Number(m[3]) + 1) + pc;
  checkMidi(midi);
  return midi;
};

/**
 * The frequency of a MIDI note in a tuning. The tuning is anchored to A4 (MIDI 69), the note
 * orchestras tune to, so every other note sits at its tuning's distance from A rather than
 * from C: in just intonation with A4 = 440 Hz, C4 is 440 × 3/5 = 264 Hz.
 */
export const frequency = (t: Tuning, midi: number, a4 = 440): number => {
  checkMidi(midi);
  checkA4(a4);
  const pc = ((midi % 12) + 12) % 12;
  const octaves = Math.floor(midi / 12) - Math.floor(MIDI_A4 / 12);
  const fromA = (t.cents[pc]! - t.cents[9]!) / 1200;
  return a4 * Math.pow(2, fromA + octaves);
};

export interface ScaleNote {
  midi: number;
  /** Scientific pitch name, such as "C#4". */
  name: string;
  /** Cents above the root of the scale. */
  cents: number;
  hz: number;
  /** What the same MIDI note would be in equal temperament at the same A4. */
  etHz: number;
  /** Cents sharp (positive) or flat of equal temperament. */
  offsetCents: number;
}

/**
 * The thirteen notes from a root up to and including its octave, with frequencies in the
 * tuning and in equal temperament at the same reference pitch.
 */
export const scale = (t: Tuning, root = 60, a4 = 440): ScaleNote[] => {
  checkMidi(root);
  if (root > 115) throw new Error(`The root must be at most 115 (G8) so the octave fits in MIDI, got ${root}.`);
  const rootHz = frequency(t, root, a4);
  return Array.from({ length: 13 }, (_, i) => {
    const midi = root + i;
    const hz = frequency(t, midi, a4);
    const etHz = frequency(tunings.et!, midi, a4);
    return { midi, name: noteName(midi), cents: cents(hz / rootHz), hz, etHz, offsetCents: cents(hz / etHz) };
  });
};
