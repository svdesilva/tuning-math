import { GLYPHS, PulseClock, barSeconds, coincidences, layers, scoreBars } from "./rhythm.js";
import * as audio from "../audio.js";
import { initSpotlight, initTheme, reduceMotion, typing } from "../ui.js";

const $ = (id) => document.getElementById(id);
const SVG = "http://www.w3.org/2000/svg";
const NAMES = ["A", "B", "C"];
const SOUNDS = ["wood block", "low drum", "shaker"];
const MAX_BEATS = 16;
const PRESETS = [
  { name: "2 against 3 · hemiola", beats: [2, 3] },
  { name: "3 against 4", beats: [3, 4] },
  { name: "4 against 3 · Fantaisie-Impromptu", beats: [4, 3] },
  { name: "5 against 4", beats: [5, 4] },
  { name: "7 against 4", beats: [7, 4] },
  { name: "2:3:4", beats: [2, 3, 4] },
  { name: "3:4:5", beats: [3, 4, 5] },
];

const state = { beats: [3, 4, 5], third: false, bpm: 84, pulse: false, accent: true, playing: false };
const active = () => (state.third ? state.beats : state.beats.slice(0, 2));
const el = (name, attrs = {}, parent) => {
  const node = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  if (parent) parent.append(node);
  return node;
};
const polar = (frac, r) => [r * Math.sin(frac * 2 * Math.PI), -r * Math.cos(frac * 2 * Math.PI)];

/* ---------- drawing ---------- */

let dots = []; // dots[voice][pulse] -> elements to flash (rings and lanes)
let laneHead = null;
let laneGeom = { W: 1000, padL: 44 };

function marker(v, px, py, size, parent) {
  const x = Number(px);
  const y = Number(py);
  const r2 = (n) => n.toFixed(2);
  const cls = `mk v${v}`;
  if (v === 0) return el("circle", { cx: x, cy: y, r: size, class: cls }, parent);
  if (v === 1) return el("circle", { cx: x, cy: y, r: size * 0.82, class: `${cls} hollow` }, parent);
  const s = size * 1.05;
  return el("path", { d: `M${r2(x)} ${r2(y - s * 1.25)}L${r2(x + s)} ${r2(y)}L${r2(x)} ${r2(y + s * 1.25)}L${r2(x - s)} ${r2(y)}Z`, class: cls }, parent);
}

function drawRings(l, co) {
  const layer = $("ring-layer");
  layer.replaceChildren();
  const n = l.hits.length;
  const radii = n === 2 ? [90, 62] : [94, 72, 50];
  const inner = radii[radii.length - 1] - 18;
  if (l.cycle <= 120) {
    for (let p = 0; p < l.cycle; p += 1) {
      const [x1, y1] = polar(p / l.cycle, 101);
      const [x2, y2] = polar(p / l.cycle, 105);
      el("line", { x1, y1, x2, y2, class: "ptick" }, layer);
    }
  }
  for (const c of co) {
    const [x1, y1] = polar(c.pulse / l.cycle, inner);
    const [x2, y2] = polar(c.pulse / l.cycle, 101);
    el("line", { x1, y1, x2, y2, class: c.pulse === 0 ? "spoke down" : c.voices === n ? "spoke all" : "spoke" }, layer);
  }
  radii.forEach((r, v) => el("circle", { r, class: `ring v${v}` }, layer));
  l.hits.forEach((hits, v) => {
    hits.forEach((hit, p) => {
      if (!hit) return;
      const [x, y] = polar(p / l.cycle, radii[v]);
      dots[v][p].push(marker(v, x.toFixed(2), y.toFixed(2), 5.2, layer));
    });
  });
}

