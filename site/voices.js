// The instruments. Every one is synthesized with no detune, chorus or vibrato: those would
// blur the beating that the page exists to let you hear. Each voice returns the time it is
// fully silent.

import * as audio from "./audio.js";

/** Pan lower notes a little left and higher notes a little right, like sitting at a keyboard. */
function panner(ctx, freq) {
  if (!ctx.createStereoPanner) return null;
  const p = ctx.createStereoPanner();
  p.pan.value = Math.max(-0.45, Math.min(0.45, Math.log2(freq / 330) * 0.35));
  return p;
}

/** Route a voice's output to the dry bus and the reverb send. */
function out(ctx, node, freq, wet) {
  const p = panner(ctx, freq);
  const last = p ? node.connect(p) : node;
  last.connect(audio.destination());
  const s = audio.send();
  if (s && wet > 0) {
    const g = ctx.createGain();
    g.gain.value = wet;
    last.connect(g).connect(s);
  }
}

/** Glass: an FM electric piano. A bright bell-like strike that settles into a warm, singing tone. */
function glass(ctx, freq, t, length, peak) {
  const carrier = ctx.createOscillator();
  carrier.frequency.value = freq;
  // Body: 1:1 modulation gives a full harmonic series that fades from bright to round,
  // but never to a pure sine, so out-of-tune intervals still beat.
  const mod = ctx.createOscillator();
  mod.frequency.value = freq;
  const depth = ctx.createGain();
  depth.gain.setValueAtTime(freq * 2.4, t);
  depth.gain.setTargetAtTime(freq * 0.75, t, 0.35);
  mod.connect(depth).connect(carrier.frequency);
  // Tine: a quick metallic ping on top (14:1), gone within a fifth of a second.
  const tine = ctx.createOscillator();
  tine.frequency.value = freq * 14;
  const tineDepth = ctx.createGain();
  tineDepth.gain.setValueAtTime(freq * 1.6, t);
  tineDepth.gain.setTargetAtTime(0, t, 0.04);
  tine.connect(tineDepth).connect(carrier.frequency);
  // An octave partial keeps it shimmering.
  const oct = ctx.createOscillator();
  oct.frequency.value = freq * 2;
  const octGain = ctx.createGain();
  octGain.gain.value = 0.18;
  oct.connect(octGain);

  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = Math.min(9000, freq * 12);
  lp.Q.value = 0.2;
  const g = ctx.createGain();
  const end = audio.envelope(g.gain, t, { peak, attack: 0.004, decay: 1.6, sustain: 0.5, length, release: 0.9 });
  carrier.connect(lp);
  octGain.connect(lp);
  lp.connect(g);
  out(ctx, g, freq, 0.32);
  for (const o of [carrier, mod, tine, oct]) {
    o.start(t);
    o.stop(end);
  }
  return end;
}

// Drawbars 8', 4', 2 2/3', 2', 1 3/5', 1 1/3', 1': the classic "full but not screaming" registration.
const ORGAN = [1, 0.75, 0.55, 0.5, 0.28, 0.34, 0, 0.22];

/** Organ: a tonewheel drawbar organ with key click. Dead steady, so beating is easiest to hear. */
function organ(ctx, freq, t, length, peak) {
  const osc = ctx.createOscillator();
  osc.setPeriodicWave(audio.harmonics(ORGAN));
  osc.frequency.value = freq;
  const g = ctx.createGain();
  const end = audio.envelope(g.gain, t, { peak: peak * 0.85, attack: 0.006, decay: 0.05, sustain: 1, length, release: 0.12 });
  osc.connect(g);
  out(ctx, g, freq, 0.22);
  osc.start(t);
  osc.stop(end);

  // Key click: a few milliseconds of filtered noise.
  const click = ctx.createBufferSource();
  click.buffer = audio.noise();
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 2400;
  bp.Q.value = 0.8;
  const cg = ctx.createGain();
  const cEnd = audio.envelope(cg.gain, t, { peak: peak * 0.35, attack: 0.001, decay: 0.025 });
  click.connect(bp).connect(cg);
  out(ctx, cg, freq, 0);
  click.start(t);
  click.stop(cEnd);
  return end;
}

