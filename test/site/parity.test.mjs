// The browser module must agree with the TypeScript library the CLI uses.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as web from "../../site/tuning.js";
import * as lib from "../../src/tuning.ts";

const outcome = (fn) => {
  try {
    return { ok: fn() };
  } catch (e) {
    return { err: e.message };
  }
};

test("the table the CLI prints is the table the site shows", () => {
  for (const a4 of [415, 430, 432, 440, 442, 466, 440.5]) assert.deepEqual(web.table(a4), lib.table(a4), `A4 = ${a4}`);
});

test("single-value functions agree for every degree across three octaves", () => {
  for (let s = -12; s <= 24; s += 1) {
    assert.equal(web.fifthsFor(s), lib.fifthsFor(s));
    assert.deepEqual(web.pythagorean(s), lib.pythagorean(s));
    assert.equal(web.degreeName(s), lib.degreeName(s));
    assert.equal(web.etRatio(s), lib.etRatio(s));
    for (const t of lib.TUNINGS) {
      assert.equal(web.ratioFor(t, s), lib.ratioFor(t, s), `${t} ${s}`);
      assert.equal(web.deviation(t, s), lib.deviation(t, s));
      assert.equal(web.frequency(t, s, 442), lib.frequency(t, s, 442));
    }
  }
});

test("constants, beats and errors agree", () => {
  assert.equal(web.PYTHAGOREAN_COMMA, lib.PYTHAGOREAN_COMMA);
  assert.equal(web.SYNTONIC_COMMA, lib.SYNTONIC_COMMA);
  assert.deepEqual(web.TUNINGS, [...lib.TUNINGS]);
  assert.deepEqual(web.justMajor, lib.justMajor);
  assert.equal(web.middleC(415), lib.middleC(415));
  assert.equal(web.beatRate(261.6, 329.6, 5, 4), lib.beatRate(261.6, 329.6, 5, 4));
  for (const s of ["3/2", "3/0", "x/2", "7"]) assert.deepEqual(outcome(() => web.parseFraction(s)), outcome(() => lib.parseFraction(s)));
  assert.deepEqual(outcome(() => web.ratioFor("just", 0.5)), outcome(() => lib.ratioFor("just", 0.5)));
});
