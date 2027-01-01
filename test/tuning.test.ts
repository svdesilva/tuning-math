import { test } from "node:test";
import assert from "node:assert/strict";
import { PYTHAGOREAN_COMMA, SYNTONIC_COMMA, beatRate, cents, deviation, etRatio, fifthsFor, frequency, middleC, parseFraction, pythagorean, ratioFor, table } from "../src/tuning.js";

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

test("ratios per tuning, including octaves", () => {
  assert.equal(ratioFor("just", 4), 1.25);
  assert.equal(ratioFor("pythagorean", 7), 1.5);
  assert.equal(ratioFor("equal", 12), 2);
  assert.equal(ratioFor("just", 16), 2.5);
  assert.equal(ratioFor("just", -8), 0.625);
  assert.throws(() => ratioFor("equal", 1.5));
});

test("frequencies share middle C and hit A4 in equal temperament", () => {
  assert.ok(Math.abs(middleC(440) - 261.6256) < 1e-4);
  assert.ok(Math.abs(frequency("equal", 9, 440) - 440) < 1e-9);
  assert.ok(Math.abs(frequency("just", 9, 440) - (middleC(440) * 5) / 3) < 1e-9);
  assert.ok(Math.abs(frequency("equal", 9, 415) - 415) < 1e-9);
});

test("deviation from equal temperament", () => {
  assert.ok(Math.abs(deviation("just", 4) + 13.686) < 1e-3);
  assert.ok(Math.abs(deviation("pythagorean", 4) - 7.82) < 1e-2);
  assert.ok(Math.abs(deviation("equal", 7)) < 1e-9);
});

test("beating: pure intervals are still, the equal major third beats about ten times a second", () => {
  const c = middleC(440);
  assert.ok(beatRate(c, c * 1.25, 5, 4) < 1e-9);
  const et = beatRate(c, frequency("equal", 4), 5, 4);
  assert.ok(Math.abs(et - 10.38) < 0.01, `${et}`);
  assert.ok(Math.abs(cents(SYNTONIC_COMMA) - 21.51) < 0.01);
});

test("the table has twelve rows that match the single-value functions", () => {
  const rows = table(440);
  assert.equal(rows.length, 12);
  assert.equal(rows[4]!.justFraction, "5/4");
  assert.equal(rows[4]!.pythFraction, "81/64");
  assert.ok(Math.abs(rows[7]!.justCents - 701.955) < 1e-3);
  assert.ok(Math.abs(rows[9]!.hz.equal - 440) < 1e-9);
});
