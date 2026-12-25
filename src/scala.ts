/**
 * Scala scale files (.scl), the tuning format read by most synths and samplers that can
 * retune (Surge, Pianoteq, Kontakt, Serum...). The format, from the Scala home page:
 * lines starting with `!` are comments, the first other line is a description, the next the
 * number of notes, then one note per line counted from the degree above 1/1 up to and
 * including the octave. A value with a decimal point is in cents; anything else is a ratio.
 */

import { type Tuning } from "./scale.js";

const CENTS_DECIMALS = 5;

/** One note in the .scl format: an exact ratio when there is one, otherwise cents. */
const sclNote = (t: Tuning, degree: number): string => {
  const ratio = t.ratios?.[degree];
  if (ratio !== undefined) return ratio;
  const c = t.cents[degree]!;
  // Scala tells cents from ratios by the decimal point, so cents must always carry one.
  return c.toFixed(CENTS_DECIMALS);
};

/**
 * The .scl text for a twelve-note tuning. Degrees 1..11 come from the tuning and the octave
 * is always written as the exact ratio 2/1; 1/1 is implicit, as the format requires.
 */
export const toScala = (t: Tuning, filename = "tuning.scl"): string => {
  if (t.cents.length !== 12) throw new Error(`Expected a twelve-note tuning, got ${t.cents.length} notes.`);
  if (/[\r\n]/.test(filename)) throw new Error("The file name must be a single line.");
  const lines = [`! ${filename}`, "!", `${t.name} (tuning-math)`, " 12", "!"];
  for (let degree = 1; degree < 12; degree += 1) lines.push(` ${sclNote(t, degree)}`);
  lines.push(" 2/1");
  return `${lines.join("\n")}\n`;
};

export interface ScalaFile {
  description: string;
  /** Each note as written in the file: a ratio or a cents value. */
  notes: string[];
  /** Each note in cents, with ratios converted. */
  cents: number[];
}

/**
 * Parse .scl text, the inverse of `toScala`, so files can be round-tripped and checked.
 * Follows the format's rules: `!` lines are comments, the note count must match, text after
 * a value is ignored, and a value with a decimal point is cents.
 */
export const parseScala = (text: string): ScalaFile => {
  const lines = text.split(/\r?\n/).filter((line) => !line.startsWith("!"));
  const [description = "", countLine, ...rest] = lines;
  const count = Number(countLine?.trim());
  if (!Number.isInteger(count) || count < 0) throw new Error(`Bad note count: ${countLine ?? "(missing)"}`);
  const notes = rest.map((line) => line.trim().split(/\s+/)[0] ?? "").filter((note) => note !== "");
  if (notes.length !== count) throw new Error(`Expected ${count} notes, found ${notes.length}.`);
  const cents = notes.map((note) => {
    if (note.includes(".")) {
      const c = Number(note);
      if (!Number.isFinite(c)) throw new Error(`Bad cents value: ${note}`);
      return c;
    }
    const [num, den = "1"] = note.split("/");
    const n = Number(num);
    const d = Number(den);
    if (!Number.isInteger(n) || !Number.isInteger(d) || n <= 0 || d <= 0) throw new Error(`Bad ratio: ${note}`);
    return 1200 * Math.log2(n / d);
  });
  return { description: description.trim(), notes, cents };
};
