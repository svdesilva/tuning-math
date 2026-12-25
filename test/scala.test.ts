import { test } from "node:test";
import assert from "node:assert/strict";
import { parseScala, toScala } from "../src/scala.js";
import { tunings } from "../src/scale.js";

const near = (actual: number, expected: number, tol = 1e-5, msg?: string): void =>
  assert.ok(Math.abs(actual - expected) < tol, `${msg ?? ""} expected ${expected}, got ${actual}`);

test("the file follows the Scala layout: comment, description, count, twelve notes ending on 2/1", () => {
  const lines = toScala(tunings.et!, "et.scl").split("\n");
  assert.equal(lines[0], "! et.scl");
  assert.equal(lines[1], "!");
  assert.equal(lines[2], "12-tone equal temperament (tuning-math)");
  assert.equal(lines[3], " 12");
  assert.equal(lines[4], "!");
  assert.equal(lines[16], " 2/1");
  assert.equal(lines[17], "", "the file ends with a newline");
  assert.equal(lines.length, 18);
});

test("equal temperament is eleven multiples of 100 cents and the octave", () => {
  const f = parseScala(toScala(tunings.et!));
  assert.deepEqual(f.notes, [
    "100.00000", "200.00000", "300.00000", "400.00000", "500.00000", "600.00000",
    "700.00000", "800.00000", "900.00000", "1000.00000", "1100.00000", "2/1",
  ]);
});

test("ratio-defined tunings export exact fractions, not rounded cents", () => {
  assert.deepEqual(parseScala(toScala(tunings.just!)).notes, [
    "16/15", "9/8", "6/5", "5/4", "4/3", "45/32", "3/2", "8/5", "5/3", "9/5", "15/8", "2/1",
  ]);
  assert.deepEqual(parseScala(toScala(tunings.pythagorean!)).notes, [
    "256/243", "9/8", "32/27", "81/64", "4/3", "729/512", "3/2", "128/81", "27/16", "16/9", "243/128", "2/1",
  ]);
});

test("cents values always carry a decimal point, which is how Scala tells them from ratios", () => {
  for (const t of [tunings.meantone!, tunings.werckmeister!, tunings.et!]) {
    const f = parseScala(toScala(t));
    for (const note of f.notes.slice(0, 11)) assert.match(note, /^\d+\.\d{5}$/, `${t.name}: ${note}`);
  }
  // Meantone's chromatic semitone, 76.049 cents, as the textbooks print it.
  assert.equal(parseScala(toScala(tunings.meantone!)).notes[0], "76.04900");
});

test("every tuning round-trips through its .scl file to within a hundred-thousandth of a cent", () => {
  for (const [key, t] of Object.entries(tunings)) {
    const f = parseScala(toScala(t, `${key}.scl`));
    assert.equal(f.description, `${t.name} (tuning-math)`);
    assert.equal(f.notes.length, 12);
    for (let degree = 1; degree < 12; degree += 1) near(f.cents[degree - 1]!, t.cents[degree]!, 1e-5, `${key} degree ${degree}`);
    near(f.cents[11]!, 1200, 1e-9, key);
  }
});

test("the parser follows the format: comments anywhere, trailing text ignored, count enforced", () => {
  const f = parseScala([
    "! a hand-written file",
    "Pentatonic, with comments",
    "! five notes",
    " 5",
    " 9/8 the major second",
    " 5/4",
    "! the fifth",
    " 3/2",
    " 5/3 ",
    " 2  an integer is a ratio over one",
  ].join("\n"));
  assert.equal(f.description, "Pentatonic, with comments");
  assert.deepEqual(f.notes, ["9/8", "5/4", "3/2", "5/3", "2"]);
  near(f.cents[0]!, 203.91, 0.01);
  near(f.cents[4]!, 1200, 1e-9);
  assert.throws(() => parseScala("desc\n 3\n 9/8\n 2/1\n"), /Expected 3 notes, found 2/);
  assert.throws(() => parseScala("desc\n x\n"), /Bad note count/);
  assert.throws(() => parseScala("desc\n 1\n 0/5\n"), /Bad ratio/);
  assert.throws(() => parseScala("desc\n 1\n 1.2.3\n"), /Bad cents/);
});

test("only twelve-note tunings and single-line file names are accepted", () => {
  assert.throws(() => toScala({ name: "pentatonic", cents: [0, 200, 400, 700, 900] }), /twelve-note/);
  assert.throws(() => toScala(tunings.et!, "two\nlines.scl"), /single line/);
});
