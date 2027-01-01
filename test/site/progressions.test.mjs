import { test } from "node:test";
import assert from "node:assert/strict";
import { PROGRESSIONS, arpOrder, wideFrequency } from "../../site/progressions.js";
import { frequency } from "../../site/tuning.js";
import { VOICES } from "../../site/voices.js";

test("every progression has four named chords with a bass and upper notes", () => {
  assert.equal(new Set(PROGRESSIONS.map((p) => p.id)).size, PROGRESSIONS.length);
  for (const p of PROGRESSIONS) {
    assert.equal(p.chords.length, 4);
    for (const [name, degrees] of p.chords) {
      assert.ok(name);
      assert.ok(degrees.length >= 4 && degrees.every(Number.isInteger));
    }
  }
});

test("wide degrees are octave shifts of the one-octave tuning", () => {
  for (const t of ["equal", "just", "pythagorean"]) {
    assert.ok(Math.abs(wideFrequency(frequency, t, 19, 440) - 2 * frequency(t, 7, 440)) < 1e-9);
    assert.ok(Math.abs(wideFrequency(frequency, t, -12, 440) - frequency(t, 0, 440) / 2) < 1e-9);
    assert.ok(Math.abs(wideFrequency(frequency, t, -5, 440) - frequency(t, 7, 440) / 2) < 1e-9);
  }
});

test("the arpeggio goes up and back down without repeating the ends", () => {
  assert.deepEqual(arpOrder(4, 8), [0, 1, 2, 3, 2, 1, 0, 1]);
  assert.deepEqual(arpOrder(1, 3), [0, 0, 0]);
});

test("the Jupiter pack is there", () => {
  assert.equal(VOICES.filter((v) => v.pack === "Jupiter").length, 5);
});