function drawLanes(l, co) {
  const svg = $("lanes");
  svg.replaceChildren(el("desc", { id: "lanes-desc" }));
  svg.querySelector("desc").textContent = `${l.hits.length} lanes across a bar of ${l.cycle} pulses.`;
  svg.setAttribute("aria-labelledby", "lanes-desc");
  // Draw in CSS pixels, so text and markers keep their size on a phone.
  const W = Math.max(300, Math.round(svg.getBoundingClientRect().width) || 1000);
  const padL = 44;
  laneGeom = { W, padL };
  const laneH = W < 600 ? 30 : 38;
  const gap = 10;
  const top = 18;
  const n = l.hits.length;
  const H = top + n * laneH + (n - 1) * gap + 6;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const cw = (W - padL - 8) / l.cycle;
  const x = (p) => padL + p * cw;
  for (const c of co) el("rect", { x: x(c.pulse), y: top - 4, width: Math.max(cw, 2), height: H - top, rx: Math.min(6, cw / 2), class: c.voices === n ? "co all" : "co" }, svg);
  laneHead = el("rect", { x: padL, y: top - 4, width: Math.max(cw, 2), height: H - top, rx: Math.min(6, cw / 2), class: "lane-head" }, svg);
  const room = (W - padL) / 28; // labels need about 28px each
  const step = [1, 2, 3, 4, 5, 6, 10, 12, 15, 20, 30, 60, 120, 240].find((s) => l.cycle / s <= room) ?? 500;
  for (let p = 0; p < l.cycle; p += step) {
    const t = el("text", { x: x(p) + cw / 2, y: 11, class: "pnum" }, svg);
    t.textContent = String(p + 1);
  }
  l.hits.forEach((hits, v) => {
    const y0 = top + v * (laneH + gap);
    el("rect", { x: padL, y: y0, width: W - padL - 8, height: laneH, rx: 10, class: "lane" }, svg);
    const name = el("text", { x: 6, y: y0 + laneH / 2 + 5, class: `lname v${v}` }, svg);
    name.textContent = `${NAMES[v]} ${active()[v]}`;
    if (cw >= 5) {
      for (let p = 1; p < l.cycle; p += 1) el("line", { x1: x(p), y1: y0 + 6, x2: x(p), y2: y0 + laneH - 6, class: "pline" }, svg);
    }
    hits.forEach((hit, p) => {
      if (!hit) return;
      dots[v][p].push(marker(v, (x(p) + cw / 2).toFixed(2), y0 + laneH / 2, Math.max(2.2, Math.min(8, cw * 0.32)), svg));
    });
  });
}

function drawAscii(l) {
  const bars = scoreBars(l.cycle);
  const beats = active();
  $("cmd").textContent = `npm run start -- ${beats.join(":")}${bars === 1 ? " 1" : ""}`;
  if (!bars) {
    $("ascii").textContent = `A bar of ${beats.join(":")} is ${l.cycle} pulses long, too wide to read here.\nThe CLI still prints it: npm run start -- ${beats.join(":")} 1`;
    return;
  }
  const printed = layers(beats, bars);
  const legend = beats.map((b, i) => `${GLYPHS[i]} ${NAMES[i]}: ${b} per bar, every ${printed.every[i]} pulses`).join("  ·  ");
  $("ascii").textContent = [
    `Polyrhythm ${beats.join(" against ")} (bar = lcm = ${printed.cycle} pulses)`,
    "",
    legend,
    "",
    ...printed.rows.map((r, i) => `${NAMES[i]} : ${r}`),
    `! : ${printed.together}`,
  ].join("\n");
}

function render() {
  const beats = active();
  const l = layers(beats, 1);
  const co = coincidences(l.hits);
  dots = l.hits.map((h) => h.map(() => []));
  drawRings(l, co);
  drawLanes(l, co);
  drawAscii(l);
  renderVoices();
  $("ratio-big").textContent = beats.join(":");
  $("ratio-sub").textContent = `${l.cycle} pulses`;
  $("st-cycle").textContent = `${l.cycle} pulses`;
  $("st-bar").textContent = `${barSeconds(beats, state.bpm).toFixed(2)} s`;
  $("st-every").textContent = l.every.join(" · ");
  const all = co.filter((c) => c.voices === beats.length).length;
  $("st-together").textContent = beats.length === 2 ? `${all} per bar` : `${all} all · ${co.length - all} partial`;
  $("bpm-out").textContent = `${state.bpm} bpm`;
  $("score-sub").textContent =
    beats.length === 2
      ? `Each column is a pulse; ${l.cycle} make a bar. Shaded columns are where both voices attack together.`
      : `Each column is a pulse; ${l.cycle} make a bar. Darker shading: all three voices together; lighter: two of them.`;
  for (const c of document.querySelectorAll("#presets .chip")) c.setAttribute("aria-pressed", String(c.dataset.beats === beats.join(":")));
  try {
    history.replaceState(null, "", `#${beats.join(":")}`);
  } catch {}
}

