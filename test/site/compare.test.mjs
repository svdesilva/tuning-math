import { test } from "node:test";
import assert from "node:assert/strict";
import { COMPARISONS, KEYMAP, NOTE_LABELS, PYTHAGOREAN_COMMA, cents, compare, describeBeats, fifthsSpiral } from "../../site/tuning.js";

const byId = (id) => COMPARISONS.find((c) => c.id === id);

test("just intervals are pure, equal ones beat", () => {
  for (const item of COMPARISONS) {
    for (const b of compare(item, "just").beats) assert.ok(b.rate < 1e-9 && Math.abs(b.offPure) < 1e-9, `${item.id} ${b.label}`);
  }
  const et = compare(byId("M3"), "equal").beats[0];
  assert.ok(Math.abs(et.offPure - 13.686) < 1e-3);
  assert.ok(Math.abs(et.rate - 10.38) < 0.01);
  const pyt = compare(byId("M3"), "pythagorean").beats[0];
  assert.ok(Math.abs(pyt.offPure - cents(81 / 80)) < 1e-9, "the Pythagorean third is a syntonic comma wide");
});

test("the Pythagorean fifth is pure; the triad reports both intervals", () => {
  assert.ok(compare(byId("P5"), "pythagorean").beats[0].rate < 1e-9);
  const triad = compare(byId("maj"), "equal", 440);
  assert.equal(triad.freqs.length, 3);
  assert.deepEqual(triad.beats.map((b) => b.label), ["major third", "fifth"]);
  assert.ok(triad.beats[1].rate > 0.5 && triad.beats[1].rate < 1, "an equal fifth at middle C wobbles slowly");
});

test("beat wording", () => {
  assert.equal(describeBeats(0), "pure: no beating");
  assert.equal(describeBeats(0.5), "a slow wobble, once every 2.0 s");
  assert.equal(describeBeats(10.38), "beats 10.4 times a second");
});

test("twelve fifths overshoot the octave by the Pythagorean comma", () => {
  const s = fifthsSpiral();
  assert.equal(s.length, 13);
  assert.deepEqual(s.map((p) => p.pc), [0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5, 0]);
  assert.ok(Math.abs(s[12].cents - cents(PYTHAGOREAN_COMMA)) < 1e-9);
  assert.ok(Math.abs(s[1].cents - 701.955) < 1e-3);
});

test("keyboard labels and keys cover C to C", () => {
  assert.equal(KEYMAP.length, 13);
  assert.equal(NOTE_LABELS.length, 13);
  assert.equal(new Set(KEYMAP).size, 13);
});
