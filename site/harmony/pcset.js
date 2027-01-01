// Browser port of src/pcset.ts. test/site/parity.test.mjs checks that every function here
// agrees with the TypeScript library, including on all 4,095 non-empty pitch-class sets.

export const mod = (n, m) => ((n % m) + m) % m;

export const NOTE_NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];

const LETTERS = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

export const parsePc = (token) => {
  if (/^[+-]?\d+$/.test(token)) return mod(Number(token), 12);
  const m = /^([a-gA-G])([#♯b♭]*)$/.exec(token);
  if (!m) throw new Error(`Not a pitch class or note name: ${token}`);
  let pc = LETTERS[m[1].toLowerCase()];
  for (const ch of m[2]) pc += ch === "#" || ch === "♯" ? 1 : -1;
  return mod(pc, 12);
};

const LABEL_DIGITS = { t: 10, a: 10, e: 11, b: 11 };

export const parseSet = (raw) => {
  const trimmed = raw.trim();
  const labelled = /^\(([0-9tTeEaAbB]*)\)$/.exec(trimmed);
  const pcs = labelled
    ? Array.from(labelled[1], (ch) => (/\d/.test(ch) ? Number(ch) : LABEL_DIGITS[ch.toLowerCase()]))
    : trimmed
        .split(/[\s,]+/g)
        .filter(Boolean)
        .map((token) => {
          if (/^[+-]?\d*\.\d+$/.test(token)) throw new Error("Pitch classes must be integers.");
          return parsePc(token);
        });
  const unique = Array.from(new Set(pcs.map((n) => mod(n, 12)))).sort((a, b) => a - b);
  if (unique.length === 0) throw new Error("Provide at least one pitch class, e.g. 0 4 7");
  return unique;
};

export const intervalClass = (a, b) => {
  const d = mod(b - a, 12);
  return Math.min(d, 12 - d);
};

export const intervalVector = (set) => {
  const vec = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < set.length; i += 1) {
    for (let j = i + 1; j < set.length; j += 1) {
      const ic = intervalClass(set[i], set[j]);
      if (ic >= 1 && ic <= 6) vec[ic - 1] += 1;
    }
  }
  return vec;
};

export const transpose = (set, n) => set.map((pc) => mod(pc + n, 12));

export const invert = (set, n = 0) => Array.from(new Set(set.map((pc) => mod(n - pc, 12)))).sort((a, b) => a - b);

export const normalForm = (set) => {
  const sorted = Array.from(new Set(set.map((pc) => mod(pc, 12)))).sort((a, b) => a - b);
  const n = sorted.length;
  if (n <= 1) return sorted;
  const rotations = sorted.map((_, i) => [...sorted.slice(i), ...sorted.slice(0, i)]);
  const spans = (r) => {
    const out = [];
    for (let k = n - 1; k >= 1; k -= 1) out.push(mod(r[k] - r[0], 12));
    return out;
  };
  return rotations.reduce((best, r) => {
    const a = spans(r);
    const b = spans(best);
    for (let i = 0; i < a.length; i += 1) {
      if (a[i] !== b[i]) return a[i] < b[i] ? r : best;
    }
    return r[0] < best[0] ? r : best;
  });
};

const zeroed = (r) => r.map((pc) => mod(pc - r[0], 12));

export const primeForm = (set) => {
  const a = zeroed(normalForm(set));
  const b = zeroed(normalForm(invert(set)));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    if (a[i] !== b[i]) return a[i] < b[i] ? a : b;
  }
  return a;
};

export const label = (set) => `(${set.map((pc) => (pc === 10 ? "t" : pc === 11 ? "e" : String(pc))).join("")})`;

export const noteNames = (set) => set.map((pc) => NOTE_NAMES[mod(pc, 12)]);

export const complement = (set) => {
  const has = new Set(set.map((pc) => mod(pc, 12)));
  return Array.from({ length: 12 }, (_, pc) => pc).filter((pc) => !has.has(pc));
};

const sameSet = (a, b) => {
  const x = [...new Set(a.map((pc) => mod(pc, 12)))].sort((p, q) => p - q);
  const y = [...new Set(b.map((pc) => mod(pc, 12)))].sort((p, q) => p - q);
  return x.length === y.length && x.every((pc, i) => pc === y[i]);
};

export const symmetries = (set) => {
  const ns = Array.from({ length: 12 }, (_, n) => n);
  return {
    t: ns.filter((n) => sameSet(transpose(set, n), set)),
    i: ns.filter((n) => sameSet(invert(set, n), set)),
  };
};

/* ---------- site-only helpers (not in the CLI) ---------- */

/** Display spelling with real sharp and flat signs. */
export const pretty = (name) => name.replace("#", "♯").replace(/b$/, "♭");

/** Set to a compact "0 4 7" string. */
export const toText = (set) => set.join(" ");

/** Sorted T_n, for display (the library's transpose keeps input order). */
export const transposeSorted = (set, n) => [...transpose(set, n)].sort((a, b) => a - b);

/** Familiar names for common set classes, keyed by prime-form label. */
export const SET_CLASS_NAMES = {
  "(0)": "a single pitch class",
  "(01)": "semitone or major seventh",
  "(02)": "whole tone or minor seventh",
  "(03)": "minor third or major sixth",
  "(04)": "major third or minor sixth",
  "(05)": "perfect fourth or fifth",
  "(06)": "tritone",
  "(037)": "major or minor triad",
  "(036)": "diminished triad",
  "(048)": "augmented triad",
  "(016)": "Viennese trichord",
  "(027)": "suspended chord, a stack of fifths",
  "(025)": "minor triad with added fourth, or three notes of a pentatonic",
  "(0369)": "diminished seventh chord",
  "(0258)": "dominant seventh or half-diminished seventh",
  "(0358)": "minor seventh or major sixth chord",
  "(0158)": "major seventh chord",
  "(0148)": "minor-major seventh chord",
  "(0146)": "all-interval tetrachord",
  "(0137)": "all-interval tetrachord",
  "(0268)": "French sixth",
  "(0257)": "quartal tetrachord, minor seventh with added eleventh",
  "(02479)": "pentatonic scale",
  "(01358)": "major ninth chord shape",
  "(024579)": "hexachord from the diatonic scale",
  "(014589)": "hexatonic (augmented) scale",
  "(02468t)": "whole-tone scale",
  "(013568t)": "diatonic scale (every church mode)",
  "(0134679t)": "octatonic scale",
  "(0123456789te)": "the full chromatic aggregate",
};

export const setClassName = (primeLabel) => SET_CLASS_NAMES[primeLabel] ?? null;

/**
 * How many different sets the 24 operations T_n and I_n produce from this one: the size of
 * its set class. 24 divided by the number of operations that map the set onto itself.
 */
export const orbitSize = (set) => {
  const seen = new Set();
  for (let n = 0; n < 12; n += 1) {
    seen.add(transposeSorted(set, n).join(","));
    seen.add(invert(set, n).join(","));
  }
  return seen.size;
};

/** Frequency of MIDI note m at A4 = 440 Hz. */
export const midiToHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

/**
 * A close voicing for playback: the normal form, rising from middle C's octave (or the one
 * below when it starts high), each note above the one before. Returns MIDI note numbers.
 */
export const voicing = (set) => {
  const nf = normalForm(set);
  if (!nf.length) return [];
  let prev = (nf[0] >= 8 ? 48 : 60) + nf[0];
  const out = [prev];
  for (const pc of nf.slice(1)) {
    let m = prev - mod(prev, 12) + pc;
    while (m <= prev) m += 12;
    out.push(m);
    prev = m;
  }
  return out;
};