function renderVoices() {
  const wrap = $("voices");
  if (!wrap.children.length) {
    NAMES.forEach((name, v) => {
      const row = document.createElement("div");
      row.className = `voice v${v}`;
      row.innerHTML = `<span class="swatch" aria-hidden="true">${GLYPHS[v]}</span>
        <span class="vname"><strong>Voice ${name}</strong><span>${SOUNDS[v]}</span></span>
        <span class="stepper" role="group" aria-label="Voice ${name} notes per bar">
          <button type="button" class="step" data-v="${v}" data-d="-1" aria-label="Fewer notes for voice ${name}">−</button>
          <output class="num beats" aria-live="off"></output>
          <button type="button" class="step" data-v="${v}" data-d="1" aria-label="More notes for voice ${name}">+</button>
        </span>`;
      wrap.append(row);
    });
    wrap.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-v]");
      if (!b) return;
      const v = Number(b.dataset.v);
      state.beats[v] = Math.min(MAX_BEATS, Math.max(1, state.beats[v] + Number(b.dataset.d)));
      changed();
    });
  }
  [...wrap.children].forEach((row, v) => {
    const on = v < 2 || state.third;
    row.hidden = !on;
    row.querySelector(".beats").textContent = `${state.beats[v]}`;
    row.querySelector('[data-d="-1"]').disabled = state.beats[v] <= 1;
    row.querySelector('[data-d="1"]').disabled = state.beats[v] >= MAX_BEATS;
  });
  $("third").checked = state.third;
}

/* ---------- sound ---------- */

function woodBlock(ctx, dest, t, level) {
  const osc = ctx.createOscillator();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(1180, t);
  osc.frequency.exponentialRampToValueAtTime(920, t + 0.05);
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 1100;
  bp.Q.value = 3;
  const g = ctx.createGain();
  const end = audio.envelope(g.gain, t, { peak: 0.75 * level, attack: 0.002, decay: 0.11 });
  osc.connect(bp).connect(g).connect(dest);
  osc.start(t);
  osc.stop(end);
  return end;
}

function lowDrum(ctx, dest, t, level) {
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(160, t);
  osc.frequency.exponentialRampToValueAtTime(64, t + 0.16);
  const g = ctx.createGain();
  const end = audio.envelope(g.gain, t, { peak: 0.9 * level, attack: 0.003, decay: 0.34 });
  osc.connect(g).connect(dest);
  osc.start(t);
  osc.stop(end);
  return end;
}

function shaker(ctx, dest, t, level) {
  const src = ctx.createBufferSource();
  src.buffer = audio.noise();
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 5200;
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 8500;
  bp.Q.value = 0.8;
  const g = ctx.createGain();
  const end = audio.envelope(g.gain, t, { peak: 0.55 * level, attack: 0.006, decay: 0.08 });
  src.connect(hp).connect(bp).connect(g).connect(dest);
  src.start(t, Math.random() * 0.5);
  src.stop(end);
  return end;
}

function tick(ctx, dest, t) {
  const osc = ctx.createOscillator();
  osc.frequency.value = 2400;
  const g = ctx.createGain();
  const end = audio.envelope(g.gain, t, { peak: 0.045, attack: 0.001, decay: 0.025 });
  osc.connect(g).connect(dest);
  osc.start(t);
  osc.stop(end);
  return end;
}

const VOICES = [woodBlock, lowDrum, shaker];

/* ---------- transport: a lookahead scheduler on the audio clock ---------- */

const LOOKAHEAD = 0.12; // seconds of sound booked ahead
const INTERVAL = 25; // ms between scheduler wake-ups
let clock = null;
let timer = 0;
let frame = 0;
let release = null;
let queue = [];
let last = null;

function schedule() {
  const ctx = audio.context();
  if (!ctx || !clock) return;
  const dest = audio.destination();
  let end = ctx.currentTime;
  for (const e of clock.take(ctx.currentTime + LOOKAHEAD)) {
    const together = e.voices.length >= 2 && state.accent;
    for (const v of e.voices) end = Math.max(end, VOICES[v](ctx, dest, e.time, together ? 1 : 0.72));
    if (state.pulse && !e.voices.length) end = Math.max(end, tick(ctx, dest, e.time));
    queue.push(e);
  }
  audio.busy(end);
}

