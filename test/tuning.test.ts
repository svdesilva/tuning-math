import { test } from "node:test";
import assert from "node:assert/strict";
import { PYTHAGOREAN_COMMA, cents, etRatio, fifthsFor, parseFraction, pythagorean } from "../src/tuning.js";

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
