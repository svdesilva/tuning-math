import { test } from "node:test";
import assert from "node:assert/strict";
import { PARTIALS, SAMPLE_RATE, decodeWav, demoBeats, demoSegments, encodeWav, estimateFrequency, renderDemo, renderTone } from "../src/wav.js";
import { frequency, tunings } from "../src/scale.js";

const near = (actual: number, expected: number, tol = 0.01, msg?: string): void =>
  assert.ok(Math.abs(actual - expected) < tol, `${msg ?? ""} expected ${expected}, got ${actual}`);

const ascii = (bytes: Uint8Array, from: number, to: number): string => String.fromCharCode(...bytes.subarray(from, to));
const u32 = (bytes: Uint8Array, at: number): number => (bytes[at]! | (bytes[at + 1]! << 8) | (bytes[at + 2]! << 16) | (bytes[at + 3]! << 24)) >>> 0;
const u16 = (bytes: Uint8Array, at: number): number => bytes[at]! | (bytes[at + 1]! << 8);

/** Beats per second heard in a signal: the spacing of the minima of its RMS envelope. */
const beatsPerSecond = (samples: Float64Array, sampleRate: number, windowSeconds = 0.004): number => {
  const w = Math.round(windowSeconds * sampleRate);
  const env: number[] = [];
  // Skip the 10 ms fades at each end, which are not beats.
  const skip = Math.round(0.02 * sampleRate);
  for (let at = skip; at + w <= samples.length - skip; at += w) {
    let sum = 0;
    for (let i = at; i < at + w; i += 1) sum += samples[i]! * samples[i]!;
    env.push(Math.sqrt(sum / w));
  }
  const peak = Math.max(...env);
  // One minimum per trough: the lowest window of each dip below 30% of the peak level, with
  // hysteresis (the trough ends once the envelope is back above 60%) so window ripple cannot split it.
  const minima: number[] = [];
  let trough: number | undefined;
  env.forEach((e, i) => {
    if (trough !== undefined && e > 0.6 * peak) {
      minima.push(trough);
      trough = undefined;
    } else if (e < 0.3 * peak && (trough === undefined || e < env[trough]!)) trough = i;
  });
  if (minima.length < 2) return 0;
  return ((minima.length - 1) / ((minima[minima.length - 1]! - minima[0]!) * w)) * sampleRate;
};

test("the header is a 44-byte canonical RIFF/WAVE PCM header for 16-bit mono", () => {
  const bytes = encodeWav(new Float64Array(1000), 44_100);
  assert.equal(bytes.length, 44 + 2000);
  assert.equal(ascii(bytes, 0, 4), "RIFF");
  assert.equal(u32(bytes, 4), 36 + 2000);
  assert.equal(ascii(bytes, 8, 12), "WAVE");
  assert.equal(ascii(bytes, 12, 16), "fmt ");
  assert.equal(u32(bytes, 16), 16);
  assert.equal(u16(bytes, 20), 1, "PCM");
  assert.equal(u16(bytes, 22), 1, "mono");
  assert.equal(u32(bytes, 24), 44_100, "sample rate");
  assert.equal(u32(bytes, 28), 88_200, "byte rate");
  assert.equal(u16(bytes, 32), 2, "block align");
  assert.equal(u16(bytes, 34), 16, "bits per sample");
  assert.equal(ascii(bytes, 36, 40), "data");
  assert.equal(u32(bytes, 40), 2000);
});

test("samples are little-endian Int16 and round-trip through decodeWav, with clipping", () => {
  const bytes = encodeWav([0, 1, -1, 0.5, 2, -2], 8000);
  assert.deepEqual([...bytes.subarray(44)], [0x00, 0x00, 0xff, 0x7f, 0x00, 0x80, 0x00, 0x40, 0xff, 0x7f, 0x00, 0x80]);
  const back = decodeWav(bytes);
  assert.equal(back.sampleRate, 8000);
  assert.equal(back.channels, 1);
  assert.equal(back.bitsPerSample, 16);
  assert.deepEqual([...back.samples].map((x) => Number(x.toFixed(4))), [0, 1, -1, 0.5, 1, -1]);
  assert.throws(() => decodeWav(new Uint8Array(44)), /RIFF/);
});