function animate() {
  const ctx = audio.context();
  if (!ctx || !state.playing) return;
  const now = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
  while (queue.length && queue[0].time <= now) {
    last = queue.shift();
    flash(last);
  }
  if (last && clock) {
    const still = reduceMotion();
    const frac = (last.pulse + (still ? 0 : Math.min(1, (now - last.time) / last.dur))) / clock.cycle;
    $("hand").setAttribute("transform", `rotate(${(frac * 360).toFixed(2)})`);
    if (laneHead) {
      const span = laneGeom.W - laneGeom.padL - 8;
      laneHead.setAttribute("x", (laneGeom.padL + (last.pulse / clock.cycle) * span).toFixed(2));
    }
  }
  frame = requestAnimationFrame(animate);
}

function flash(e) {
  for (const v of e.voices) {
    for (const node of dots[v]?.[e.pulse] ?? []) {
      node.classList.remove("on");
      node.getBoundingClientRect();
      node.classList.add("on");
    }
  }
}

function play() {
  const ctx = audio.start();
  if (!ctx) {
    $("status").textContent = "This browser has no Web Audio, so the player can't make sound.";
    return;
  }
  clock = new PulseClock({ beats: active(), bpm: state.bpm, start: ctx.currentTime + 0.08 });
  queue = [];
  last = null;
  release = audio.hold();
  state.playing = true;
  schedule();
  timer = setInterval(schedule, INTERVAL);
  document.body.classList.add("playing");
  frame = requestAnimationFrame(animate);
  paintTransport();
}

function stop(reason = "") {
  clearInterval(timer);
  cancelAnimationFrame(frame);
  state.playing = false;
  clock = null;
  queue = [];
  last = null;
  release?.();
  release = null;
  document.body.classList.remove("playing");
  $("hand").setAttribute("transform", "rotate(0)");
  paintTransport(reason);
}

function paintTransport(reason = "") {
  const b = $("play");
  b.setAttribute("aria-pressed", String(state.playing));
  $("play-label").textContent = state.playing ? "Stop" : "Play";
  $("status").textContent = reason || (state.playing ? `Playing ${active().join(" against ")} at ${state.bpm} bpm.` : "");
}

function changed() {
  render();
  if (clock) {
    clock.setPattern(active(), state.bpm);
    queue = [];
    paintTransport();
  }
}

/* ---------- start-up ---------- */

function init() {
  initTheme($("theme"));
  initSpotlight();
  audio.bindControls($("mute"), $("volume"));

  const chips = $("presets");
  for (const p of PRESETS) {
    const c = document.createElement("button");
    c.type = "button";
    c.className = "chip";
    c.textContent = p.name;
    c.dataset.beats = p.beats.join(":");
    c.addEventListener("click", () => {
      state.third = p.beats.length === 3;
      p.beats.forEach((b, i) => (state.beats[i] = b));
      changed();
      if (!state.playing) play();
    });
    chips.append(c);
  }

  $("play").addEventListener("click", () => (state.playing ? stop() : play()));
  $("bpm").addEventListener("input", (e) => {
    state.bpm = Number(e.target.value);
    clock?.setTempo(state.bpm);
    $("bpm-out").textContent = `${state.bpm} bpm`;
    $("st-bar").textContent = `${barSeconds(active(), state.bpm).toFixed(2)} s`;
    if (state.playing) paintTransport();
  });
  $("third").addEventListener("change", (e) => {
    state.third = e.target.checked;
    changed();
  });
  $("pulse").addEventListener("change", (e) => (state.pulse = e.target.checked));
  $("accent").addEventListener("change", (e) => (state.accent = e.target.checked));

  document.addEventListener("keydown", (e) => {
    if (typing(e)) return;
    const k = e.key.toLowerCase();
    if (k === " " && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      $("play").click();
    } else if (k === "m") {
      $("mute").click();
    }
  });
  // Background tabs throttle timers, which would make the scheduler stutter: stop cleanly instead.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state.playing) stop("Stopped while the tab was in the background.");
  });

  const m = /^#(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/.exec(location.hash);
  if (m) {
    const beats = m.slice(1).filter(Boolean).map(Number);
    if (beats.every((b) => b >= 1 && b <= MAX_BEATS)) {
      beats.forEach((b, i) => (state.beats[i] = b));
      state.third = beats.length === 3;
    }
  } else {
    state.beats = [3, 4, 5];
  }
  $("bpm").value = String(state.bpm);
  render();
  let lastWidth = $("lanes").getBoundingClientRect().width;
  new ResizeObserver(() => {
    const w = $("lanes").getBoundingClientRect().width;
    if (Math.abs(w - lastWidth) < 8) return;
    lastWidth = w;
    render();
  }).observe($("lanes"));
}

init();