/** Analog: a saw and a square through a resonant low-pass that sweeps closed, like a vintage poly synth. */
function analog(ctx, freq, t, length, peak) {
  const saw = ctx.createOscillator();
  saw.type = "sawtooth";
  saw.frequency.value = freq;
  const sq = ctx.createOscillator();
  sq.type = "square";
  sq.frequency.value = freq / 2; // sub-octave, exactly in tune
  const sqGain = ctx.createGain();
  sqGain.gain.value = 0.35;
  sq.connect(sqGain);

  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.Q.value = 5;
  const top = Math.min(12000, freq * 16);
  const floor = Math.min(8000, freq * 3.2);
  lp.frequency.setValueAtTime(floor * 0.6, t);
  lp.frequency.linearRampToValueAtTime(top, t + 0.03);
  lp.frequency.setTargetAtTime(floor, t + 0.03, 0.5);

  const g = ctx.createGain();
  const end = audio.envelope(g.gain, t, { peak: peak * 0.8, attack: 0.02, decay: 0.8, sustain: 0.7, length, release: 0.6 });
  saw.connect(lp);
  sqGain.connect(lp);
  lp.connect(g);
  out(ctx, g, freq, 0.3);
  for (const o of [saw, sq]) {
    o.start(t);
    o.stop(end);
  }
  return end;
}

// The original steady, reedy tone.
const REED = [1, 0.55, 0.4, 0.3, 0.24, 0.18, 0.14, 0.1, 0.07, 0.05];

/** Reed: a plain harmonic-rich tone, the most clinical way to hear beating. */
function reed(ctx, freq, t, length, peak) {
  const osc = ctx.createOscillator();
  osc.setPeriodicWave(audio.harmonics(REED));
  osc.frequency.value = freq;
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 3600;
  lp.Q.value = 0.3;
  const g = ctx.createGain();
  const end = audio.envelope(g.gain, t, { peak, attack: 0.04, decay: 0.3, sustain: 0.8, length, release: 0.45 });
  osc.connect(lp).connect(g);
  out(ctx, g, freq, 0.12);
  osc.start(t);
  osc.stop(end);
  return end;
}


/* ---------- Jupiter pack: big 80s polysynth voices. These DO use detune and slow filters,
   so they are for the progressions, not for counting beats. ---------- */

/** Two or more slightly detuned oscillators through one resonant low-pass with its own envelope. */
function poly(ctx, freq, t, length, peak, o) {
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.Q.value = o.q;
  const open = Math.min(14000, freq * o.open);
  const rest = Math.min(9000, freq * o.rest);
  lp.frequency.setValueAtTime(Math.min(9000, freq * o.start), t);
  lp.frequency.linearRampToValueAtTime(open, t + o.fAttack);
  lp.frequency.setTargetAtTime(rest, t + o.fAttack, o.fDecay);
  const oscs = [];
  o.oscs.forEach(([type, cents, level, octave = 0]) => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq * 2 ** octave;
    osc.detune.value = cents;
    const g = ctx.createGain();
    g.gain.value = level;
    osc.connect(g).connect(lp);
    oscs.push(osc);
  });
  if (o.lfo) {
    // Slow filter drift, like a hand on the cutoff slider.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = o.lfo;
    const depth = ctx.createGain();
    depth.gain.value = rest * 0.25;
    lfo.connect(depth).connect(lp.frequency);
    oscs.push(lfo);
  }
  const g = ctx.createGain();
  const end = audio.envelope(g.gain, t, { peak: peak * o.level, attack: o.attack, decay: o.decay, sustain: o.sustain, length, release: o.release });
  lp.connect(g);
  out(ctx, g, freq, o.wet);
  for (const osc of oscs) {
    osc.start(t);
    osc.stop(end);
  }
  return end;
}

