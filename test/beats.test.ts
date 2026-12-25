import { test } from "node:test";
import assert from "node:assert/strict";
import { TUNER_INTERVALS, beatRate, beatTable, coincidences, noteBeats } from "../src/beats.js";
import { frequency, parseNote, tunings } from "../src/scale.js";

const near = (actual: number, expected: number, tol = 0.01, msg?: string): void =>
  assert.ok(Math.abs(actual - expected) < tol, `${msg ?? ""} expected ${expected}, got ${actual}`);

const et = tunings.et!;
const hz = (note: string, t = et): number => frequency(t, parseNote(note));

test("the equal-tempered major third C4-E4 beats 10.38 times a second between partials 5 and 4", () => {
  const b = beatRate(hz("C4"), hz("E4"))!;
  assert.equal(b.lowerPartial, 5);
  assert.equal(b.upperPartial, 4);
  near(b.lowerPartialHz, 1308.13);
  near(b.upperPartialHz, 1318.51);
  near(b.beatsPerSecond, 10.38);
  near(b.offsetCents, 13.69); // wide of 5/4 by the usual 13.69 cents
});

test("the equal-tempered fifth C4-G4 beats 0.89 times a second, narrow", () => {
  const b = beatRate(hz("C4"), hz("G4"))!;
  assert.equal(`${b.lowerPartial}:${b.upperPartial}`, "3:2");
  near(b.beatsPerSecond, 0.89);
  near(b.offsetCents, -1.96);
});

test("the tuner's rules of thumb for the temperament octave: F3-A3 about 7, F3-C4 about 0.6, F3-D4 about 8", () => {
  near(beatRate(hz("F3"), hz("A3"))!.beatsPerSecond, 6.93);
  near(beatRate(hz("F3"), hz("A#3"))!.beatsPerSecond, 0.79);
  near(beatRate(hz("F3"), hz("C4"))!.beatsPerSecond, 0.59);
  near(beatRate(hz("F3"), hz("D4"))!.beatsPerSecond, 7.92);
});

test("in equal temperament every interval's beat rate rises by 2^(1/12) per semitone", () => {
  const rows = beatTable(et, parseNote("F3"));
  assert.equal(rows.length, 12);
  assert.equal(rows[0]!.lower.name, "F3");
  assert.equal(rows[11]!.lower.name, "E4");
  assert.equal(rows[7]!.intervals[0]!.upper.name, "E4"); // C4's major third
  for (let i = 1; i < 12; i += 1) {
    TUNER_INTERVALS.forEach((_, k) => {
      const ratio = rows[i]!.intervals[k]!.beats!.beatsPerSecond / rows[i - 1]!.intervals[k]!.beats!.beatsPerSecond;
      near(ratio, Math.pow(2, 1 / 12), 1e-9, `${rows[i]!.lower.name} ${TUNER_INTERVALS[k]!.name}`);
    });
  }
});

test("just intonation: C-E and C-G are beatless, and D-A is the 40/27 wolf beating 11 times a second", () => {
  const just = tunings.just!;
  near(beatRate(hz("C4", just), hz("E4", just))!.beatsPerSecond, 0, 1e-9);
  near(beatRate(hz("C4", just), hz("G4", just))!.beatsPerSecond, 0, 1e-9);
  near(beatRate(hz("C4", just), hz("A4", just))!.beatsPerSecond, 0, 1e-9);
  const wolf = beatRate(hz("D4", just), hz("A4", just))!;
  assert.equal(`${wolf.lowerPartial}:${wolf.upperPartial}`, "3:2");
  near(wolf.beatsPerSecond, 11, 1e-9); // 3 × 297 − 2 × 440
  near(wolf.offsetCents, -21.51); // a syntonic comma narrow
});

test("quarter-comma meantone: pure thirds, fifths beating 2.45 at C4, and a howling wolf G#-Eb", () => {
  const mt = tunings.meantone!;
  near(beatRate(hz("C4", mt), hz("E4", mt))!.beatsPerSecond, 0, 1e-6);
  near(beatRate(hz("C4", mt), hz("G4", mt))!.beatsPerSecond, 2.45);
  const wolf = beatRate(hz("G#3", mt), hz("D#4", mt))!;
  assert.equal(`${wolf.lowerPartial}:${wolf.upperPartial}`, "3:2", "the wolf is still heard as a (very wide) fifth");
  near(wolf.offsetCents, 35.68);
  near(wolf.beatsPerSecond, 12.85);
});