test("a tone has exactly seconds × sample rate samples, fades in and out, and peaks at the requested level", () => {
  const s = renderTone([440], 0.5, { partials: 1, peak: 0.8 });
  assert.equal(s.length, 22_050);
  assert.equal(Math.abs(s[0]!), 0);
  assert.equal(Math.abs(s[s.length - 1]!), 0);
  const peak = Math.max(...s.map(Math.abs));
  near(peak, 0.8, 0.001);
  // A chord is scaled to the same peak, so it never clips and is no louder than one note.
  const chord = renderTone([261.63, 329.63, 392], 0.2);
  near(Math.max(...chord.map(Math.abs)), 0.8, 1e-9);
});

test("the zero-crossing estimate recovers the pitch of a pure sine and of a harmonic tone", () => {
  near(estimateFrequency(renderTone([440], 1, { partials: 1 })), 440, 0.05);
  near(estimateFrequency(renderTone([261.63], 1, { partials: 1 })), 261.63, 0.05);
  near(estimateFrequency(renderTone([220], 1)), 220, 0.5, `${PARTIALS} partials`);
  assert.equal(estimateFrequency(new Float64Array(100)), 0);
});

test("partials above Nyquist are left out", () => {
  // 10 kHz: only the first two partials (10k, 20k) fit under 22.05 kHz, so the tone is nearly a sine.
  const s = renderTone([10_000], 0.1, { partials: 8, peak: 1 });
  near(estimateFrequency(s), 10_000, 5);
  // With 20 kHz present the wave has a kink per cycle; with 30 kHz left out it stays monotone between crossings.
  let turns = 0;
  for (let i = 2; i < s.length; i += 1) if (Math.sign(s[i]! - s[i - 1]!) !== Math.sign(s[i - 1]! - s[i - 2]!)) turns += 1;
  assert.ok(turns < 0.1 * 2 * 2 * 10_000 * 2, "no more turning points than two partials allow");
});

test("the coinciding partials of an equal-tempered third beat 10.38 times a second when rendered", () => {
  const c4 = frequency(tunings.et!, 60);
  const e4 = frequency(tunings.et!, 64);
  const s = renderTone([5 * c4, 4 * e4], 3, { partials: 1 });
  near(beatsPerSecond(s, SAMPLE_RATE), 10.38, 0.15);
  // The fifth's partials beat 0.89 times a second.
  const g4 = frequency(tunings.et!, 67);
  near(beatsPerSecond(renderTone([3 * c4, 2 * g4], 10, { partials: 1 }), SAMPLE_RATE), 0.89, 0.05);
  // A just third has nothing to beat: the envelope is flat.
  const just = tunings.just!;
  assert.equal(beatsPerSecond(renderTone([5 * frequency(just, 60), 4 * frequency(just, 64)], 3, { partials: 1 }), SAMPLE_RATE), 0);
});

test("the demo is one octave of notes, then the third, fifth and triad on the root", () => {
  const segments = demoSegments(tunings.just!, 60);
  assert.equal(segments.length, 16);
  assert.deepEqual(segments.slice(0, 3).map((s) => s.label), ["C4", "C#4", "D4"]);
  assert.equal(segments[12]!.label, "C5");
  near(segments[12]!.hz[0]!, 528, 1e-9); // 2 × 264
  assert.deepEqual(segments.slice(13).map((s) => s.label), ["major third", "fifth", "major triad"]);
  assert.deepEqual(segments[15]!.hz.map((f) => Math.round(f)), [264, 330, 396]);
  const audio = renderDemo(segments, SAMPLE_RATE, 0.05);
  const expected = segments.reduce((n, s) => n + Math.round(s.seconds * SAMPLE_RATE) + Math.round(0.05 * SAMPLE_RATE), 0);
  assert.equal(audio.length, expected);
  assert.throws(() => demoSegments(tunings.et!, 116), /root/);
});

test("the demo's summary beat rates come from the beats module", () => {
  const et = demoBeats(tunings.et!, 60);
  near(et.third!, 10.38);
  near(et.fifth!, 0.89);
  const just = demoBeats(tunings.just!, 60);
  near(just.third!, 0, 1e-9);
  near(just.fifth!, 0, 1e-9);
});

test("bad input is rejected", () => {
  assert.throws(() => renderTone([440], 0), /Duration/);
  assert.throws(() => renderTone([0], 1), /Frequency/);
  assert.throws(() => renderTone([440], 1, { partials: 0 }), /Partials/);
  assert.throws(() => renderTone([440], 1, { peak: 1.5 }), /Peak/);
  assert.throws(() => encodeWav([0], 0), /Sample rate/);
});
