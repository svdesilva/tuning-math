// Shared Web Audio engine for the music-math sites. Everything is synthesized; there are no
// samples, no <audio> elements and no Media Session, so the page never takes over playback.
// Where the browser supports it, the audio session is "ambient": sound mixes with whatever
// music the visitor is already playing instead of pausing or ducking it.

const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v === null ? fallback : JSON.parse(v);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  },
};

let ctx = null;
let out = null; // master gain: volume and mute
let bus = null; // everything plays into this
let wet = null; // reverb send
let volume = clamp01(store.get("music-math-volume", 0.7));
let muted = store.get("music-math-muted", false) === true;
let holds = 0;
let busyUntil = 0;
let idleTimer = 0;

function clamp01(v) {
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.7;
}

/** Perceptual volume: the slider is linear, the gain is roughly quadratic. */
const gainFor = () => (muted ? 0 : volume * volume * 0.9);

export const supported = () => typeof window !== "undefined" && !!(window.AudioContext || window.webkitAudioContext);

/**
 * Create or wake the audio context. Call only from a user gesture (click, key, touch):
 * nothing sounds before the visitor asks for it.
 */
export function start() {
  if (!supported()) return null;
  if (!ctx) {
    try {
      // Safari 16.4+: mix with other audio, never interrupt it.
      if (navigator.audioSession && "type" in navigator.audioSession) navigator.audioSession.type = "ambient";
    } catch {}
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC({ latencyHint: "interactive" });
    out = ctx.createGain();
    out.gain.value = gainFor();
    // A soft limiter so chords and coincident hits never clip.
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.knee.value = 10;
    limiter.ratio.value = 6;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.2;
    bus = ctx.createGain();
    bus.gain.value = 0.8;
    bus.connect(limiter).connect(out).connect(ctx.destination);
    // A small room: voices send into this for space. The impulse response is generated, not loaded.
    try {
      const verb = ctx.createConvolver();
      verb.buffer = impulse(ctx, 2.4);
      wet = ctx.createGain();
      wet.gain.value = 1;
      wet.connect(verb).connect(limiter);
    } catch {
      wet = null;
    }
  }
  if (ctx.state !== "running") ctx.resume().catch(() => {});
  return ctx;
}

export const context = () => ctx;
export const destination = () => bus;
/** The reverb send, or null where the browser has no convolver. */
export const send = () => wet;

/** A stereo room impulse response: decaying noise, a little darker as it fades. Deterministic. */
function impulse(c, seconds) {
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch += 1) {
    const d = buf.getChannelData(ch);
    let seed = 1234 + ch * 777;
    let lp = 0;
    const pre = Math.floor(c.sampleRate * 0.012); // pre-delay
    for (let i = pre; i < len; i += 1) {
      seed = (seed * 16807) % 2147483647;
      const n = (seed / 2147483647) * 2 - 1;
      const k = (i - pre) / (len - pre);
      const smooth = 0.15 + 0.7 * k; // high frequencies die first
      lp += (n - lp) * (1 - smooth);
      d[i] = lp * (1 - k) ** 3 * 0.5;
    }
  }
  return buf;
}
export const now = () => (ctx ? ctx.currentTime : 0);

/** Keep the context awake until `until` (context time); after that it suspends when idle. */
export function busy(until) {
  busyUntil = Math.max(busyUntil, until);
  scheduleIdle();
}

/** Hold the context awake (e.g. while a sequencer runs). Returns a release function. */
export function hold() {
  holds += 1;
  let done = false;
  return () => {
    if (done) return;
    done = true;
    holds = Math.max(0, holds - 1);
    scheduleIdle();
  };
}

function scheduleIdle() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (!ctx || holds > 0) return;
    if (ctx.currentTime < busyUntil + 0.5) return scheduleIdle();
    // Suspending releases the audio session on mobile, so the visitor's own music is untouched.
    ctx.suspend().catch(() => {});
  }, 4000);
}

function applyGain() {
  if (!ctx || !out) return;
  const t = ctx.currentTime;
  out.gain.cancelScheduledValues(t);
  out.gain.setValueAtTime(out.gain.value, t);
  out.gain.setTargetAtTime(gainFor(), t, 0.03); // smooth, no zipper noise or clicks
}

export const getVolume = () => volume;
export const isMuted = () => muted;
export function setVolume(v) {
  volume = clamp01(v);
  store.set("music-math-volume", volume);
  applyGain();
}
export function setMuted(m) {
  muted = !!m;
  store.set("music-math-muted", muted);
  applyGain();
}

/**
 * Attack, hold and release envelope on a gain param. Starts and ends at silence, so notes
 * never click. Returns the time the note is fully silent.
 */
export function envelope(param, t, { peak = 0.3, attack = 0.01, hold = 0, decay = 0.4, sustain = 0, release = 0.3, length = 0 } = {}) {
  param.cancelScheduledValues(t);
  param.setValueAtTime(0.0001, t);
  param.linearRampToValueAtTime(peak, t + attack);
  if (hold > 0) param.setValueAtTime(peak, t + attack + hold);
  const decayStart = t + attack + hold;
  if (sustain > 0) {
    param.setTargetAtTime(peak * sustain, decayStart, decay / 3);
    const end = Math.max(decayStart, t + length);
    param.setTargetAtTime(0.0001, end, release / 4);
    return end + release + 0.05;
  }
  param.exponentialRampToValueAtTime(0.0001, decayStart + decay);
  return decayStart + decay + 0.02;
}

const waves = new Map();
/** A periodic wave from harmonic amplitudes [h1, h2, ...], cached per context. */
export function harmonics(amps) {
  const key = amps.join(",");
  if (!waves.has(key)) {
    const real = new Float32Array(amps.length + 1);
    const imag = new Float32Array(amps.length + 1);
    amps.forEach((a, i) => (imag[i + 1] = a));
    waves.set(key, ctx.createPeriodicWave(real, imag));
  }
  return waves.get(key);
}

let noiseBuffer = null;
/** One second of white noise, made once. */
export function noise() {
  if (!noiseBuffer) {
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let seed = 22222;
    for (let i = 0; i < data.length; i += 1) {
      seed = (seed * 16807) % 2147483647;
      data[i] = (seed / 2147483647) * 2 - 1;
    }
  }
  return noiseBuffer;
}

/** Wire a mute button and a volume range input to the engine. */
export function bindControls(muteBtn, slider) {
  const paint = () => {
    muteBtn.setAttribute("aria-pressed", String(muted));
    muteBtn.setAttribute("aria-label", muted ? "Unmute" : "Mute");
    muteBtn.title = muted ? "Unmute (M)" : "Mute (M)";
    muteBtn.dataset.muted = String(muted);
    slider.value = String(Math.round(volume * 100));
    slider.style.setProperty("--fill", `${Math.round(volume * 100)}%`);
  };
  muteBtn.addEventListener("click", () => {
    setMuted(!muted);
    paint();
  });
  slider.addEventListener("input", () => {
    setVolume(Number(slider.value) / 100);
    if (muted && volume > 0) setMuted(false);
    paint();
  });
  paint();
  return paint;
}