test("a Pythagorean third is a wide 5:4 (a syntonic comma), not a nearby high-partial ratio", () => {
  const p = tunings.pythagorean!;
  const b = beatRate(hz("C4", p), hz("E4", p))!;
  assert.equal(`${b.lowerPartial}:${b.upperPartial}`, "5:4");
  near(b.offsetCents, 21.51);
  near(b.beatsPerSecond, 16.3); // 5 × 260.74 − 4 × 330
});

test("intervals with no simple ratio fall back to higher partials, or to nothing at all", () => {
  const semitone = beatRate(hz("C4"), hz("C#4"))!;
  assert.equal(`${semitone.lowerPartial}:${semitone.upperPartial}`, "16:15");
  near(semitone.beatsPerSecond, 28.27);
  const neutralSecond = beatRate(100, 100 * Math.pow(2, 150 / 1200))!;
  assert.equal(`${neutralSecond.lowerPartial}:${neutralSecond.upperPartial}`, "12:11");
  assert.equal(beatRate(100, 100 * Math.pow(2, 55 / 1200)), undefined);
  assert.equal(beatRate(100, 100 * Math.pow(2, 100 / 1200), 8), undefined, "nothing up to the 8th partial is near a semitone");
});

test("unisons and octaves do not beat; a detuned unison beats at the frequency difference", () => {
  assert.equal(beatRate(440, 440)!.beatsPerSecond, 0);
  const octave = beatRate(220, 440)!;
  assert.equal(`${octave.lowerPartial}:${octave.upperPartial}`, "2:1");
  assert.equal(octave.beatsPerSecond, 0);
  const detuned = beatRate(440, 443)!;
  assert.equal(`${detuned.lowerPartial}:${detuned.upperPartial}`, "1:1");
  near(detuned.beatsPerSecond, 3, 1e-9);
});

test("coincidences list the multiples too, lowest partials first, all with the same offset for one interval", () => {
  const all = coincidences(hz("C4"), hz("G4"));
  const pairs = all.map((c) => `${c.lowerPartial}:${c.upperPartial}`);
  assert.deepEqual(pairs.filter((p) => ["3:2", "6:4", "9:6", "12:8", "15:10"].includes(p)), ["3:2", "6:4", "9:6", "12:8", "15:10"]);
  for (const c of all.filter((c) => c.upperPartial * 3 === c.lowerPartial * 2)) {
    near(c.offsetCents, -1.96);
    near(c.beatsPerSecond, 0.886 * (c.lowerPartial / 3), 0.01);
  }
  for (let i = 1; i < all.length; i += 1) assert.ok(all[i]!.lowerPartial >= all[i - 1]!.lowerPartial);
});

test("noteBeats carries note names and frequencies, and the table follows the tuner's four intervals", () => {
  const b = noteBeats(et, 60, 64);
  assert.equal(b.lower.name, "C4");
  assert.equal(b.upper.name, "E4");
  near(b.lower.hz, 261.63);
  near(b.intervalCents, 400, 1e-9);
  assert.deepEqual(
    TUNER_INTERVALS.map((iv) => iv.name),
    ["M3", "P4", "P5", "M6"],
  );
  assert.deepEqual(beatTable(et, 60)[0]!.intervals.map((iv) => iv.upper.name), ["E4", "F4", "G4", "A4"]);
});

test("bad input is rejected", () => {
  assert.throws(() => beatRate(0, 440), /positive frequency/);
  assert.throws(() => beatRate(440, -1), /positive frequency/);
  assert.throws(() => beatRate(440, 220), /upper note/);
  assert.throws(() => coincidences(220, 440, 0), /maxPartial/);
  assert.throws(() => noteBeats(et, 64, 60), /upper note/);
  assert.throws(() => beatTable(et, 108), /root/);
  assert.throws(() => beatTable(et, -1), /root/);
  assert.equal(beatTable(et, 107).length, 12);
});
