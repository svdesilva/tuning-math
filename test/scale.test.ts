import { test } from "node:test";
import assert from "node:assert/strict";
import { frequency, noteName, parseNote, scale, tuning, tunings } from "../src/scale.js";
import { cents } from "../src/tuning.js";

const near = (actual: number, expected: number, tol = 0.01, msg?: string): void =>
  assert.ok(Math.abs(actual - expected) < tol, `${msg ?? ""} expected ${expected}, got ${actual}`);

test("equal temperament at A4 = 440: middle C is 261.63 Hz and A4 is exactly 440", () => {
  near(frequency(tunings.et!, 60), 261.63);
  assert.equal(frequency(tunings.et!, 69), 440);
  near(frequency(tunings.et!, 81), 880, 1e-9);
  near(frequency(tunings.et!, 0), 8.18); // C-1, the bottom of MIDI
  near(frequency(tunings.et!, 127), 12543.85);
});

test("a different reference pitch scales everything", () => {
  near(frequency(tunings.et!, 60, 432), 256.87);
  near(frequency(tunings.et!, 69, 415), 415, 1e-9); // Baroque pitch
  for (let midi = 0; midi <= 127; midi += 7) near(frequency(tunings.et!, midi, 442) / frequency(tunings.et!, midi, 440), 442 / 440, 1e-12);
});

test("just intonation anchored to A = 440 gives the classic C = 264, E = 330, G = 396", () => {
  const just = tunings.just!;
  near(frequency(just, 60), 264, 1e-9); // 440 × 3/5
  near(frequency(just, 64), 330, 1e-9); // 440 × 3/4
  near(frequency(just, 67), 396, 1e-9); // 440 × 9/10
  near(frequency(just, 69), 440, 1e-9);
});

test("Pythagorean: D and E are pure fifth and fourth below A, C is 440 × 16/27", () => {
  const p = tunings.pythagorean!;
  near(frequency(p, 62), 440 * (2 / 3), 1e-9);
  near(frequency(p, 64), 330, 1e-9);
  near(frequency(p, 60), 440 * (16 / 27), 1e-9);
});

test("meantone major thirds are pure 5/4, whatever the reference", () => {
  for (const a4 of [415, 440, 442]) {
    near(frequency(tunings.meantone!, 64, a4) / frequency(tunings.meantone!, 60, a4), 5 / 4, 1e-9);
  }
  // Werckmeister's C-E is 390.22 cents, the sweetest third of that temperament.
  near(cents(frequency(tunings.werckmeister!, 64) / frequency(tunings.werckmeister!, 60)), 390.22);
});

test("every tuning doubles at the octave and agrees on A4", () => {
  for (const t of Object.values(tunings)) {
    assert.equal(frequency(t, 69), 440, t.name);
    for (let midi = 0; midi <= 115; midi += 5) near(frequency(t, midi + 12) / frequency(t, midi), 2, 1e-12, `${t.name} ${midi}`);
  }
});

test("note names follow scientific pitch notation", () => {
  assert.equal(noteName(60), "C4");
  assert.equal(noteName(69), "A4");
  assert.equal(noteName(61), "C#4");
  assert.equal(noteName(0), "C-1");
  assert.equal(noteName(127), "G9");
  assert.equal(noteName(59), "B3");
});

test("notes parse as MIDI numbers or names, with sharps and flats", () => {
  assert.equal(parseNote("60"), 60);
  assert.equal(parseNote("C4"), 60);
  assert.equal(parseNote("c4"), 60);
  assert.equal(parseNote("A4"), 69);
  assert.equal(parseNote("F#3"), 54);
  assert.equal(parseNote("Bb3"), 58);
  assert.equal(parseNote("C-1"), 0);
  assert.equal(parseNote("G9"), 127);
  assert.equal(parseNote("Cb4"), 59);
  assert.equal(parseNote("B#3"), 60);
  for (let midi = 0; midi <= 127; midi += 1) assert.equal(parseNote(noteName(midi)), midi);
});

test("bad notes and frequencies are rejected", () => {
  assert.throws(() => parseNote("H4"), /Bad note/);
  assert.throws(() => parseNote("C"), /Bad note/);
  assert.throws(() => parseNote("128"), /0 to 127/);
  assert.throws(() => parseNote("G#9"), /0 to 127/);
  assert.throws(() => parseNote("60.5"), /0 to 127/);
  assert.throws(() => frequency(tunings.et!, -1), /0 to 127/);
  assert.throws(() => frequency(tunings.et!, 60, 0), /positive frequency/);
  assert.throws(() => frequency(tunings.et!, 60, Number.NaN), /positive frequency/);
});

test("tunings are found by short name, case-insensitively", () => {
  assert.equal(tuning("ET").name, "12-tone equal temperament");
  assert.equal(tuning("meantone").name, "Quarter-comma meantone");
  assert.throws(() => tuning("ptolemy"), /Unknown tuning: ptolemy/);
  for (const t of Object.values(tunings)) {
    assert.equal(t.cents.length, 12);
    assert.equal(t.cents[0], 0);
  }
});

test("a scale runs from the root to its octave, thirteen notes", () => {
  const s = scale(tunings.just!);
  assert.equal(s.length, 13);
  assert.deepEqual(s.map((n) => n.midi), Array.from({ length: 13 }, (_, i) => 60 + i));
  assert.equal(s[0]!.name, "C4");
  assert.equal(s[12]!.name, "C5");
  near(s[0]!.cents, 0, 1e-9);
  near(s[12]!.cents, 1200, 1e-9);
  near(s[12]!.hz, 2 * s[0]!.hz, 1e-9);
  // The just major third is 13.69 cents flat of ET; C itself is 15.64 sharp (264 vs 261.63).
  near(s[4]!.cents, 386.31);
  near(s[0]!.offsetCents, 15.64);
  near(s[4]!.offsetCents, 15.64 - 13.69);
  near(s[9]!.offsetCents, 0, 1e-9); // A4 is the anchor
});

test("equal temperament is never offset from itself, at any reference", () => {
  for (const n of scale(tunings.et!, 48, 432)) {
    near(n.offsetCents, 0, 1e-9, n.name);
    near(n.cents, 100 * (n.midi - 48), 1e-9, n.name);
  }
});

test("the root must leave room for the octave", () => {
  assert.equal(scale(tunings.et!, 115).at(-1)!.midi, 127);
  assert.throws(() => scale(tunings.et!, 116), /at most 115/);
  assert.throws(() => scale(tunings.et!, -1), /0 to 127/);
});