const JUPITER = {
  // Wide, slow, glowing: the pad everything else sits on.
  pad: { oscs: [["sawtooth", -9, 0.5], ["sawtooth", 9, 0.5], ["sawtooth", 0, 0.25, -1]], q: 1.2, start: 1.2, open: 6, rest: 3.4, fAttack: 0.9, fDecay: 1.6, lfo: 0.13, attack: 0.55, decay: 1.2, sustain: 0.85, release: 1.8, level: 0.85, wet: 0.5 },
  // Filter snaps open and settles: the classic synth-brass stab.
  brass: { oscs: [["sawtooth", -5, 0.55], ["sawtooth", 6, 0.55]], q: 2.2, start: 0.9, open: 9, rest: 3, fAttack: 0.07, fDecay: 0.32, attack: 0.03, decay: 0.5, sustain: 0.75, release: 0.5, level: 1, wet: 0.32 },
  // Saw plus an octave-up square, slow bow, bright and airy.
  strings: { oscs: [["sawtooth", -12, 0.45], ["sawtooth", 11, 0.45], ["square", 3, 0.14, 1]], q: 0.7, start: 3, open: 8, rest: 6, fAttack: 0.5, fDecay: 1, lfo: 0.21, attack: 0.38, decay: 1, sustain: 0.9, release: 1.4, level: 0.85, wet: 0.45 },
  // Short resonant pluck for arpeggios.
  arp: { oscs: [["square", -4, 0.4], ["sawtooth", 5, 0.45]], q: 6, start: 2, open: 12, rest: 1.6, fAttack: 0.005, fDecay: 0.11, attack: 0.004, decay: 0.5, sustain: 0.25, release: 0.5, level: 1.2, wet: 0.42 },
  // Sub-heavy, hollow and slow: gas-giant weather.
  storm: { oscs: [["square", -7, 0.4, -1], ["sawtooth", 8, 0.4], ["triangle", 0, 0.5, -1]], q: 8, start: 0.8, open: 5, rest: 1.8, fAttack: 1.6, fDecay: 2.2, lfo: 0.07, attack: 0.8, decay: 2, sustain: 0.8, release: 2.4, level: 0.75, wet: 0.6 },
};
const jupiter = (name) => (ctx, freq, t, length, peak) => poly(ctx, freq, t, length, peak, JUPITER[name]);

export const VOICES = [
  { id: "glass", name: "Glass", title: "FM electric piano: a bell-like strike that settles into a warm tone", play: glass },
  { id: "organ", name: "Organ", title: "Drawbar organ: perfectly steady, the easiest way to hear beating", play: organ },
  { id: "analog", name: "Analog", title: "Vintage poly synth: saw and sub through a sweeping filter", play: analog },
  { id: "reed", name: "Reed", title: "A plain reedy tone", play: reed },
  { id: "jp-pad", pack: "Jupiter", name: "Pad", title: "Jupiter pad: wide detuned saws under a slow, drifting filter", play: jupiter("pad") },
  { id: "jp-brass", pack: "Jupiter", name: "Brass", title: "Jupiter brass: the filter snaps open and settles", play: jupiter("brass") },
  { id: "jp-strings", pack: "Jupiter", name: "Strings", title: "Jupiter strings: bright, airy and slow-bowed", play: jupiter("strings") },
  { id: "jp-arp", pack: "Jupiter", name: "Arp", title: "Jupiter arp: a short resonant pluck", play: jupiter("arp") },
  { id: "jp-storm", pack: "Jupiter", name: "Storm", title: "Jupiter storm: hollow, sub-heavy and very slow", play: jupiter("storm") },
];

export const DEFAULT_VOICE = "glass";
export const voiceById = (id) => VOICES.find((v) => v.id === id) ?? VOICES.find((v) => v.id === DEFAULT_VOICE);
