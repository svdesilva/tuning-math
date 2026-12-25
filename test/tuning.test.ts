import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PURE_FIFTH_CENTS,
  PYTHAGOREAN_COMMA,
  SYNTONIC_COMMA,
  cents,
  etRatio,
  fifthsFor,
  fromFifthChain,
  majorThirds,
  parseFraction,
  pythagorean,
  quarterCommaMeantone,
  werckmeisterIII,
} from "../src/tuning.js";

const near = (actual: number, expected: number, tol = 0.01, msg?: string): void =>
  assert.ok(Math.abs(actual - expected) < tol, `${msg ?? ""} expected ${expected}, got ${actual}`);

test("equal temperament puts every semitone at 100 cents", () => {
  for (let s = 0; s <= 12; s++) assert.ok(Math.abs(cents(etRatio(s)) - 100 * s) < 1e-9);
});

test("the classic Pythagorean intervals come out exactly", () => {
  const expected: Record<number, string> = {
    0: "1/1",
    2: "9/8",
    4: "81/64",
    5: "4/3",
    6: "729/512",
    7: "3/2",
    9: "27/16",
    11: "243/128",
    1: "256/243",
    3: "32/27",
    8: "128/81",
    10: "16/9",
  };
  for (const [s, fraction] of Object.entries(expected)) assert.equal(pythagorean(Number(s)).fraction, fraction, `semitone ${s}`);
});

test("every Pythagorean ratio sits inside one octave", () => {
  for (let s = 0; s < 12; s++) {
    const { ratio } = pythagorean(s);
    assert.ok(ratio >= 1 && ratio < 2, `semitone ${s} gave ${ratio}`);
  }
});

test("the Pythagorean major third is the wide one, about 408 cents", () => {
  assert.ok(Math.abs(cents(pythagorean(4).ratio) - 407.82) < 0.01);
});

test("the comma is about 23.46 cents", () => {
  assert.ok(Math.abs(cents(PYTHAGOREAN_COMMA) - 23.46) < 0.01);
});

test("fifths fold into -5..6", () => {
  assert.equal(fifthsFor(7), 1);
  assert.equal(fifthsFor(5), -1);
  assert.equal(fifthsFor(6), 6);
  assert.equal(fifthsFor(-1), 5);
});

test("bad fractions are rejected", () => {
  assert.throws(() => parseFraction("3/0"));
  assert.throws(() => parseFraction("x/2"));
});

test("the syntonic comma is about 21.51 cents", () => {
  near(cents(SYNTONIC_COMMA), 21.51);
});

test("quarter-comma meantone matches the textbook cents values", () => {
  // C, C#, D, Eb, E, F, F#, G, G#, A, Bb, B
  const expected = [0, 76.05, 193.16, 310.26, 386.31, 503.42, 579.47, 696.58, 772.63, 889.74, 1006.84, 1082.89];
  expected.forEach((c, pc) => near(quarterCommaMeantone.cents[pc]!, c, 0.01, `pc ${pc}`));
});

test("a meantone fifth is a pure fifth less a quarter of the syntonic comma", () => {
  near(quarterCommaMeantone.cents[7]!, PURE_FIFTH_CENTS - cents(SYNTONIC_COMMA) / 4, 1e-9);
});

test("quarter-comma meantone: eight pure thirds, four diminished fourths, one wolf", () => {
  const thirds = majorThirds(quarterCommaMeantone);
  const pure = thirds.filter((c) => Math.abs(c - cents(5 / 4)) < 1e-9);
  const wide = thirds.filter((c) => Math.abs(c - 427.37) < 0.01);
  assert.equal(pure.length, 8);
  assert.equal(wide.length, 4);
  const wolf = quarterCommaMeantone.fifths.filter((f) => f.cents > 720);
  assert.equal(wolf.length, 1);
  assert.equal(wolf[0]!.from, 8, "the wolf starts on G#");
  near(wolf[0]!.cents, 737.64);
});

test("Werckmeister III matches the textbook cents values", () => {
  // C, C#, D, D#, E, F, F#, G, G#, A, A#, B
  const expected = [0, 90.22, 192.18, 294.13, 390.22, 498.04, 588.27, 696.09, 792.18, 888.27, 996.09, 1092.18];
  expected.forEach((c, pc) => near(werckmeisterIII.cents[pc]!, c, 0.01, `pc ${pc}`));
});

test("Werckmeister III tempers exactly C-G, G-D, D-A and B-F#", () => {
  const tempered = werckmeisterIII.fifths.filter((f) => Math.abs(f.cents - PURE_FIFTH_CENTS) > 1e-9);
  assert.deepEqual(tempered.map((f) => f.from).sort((a, b) => a - b), [0, 2, 7, 11]);
  for (const f of tempered) near(f.cents, PURE_FIFTH_CENTS - cents(PYTHAGOREAN_COMMA) / 4, 1e-9);
});

test("Werckmeister III gives each key its own third, from nearly pure to Pythagorean", () => {
  const thirds = majorThirds(werckmeisterIII);
  near(thirds[0]!, 390.22); // C-E, the sweetest
  near(thirds[6]!, 407.82); // F#-A#, a full Pythagorean ditone
  near(Math.min(...thirds), 390.22);
  near(Math.max(...thirds), 407.82);
});

test("every temperament's twelve fifths close seven octaves", () => {
  for (const t of [quarterCommaMeantone, werckmeisterIII]) {
    assert.equal(t.fifths.length, 12);
    near(t.fifths.reduce((sum, f) => sum + f.cents, 0), 8400, 1e-9, t.name);
    assert.equal(t.cents[0], 0);
    for (const c of t.cents) assert.ok(c >= 0 && c < 1200, `${t.name} gave ${c}`);
  }
});

test("a chain of 700-cent fifths is just equal temperament", () => {
  const et = fromFifthChain("ET", 5, new Array<number>(11).fill(700));
  et.cents.forEach((c, pc) => near(c, 100 * pc, 1e-9, `pc ${pc}`));
  assert.ok(majorThirds(et).every((c) => Math.abs(c - 400) < 1e-9));
});

test("a fifth chain must have eleven links", () => {
  assert.throws(() => fromFifthChain("short", 0, [700, 700]), /11 sizes/);
});
