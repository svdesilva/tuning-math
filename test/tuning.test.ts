import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PURE_FIFTH_CENTS,
  PYTHAGOREAN_COMMA,
  SYNTONIC_COMMA,
  cents,
  convergents,
  etRatio,
  fifthsFor,
  fromFifthChain,
  majorThirds,
  nearestRatio,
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

const asFraction = (a: { num: number; den: number }): string => `${a.num}/${a.den}`;

/** Brute force: try every denominator up to maxDen with its two nearest numerators. */
const bruteNearest = (targetCents: number, maxDen: number): { num: number; den: number; err: number } => {
  const x = Math.pow(2, targetCents / 1200);
  let best = { num: 1, den: 1, err: Infinity };
  for (let den = 1; den <= maxDen; den++) {
    for (const num of [Math.floor(x * den), Math.ceil(x * den)]) {
      if (num < 1) continue;
      const err = Math.abs(cents(num / den) - targetCents);
      if (err < best.err - 1e-12) best = { num, den, err };
    }
  }
  return best;
};

test("pure intervals are recovered exactly from their cents", () => {
  const pure = ["3/2", "4/3", "5/4", "6/5", "7/4", "9/8", "16/15", "15/8", "2/1", "1/1"];
  for (const f of pure) {
    const best = nearestRatio(cents(parseFraction(f)), 32);
    assert.equal(asFraction(best), f);
    near(best.errorCents, 0, 1e-6, f);
  }
});

test("the equal-tempered major third: 5/4 is a convergent, 13.69 cents flat", () => {
  const cs = convergents(400, 32);
  assert.deepEqual(cs.map(asFraction), ["1/1", "4/3", "5/4", "29/23", "34/27"]);
  near(cs[2]!.errorCents, -13.69);
  // Convergents alternate flat and sharp of the target.
  for (let i = 1; i < cs.length; i++) assert.ok(Math.sign(cs[i]!.errorCents) !== Math.sign(cs[i - 1]!.errorCents));
});

test("the equal-tempered fifth sits 1.96 cents flat of 3/2", () => {
  const best = nearestRatio(700, 32);
  assert.equal(asFraction(best), "3/2");
  near(best.errorCents, 1.96);
});

test("Vincenzo Galilei's 18/17 is the best small fraction for the tempered semitone", () => {
  // Vincenzo Galilei's lute-fretting rule: each fret 1/18 of the remaining string.
  assert.equal(asFraction(nearestRatio(100, 20)), "18/17");
  assert.equal(asFraction(nearestRatio(100, 16)), "17/16");
});

test("semiconvergents are found when they beat the last convergent", () => {
  // The tempered major sixth: with denominators up to 16 the convergents stop at the just
  // 5/3 (15.64 cents flat), but the Pythagorean 27/16, a semiconvergent, is only 5.87 sharp.
  assert.deepEqual(convergents(900, 16).map(asFraction), ["1/1", "2/1", "5/3"]);
  const best = nearestRatio(900, 16);
  assert.equal(asFraction(best), "27/16");
  near(best.errorCents, 5.87);
});

test("when only the integer part fits, the other neighbour is still considered", () => {
  // 378.5 cents is about 1.244: with denominators up to 2, 3/2 is nearer than 1/1.
  assert.deepEqual(convergents(378.5, 2).map(asFraction), ["1/1"]);
  assert.equal(asFraction(nearestRatio(378.5, 2)), "3/2");
  // Far below unison only 0/1 fits as a convergent, so the answer is 1/maxDen.
  assert.equal(asFraction(nearestRatio(-6000, 4)), "1/4");
});

test("nearestRatio agrees with a brute-force search", () => {
  for (const maxDen of [1, 2, 5, 12, 31, 64, 100]) {
    for (let c = -1300; c <= 2500; c += 37.3) {
      const best = nearestRatio(c, maxDen);
      const brute = bruteNearest(c, maxDen);
      assert.ok(best.den <= maxDen);
      near(Math.abs(best.errorCents), brute.err, 1e-9, `${c} cents, maxDen ${maxDen}: ${asFraction(best)} vs ${asFraction(brute)}`);
    }
  }
});

test("intervals below unison come out as fractions under one", () => {
  assert.equal(asFraction(nearestRatio(-701.955, 10)), "2/3");
  assert.ok(convergents(-701.955, 10).every((c) => c.num > 0));
});

test("approximation rejects bad input", () => {
  assert.throws(() => nearestRatio(Number.NaN, 10), /finite/);
  assert.throws(() => nearestRatio(400, 0), /positive integer/);
  assert.throws(() => convergents(400, 2.5), /positive integer/);
});
