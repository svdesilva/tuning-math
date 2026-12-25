/**
 * A WAV renderer so the tunings can be heard: additive sine partials with a string-like
 * 1/n spectrum (so tempered thirds and fifths beat audibly), written as 16-bit PCM in a
 * hand-built RIFF/WAVE container. No dependencies, nothing but arithmetic and bytes.
 */

import { type Tuning, frequency, noteName } from "./scale.js";
import { beatRate } from "./beats.js";

export const SAMPLE_RATE = 44_100;

/** Harmonic partials per tone (amplitude 1/n), enough for the 5:4 and 3:2 coincidences to sound. */
export const PARTIALS = 8;

const FADE_SECONDS = 0.01;

const checkPositive = (x: number, what: string): void => {
  if (!Number.isFinite(x) || x <= 0) throw new Error(`${what} must be positive, got ${x}.`);
};

/**
 * One tone or chord: every frequency gets `partials` harmonics at amplitude 1/n, summed,
 * with a 10 ms fade at each end so segments join without clicks. The result is scaled so
 * its loudest sample is exactly `peak`, so chords are no louder than single notes.
 */
export const renderTone = (
  hz: number[],
  seconds: number,
  { sampleRate = SAMPLE_RATE, partials = PARTIALS, peak = 0.8 }: { sampleRate?: number; partials?: number; peak?: number } = {},
): Float64Array => {
  checkPositive(seconds, "Duration");
  checkPositive(sampleRate, "Sample rate");
  if (!Number.isInteger(partials) || partials < 1) throw new Error(`Partials must be a positive integer, got ${partials}.`);
  if (!(peak > 0 && peak <= 1)) throw new Error(`Peak must be in (0, 1], got ${peak}.`);
  hz.forEach((f) => checkPositive(f, "Frequency"));
  const n = Math.round(seconds * sampleRate);
  const out = new Float64Array(n);
  const nyquist = sampleRate / 2;
  for (const f of hz) {
    for (let k = 1; k <= partials; k += 1) {
      const fk = f * k;
      if (fk >= nyquist) break; // no aliasing above Nyquist
      const step = (2 * Math.PI * fk) / sampleRate;
      for (let i = 0; i < n; i += 1) out[i]! += Math.sin(step * i) / k;
    }
  }
  const fade = Math.min(Math.round(FADE_SECONDS * sampleRate), Math.floor(n / 2));
  let loudest = 0;
  for (let i = 0; i < n; i += 1) {
    const env = i < fade ? i / fade : i >= n - fade ? (n - 1 - i) / fade : 1;
    out[i]! *= env;
    loudest = Math.max(loudest, Math.abs(out[i]!));
  }
  const gain = loudest > 0 ? peak / loudest : 0;
  for (let i = 0; i < n; i += 1) out[i]! *= gain;
  return out;
};

const ascii = (s: string): number[] => [...s].map((c) => c.charCodeAt(0));
const u32le = (n: number): number[] => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];
const u16le = (n: number): number[] => [n & 0xff, (n >>> 8) & 0xff];

/** The bytes of a 16-bit mono PCM WAV file: samples in [-1, 1] are clipped and scaled to Int16. */
export const encodeWav = (samples: ArrayLike<number>, sampleRate = SAMPLE_RATE): Uint8Array => {
  checkPositive(sampleRate, "Sample rate");
  const dataBytes = samples.length * 2;
  const header = [
    ...ascii("RIFF"), ...u32le(36 + dataBytes), ...ascii("WAVE"),
    ...ascii("fmt "), ...u32le(16), ...u16le(1), ...u16le(1), // PCM, mono
    ...u32le(sampleRate), ...u32le(sampleRate * 2), ...u16le(2), ...u16le(16), // byte rate, block align, bits
    ...ascii("data"), ...u32le(dataBytes),
  ];
  const bytes = new Uint8Array(header.length + dataBytes);
  bytes.set(header);
  const view = new DataView(bytes.buffer, header.length);
  for (let i = 0; i < samples.length; i += 1) {
    const x = Math.max(-1, Math.min(1, samples[i]!));
    view.setInt16(i * 2, Math.round(x < 0 ? x * 0x8000 : x * 0x7fff), true);
  }
  return bytes;
};

