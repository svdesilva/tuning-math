// Chord progressions for the synth packs. Degrees are semitones above middle C; they may run
// past the octave or below it. Each progression loops. These are original, built from
// slow-moving suspended and major-seventh colours that sound very different in each tuning.

export const PROGRESSIONS = [
  { id: "drift", name: "Drift", about: "Major sevenths falling by thirds.",
    chords: [["Cmaj9", [-12, 4, 7, 11, 14]], ["A\u266dmaj7", [-16, 3, 7, 12, 15]], ["Fm9", [-19, 3, 8, 12, 19]], ["D\u266dmaj7\u266f11", [-11, 5, 7, 12, 17]]] },
  { id: "halo", name: "Halo", about: "Stacked fifths, no thirds at all: the purest in Pythagorean.",
    chords: [["Csus2", [-12, 2, 7, 14, 19]], ["E\u266dsus2", [-9, 5, 10, 17, 22]], ["B\u266dsus2", [-14, 0, 5, 12, 17]], ["Fsus2", [-19, 0, 7, 12, 19]]] },
  { id: "lydian", name: "Lydian glass", about: "A bright raised fourth over a still bass.",
    chords: [["Cmaj7\u266f11", [-12, 4, 6, 11, 16]], ["D/C", [-12, 2, 6, 9, 14]], ["Bm7", [-13, 2, 6, 9, 14]], ["Gmaj9", [-17, 2, 6, 9, 11]]] },
  { id: "orbit", name: "Minor orbit", about: "A minor key that never quite lands.",
    chords: [["Cm9", [-12, 3, 7, 10, 14]], ["A\u266dmaj9", [-16, 3, 7, 10, 12]], ["E\u266dmaj7", [-9, 2, 7, 10, 15]], ["B\u266dsus4", [-14, 3, 5, 10, 17]]] },
  { id: "io", name: "Io", about: "The same chord sliding in minor thirds: just intonation strains here.",
    chords: [["Cmaj7", [-12, 4, 7, 11, 16]], ["E\u266dmaj7", [-9, 7, 10, 14, 19]], ["G\u266dmaj7", [-6, 5, 10, 13, 17]], ["Amaj7", [-15, 4, 8, 13, 16]]] },
  { id: "europa", name: "Europa", about: "Two chords, a whole tone apart, breathing.",
    chords: [["Fmaj9/A", [-15, 0, 4, 7, 12]], ["Gadd4/B", [-13, 0, 2, 7, 14]], ["Fmaj9/A", [-15, 0, 4, 7, 16]], ["Em7", [-20, 2, 7, 11, 14]]] },
];

export const PACES = [
  { id: "slow", name: "Slow", seconds: 4.8 },
  { id: "mid", name: "Medium", seconds: 3 },
  { id: "fast", name: "Fast", seconds: 1.8 },
];

export const MODES = [
  { id: "chord", name: "Chords" },
  { id: "arp", name: "Arpeggio" },
  { id: "both", name: "Both" },
];

/** Frequency of any degree (beyond one octave either way), given a one-octave frequency function. */
export function wideFrequency(frequency, tuning, degree, a4) {
  const octave = Math.floor(degree / 12);
  return frequency(tuning, degree - octave * 12, a4) * 2 ** octave;
}

/** Up-and-down arpeggio order over a chord's upper notes: n steps. */
export function arpOrder(count, steps) {
  if (count <= 1) return Array(steps).fill(0);
  const cycle = [];
  for (let i = 0; i < count; i += 1) cycle.push(i);
  for (let i = count - 2; i > 0; i -= 1) cycle.push(i);
  return Array.from({ length: steps }, (_, i) => cycle[i % cycle.length]);
}