export interface WavFile {
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  /** Samples scaled back to [-1, 1]. */
  samples: Float64Array;
}

/** Read a 16-bit PCM WAV back (fmt and data chunks, in any order), to check what `encodeWav` wrote. */
export const decodeWav = (bytes: Uint8Array): WavFile => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number): string => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") throw new Error("Not a RIFF/WAVE file.");
  let at = 12;
  let format: { sampleRate: number; channels: number; bitsPerSample: number } | undefined;
  let data: { start: number; length: number } | undefined;
  while (at + 8 <= bytes.length) {
    const id = tag(at);
    const length = view.getUint32(at + 4, true);
    if (id === "fmt ") {
      if (view.getUint16(at + 8, true) !== 1) throw new Error("Only PCM WAV files are supported.");
      format = { channels: view.getUint16(at + 10, true), sampleRate: view.getUint32(at + 12, true), bitsPerSample: view.getUint16(at + 22, true) };
    } else if (id === "data") data = { start: at + 8, length };
    at += 8 + length + (length % 2); // chunks are word-aligned
  }
  if (!format || !data) throw new Error("Missing fmt or data chunk.");
  if (format.bitsPerSample !== 16) throw new Error("Only 16-bit samples are supported.");
  const count = Math.floor(data.length / 2);
  const samples = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    const s = view.getInt16(data.start + i * 2, true);
    samples[i] = s < 0 ? s / 0x8000 : s / 0x7fff;
  }
  return { ...format, samples };
};

/**
 * A rough pitch estimate from upward zero crossings. Exact for one sine; for a harmonic
 * tone it still finds the fundamental when the fundamental is the strongest partial.
 */
export const estimateFrequency = (samples: ArrayLike<number>, sampleRate = SAMPLE_RATE): number => {
  let first = -1;
  let last = -1;
  let crossings = 0;
  for (let i = 1; i < samples.length; i += 1) {
    if (samples[i - 1]! < 0 && samples[i]! > 0) {
      // Interpolate the crossing between the two samples.
      const t = i - 1 + samples[i - 1]! / (samples[i - 1]! - samples[i]!);
      if (first < 0) first = t;
      else crossings += 1;
      last = t;
    }
  }
  if (crossings < 1) return 0;
  return (crossings * sampleRate) / (last - first);
};

export interface Segment {
  label: string;
  hz: number[];
  seconds: number;
}

/**
 * The listening demo for a tuning: one octave of the scale from the root, then the major
 * third, the fifth and the major triad on the root held long enough to count the beats.
 */
export const demoSegments = (t: Tuning, root = 60, a4 = 440, noteSeconds = 0.35, chordSeconds = 2.5): Segment[] => {
  if (root > 115) throw new Error(`The root must be at most 115 (G8) so the octave fits in MIDI, got ${root}.`);
  const f = (midi: number): number => frequency(t, midi, a4);
  const notes: Segment[] = Array.from({ length: 13 }, (_, i) => ({ label: noteName(root + i), hz: [f(root + i)], seconds: noteSeconds }));
  const chord = (label: string, semitones: number[]): Segment => ({ label, hz: semitones.map((s) => f(root + s)), seconds: chordSeconds });
  return [...notes, chord("major third", [0, 4]), chord("fifth", [0, 7]), chord("major triad", [0, 4, 7])];
};

/** The demo as audio, with a short silence between segments. */
export const renderDemo = (segments: Segment[], sampleRate = SAMPLE_RATE, gapSeconds = 0.05): Float64Array => {
  const gap = Math.round(gapSeconds * sampleRate);
  const parts = segments.map((s) => renderTone(s.hz, s.seconds, { sampleRate }));
  const total = parts.reduce((n, p) => n + p.length + gap, 0);
  const out = new Float64Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length + gap;
  }
  return out;
};

/** The beat rates of the demo's third and fifth, for the CLI's summary line. */
export const demoBeats = (t: Tuning, root = 60, a4 = 440): { third: number | undefined; fifth: number | undefined } => ({
  third: beatRate(frequency(t, root, a4), frequency(t, root + 4, a4))?.beatsPerSecond,
  fifth: beatRate(frequency(t, root, a4), frequency(t, root + 7, a4))?.beatsPerSecond,
});
