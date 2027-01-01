import {
  COMPARISONS,
  KEYMAP,
  NOTE_LABELS,
  PYTHAGOREAN_COMMA,
  TUNINGS,
  TUNING_LABELS,
  cents,
  compare,
  describeBeats,
  deviation,
  fifthsSpiral,
  frequency,
  table,
} from "./tuning.js";
import * as audio from "./audio.js";
import { DEFAULT_VOICE, VOICES, voiceById } from "./voices.js";
import { MODES, PACES, PROGRESSIONS, arpOrder, wideFrequency } from "./progressions.js";
import { initSpotlight, initTheme, reduceMotion, typing } from "./ui.js";

const $ = (id) => document.getElementById(id);
const SVG = "http://www.w3.org/2000/svg";
const REFS = [
  { hz: 415, name: "415", title: "Baroque pitch" },
  { hz: 432, name: "432", title: "432 Hz" },
  { hz: 440, name: "440", title: "Modern concert pitch" },
  { hz: 442, name: "442", title: "Many European orchestras" },
];
const WHITE = [0, 2, 4, 5, 7, 9, 11, 12];
const state = { tuning: "equal", a4: 440, cmp: "M3", sound: voiceById(savedSound()).id };
const signed = (x, digits = 1) => `${x > 0.005 ? "+" : x < -0.005 ? "−" : "±"}${Math.abs(x).toFixed(digits)}`;
const el = (name, attrs = {}, parent) => {
  const node = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  if (parent) parent.append(node);
  return node;
};

/* ---------- sound ---------- */

const SOUND_KEY = "tuning-math-sound";
function savedSound() {
  try {
    return localStorage.getItem(SOUND_KEY) || DEFAULT_VOICE;
  } catch {
    return DEFAULT_VOICE;
  }
}

function voice(ctx, dest, freq, t, length, peak) {
  return voiceById(state.sound).play(ctx, freq, t, length, peak);
}

/** Play groups of frequencies one after another; each group sounds together. */
function play(groups, { length = 2.4, gap = 0.35 } = {}) {
  const ctx = audio.start();
  if (!ctx) return 0;
  let t = ctx.currentTime + 0.04;
  let end = t;
  for (const freqs of groups) {
    const peak = 0.2 / Math.sqrt(freqs.length);
    for (const f of freqs) end = Math.max(end, voice(ctx, audio.destination(), f, t, length, peak));
    t += length + gap;
  }
  audio.busy(end);
  return t - gap - ctx.currentTime;
}

function buildSounds() {
  const seg = $("sound-seg");
  let pack = null;
  for (const v of VOICES) {
    if (v.pack && v.pack !== pack) {
      pack = v.pack;
      const tag = document.createElement("span");
      tag.className = "pack-tag";
      tag.textContent = pack;
      seg.append(tag);
    }
    const b = document.createElement("button");
    b.type = "button";
    b.className = "seg-btn";
    b.dataset.sound = v.id;
    b.textContent = v.name;
    b.title = v.title;
    b.addEventListener("click", () => setSound(v.id, true));
    seg.append(b);
  }
  setSound(state.sound, false);
}

function setSound(id, audition) {
  state.sound = voiceById(id).id;
  for (const b of document.querySelectorAll("[data-sound]")) b.setAttribute("aria-pressed", String(b.dataset.sound === state.sound));
  try {
    localStorage.setItem(SOUND_KEY, state.sound);
  } catch {}
  // Let the visitor hear the new sound right away: a C major triad in the current tuning.
  if (audition) play([[0, 4, 7].map((d) => frequency(state.tuning, d, state.a4))], { length: 1.4 });
}

/* ---------- progressions ---------- */

const prog = { id: PROGRESSIONS[0].id, pace: "mid", mode: "both", playing: false, timer: 0, next: 0, index: 0, release: null };

function segFill(id, items, key) {
  const box = $(id);
  for (const it of items) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = id === "prog-chips" ? "chip" : "seg-btn";
    b.dataset.id = it.id;
    b.textContent = it.name;
    if (it.about) b.title = it.about;
    b.addEventListener("click", () => {
      prog[key] = it.id;
      if (key === "id") prog.index = 0;
      paintProg();
    });
    box.append(b);
  }
}

function paintProg() {
  const p = PROGRESSIONS.find((x) => x.id === prog.id);
  for (const [id, key] of [["prog-chips", "id"], ["pace-seg", "pace"], ["mode-seg", "mode"]])
    for (const b of $(id).children) b.setAttribute("aria-pressed", String(b.dataset.id === prog[key]));
  $("prog-about").textContent = p.about;
  $("prog-chords").replaceChildren(
    ...p.chords.map(([name], i) => {
      const li = document.createElement("li");
      li.textContent = name;
      if (prog.playing && i === prog.current) li.className = "on";
      return li;
    }),
  );
  $("prog-play").setAttribute("aria-pressed", String(prog.playing));
  $("prog-play-label").textContent = prog.playing ? "Stop" : "Play";
}

function scheduleChord(ctx, t) {
  const p = PROGRESSIONS.find((x) => x.id === prog.id);
  const bar = PACES.find((x) => x.id === prog.pace).seconds;
  const i = prog.index % p.chords.length;
  const degrees = p.chords[i][1];
  const freqs = degrees.map((d) => wideFrequency(frequency, state.tuning, d, state.a4));
  let end = t;
  if (prog.mode !== "arp") {
    const peak = 0.17 / Math.sqrt(freqs.length);
    for (const f of freqs) end = Math.max(end, voice(ctx, null, f, t, bar * 0.96, peak));
  } else {
    end = Math.max(end, voice(ctx, null, freqs[0], t, bar * 0.96, 0.1)); // keep the bass under an arpeggio
  }
  if (prog.mode !== "chord") {
    const steps = 8;
    const upper = freqs.slice(1);
    const arpVoice = voiceById(prog.mode === "both" ? "jp-arp" : state.sound);
    arpOrder(upper.length, steps).forEach((n, k) => {
      end = Math.max(end, arpVoice.play(ctx, upper[n] * 2, t + (k * bar) / steps, bar / steps * 0.8, prog.mode === "both" ? 0.055 : 0.11));
    });
  }
  audio.busy(end);
  const delay = Math.max(0, (t - ctx.currentTime) * 1000);
  setTimeout(() => {
    if (!prog.playing) return;
    prog.current = i;
    paintProg();
  }, delay);
  prog.index += 1;
  return bar;
}

function tickProg() {
  const ctx = audio.context();
  if (!prog.playing || !ctx) return;
  // Book chords a little ahead on the audio clock so timing never depends on timers.
  while (prog.next < ctx.currentTime + 0.25) prog.next += scheduleChord(ctx, Math.max(prog.next, ctx.currentTime + 0.05));
  prog.timer = setTimeout(tickProg, 80);
}

function toggleProg() {
  if (prog.playing) {
    prog.playing = false;
    clearTimeout(prog.timer);
    prog.release?.();
    prog.release = null;
    paintProg();
    return;
  }
  const ctx = audio.start();
  if (!ctx) return;
  prog.playing = true;
  prog.index = 0;
  prog.current = -1;
  prog.next = ctx.currentTime + 0.06;
  prog.release = audio.hold();
  tickProg();
  paintProg();
}

function buildProg() {
  segFill("prog-chips", PROGRESSIONS, "id");
  segFill("pace-seg", PACES, "pace");
  segFill("mode-seg", MODES, "mode");
  $("prog-play").addEventListener("click", toggleProg);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && prog.playing) toggleProg();
  });
  paintProg();
}

/* ---------- keyboard ---------- */

function buildKeyboard() {
  const kb = $("keyboard");
  for (let d = 0; d <= 12; d += 1) {
    const b = document.createElement("button");
    b.type = "button";
    const white = WHITE.includes(d);
    b.className = white ? "key white" : "key black";
    b.dataset.d = String(d);
    if (!white) {
      const before = WHITE.filter((w) => w < d).length; // white keys to the left
      b.style.setProperty("--pos", `${(before / 8) * 100}%`);
    }
    b.innerHTML = `<span class="k-name">${NOTE_LABELS[d]}</span><span class="k-dev num"></span><kbd class="k-key">${KEYMAP[d].toUpperCase()}</kbd>`;
    b.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      pressKey(d);
    });
    b.addEventListener("click", (e) => {
      if (e.detail === 0) pressKey(d); // keyboard activation (Enter or Space)
    });
    kb.append(b);
  }
}

function pressKey(d) {
  play([[frequency(state.tuning, d, state.a4)]], { length: 1.1 });
  const key = $("keyboard").querySelector(`[data-d="${d}"]`);
  key.classList.remove("down");
  void key.offsetWidth;
  key.classList.add("down");
}

function paintKeyboard() {
  for (const key of $("keyboard").children) {
    const d = Number(key.dataset.d);
    const dev = deviation(state.tuning, d);
    const hz = frequency(state.tuning, d, state.a4);
    key.querySelector(".k-dev").textContent = state.tuning === "equal" ? "0" : signed(dev);
    key.setAttribute("aria-label", `${NOTE_LABELS[d]}, ${hz.toFixed(2)} hertz, ${signed(dev)} cents from equal`);
    key.title = `${hz.toFixed(2)} Hz`;
  }
  for (const b of document.querySelectorAll("[data-tuning]")) b.setAttribute("aria-pressed", String(b.dataset.tuning === state.tuning));
  document.body.dataset.tuning = state.tuning;
}

/* ---------- side by side ---------- */

function renderCompare() {
  const item = COMPARISONS.find((c) => c.id === state.cmp);
  for (const c of document.querySelectorAll("#cmp-chips .chip")) c.setAttribute("aria-pressed", String(c.dataset.id === state.cmp));
  $("cols").replaceChildren(
    ...TUNINGS.map((t) => {
      const r = compare(item, t, state.a4);
      const col = document.createElement("article");
      col.className = `col t-${t}`;
      const rows = r.beats
        .map(
          (b) => `<li><span class="b-name">${r.beats.length > 1 ? `${b.label[0].toUpperCase()}${b.label.slice(1)}` : "Size"}</span>
            <span class="b-size num">${b.size.toFixed(1)}¢</span>
            <span class="b-off num ${Math.abs(b.offPure) < 0.05 ? "pure" : ""}">${Math.abs(b.offPure) < 0.05 ? "pure" : `${signed(b.offPure)}¢ from pure`}</span>
            <span class="b-rate">${describeBeats(b.rate)}</span></li>`,
        )
        .join("");
      col.innerHTML = `<div class="col-head"><h3>${TUNING_LABELS[t]}</h3><button type="button" class="btn small" data-play="${t}" aria-label="Play the ${item.name.toLowerCase()} in ${TUNING_LABELS[t].toLowerCase()} tuning"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" fill="currentColor"/></svg>Play</button></div>
        <ul class="beats">${rows}</ul>
        <p class="freqs num">${r.freqs.map((f) => f.toFixed(2)).join(" · ")} Hz</p>`;
      return col;
    }),
  );
}

function playTuning(t, then) {
  const item = COMPARISONS.find((c) => c.id === state.cmp);
  const groups = [item.notes.map((d) => frequency(t, d, state.a4))];
  if (then) groups.push(item.notes.map((d) => frequency(then, d, state.a4)));
  highlight(t, then);
  play(groups);
}

function highlight(first, second) {
  const cols = $("cols");
  const mark = (t, on) => cols.querySelector(`.t-${t}`)?.classList.toggle("sounding", on);
  for (const t of TUNINGS) mark(t, false);
  mark(first, true);
  setTimeout(() => {
    mark(first, false);
    if (second) {
      mark(second, true);
      setTimeout(() => mark(second, false), 2600);
    }
  }, 2700);
}

/* ---------- deviation chart ---------- */

function renderChart() {
  const svg = $("dev");
  const W = Math.max(300, Math.round(svg.getBoundingClientRect().width) || 560);
  const H = 250;
  const pad = { l: 40, r: 8, t: 12, b: 34 };
  const max = 20;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.replaceChildren(svg.querySelector("desc"));
  const y = (c) => pad.t + ((max - c) / (2 * max)) * (H - pad.t - pad.b);
  for (const c of [-20, -10, 0, 10, 20]) {
    el("line", { x1: pad.l, x2: W - pad.r, y1: y(c), y2: y(c), class: c === 0 ? "zero" : "grid" }, svg);
    const t = el("text", { x: pad.l - 8, y: y(c) + 4, class: "tick end" }, svg);
    t.textContent = c > 0 ? `+${c}` : c < 0 ? `−${-c}` : "0";
  }
  const band = (W - pad.l - pad.r) / 12;
  const bw = Math.min(14, band * 0.3);
  const tip = $("tip");
  for (let d = 0; d < 12; d += 1) {
    const cx = pad.l + band * (d + 0.5);
    const lab = el("text", { x: cx, y: H - 12, class: "tick mid" }, svg);
    lab.textContent = NOTE_LABELS[d];
    [["just", -1], ["pythagorean", 1]].forEach(([t, side]) => {
      const v = deviation(t, d);
      const x = cx + side * (bw / 2 + 1) - bw / 2;
      const y0 = y(Math.max(0, v));
      const h = Math.max(Math.abs(y(v) - y(0)), v === 0 ? 0 : 1.5);
      el("rect", { x, y: y0, width: bw, height: h, rx: Math.min(3, bw / 2), class: `bar ${t}` }, svg);
    });
    // One generous hit target per degree for the tooltip.
    const hit = el("rect", { x: cx - band / 2, y: pad.t, width: band, height: H - pad.t - pad.b, class: "hit" }, svg);
    const show = () => {
      tip.hidden = false;
      tip.innerHTML = `<strong>${NOTE_LABELS[d]}</strong> Just ${signed(deviation("just", d))}¢ · Pythagorean ${signed(deviation("pythagorean", d))}¢`;
      tip.style.setProperty("--x", `${(cx / W) * 100}%`);
    };
    hit.addEventListener("pointerenter", show);
    hit.addEventListener("pointerleave", () => (tip.hidden = true));
  }
}

/* ---------- comma spiral ---------- */

let spiralDots = [];
function renderSpiral() {
  const svg = $("spiral");
  svg.replaceChildren(svg.querySelector("desc"));
  const pts = fifthsSpiral();
  el("circle", { r: 100, class: "pc-ring" }, svg);
  for (let pc = 0; pc < 12; pc += 1) {
    const a = (pc / 12) * 2 * Math.PI;
    const t = el("text", { x: 112 * Math.sin(a), y: -112 * Math.cos(a) + 4, class: "pc-lab" }, svg);
    t.textContent = NOTE_LABELS[pc];
  }
  const rOf = (k) => 44 + k * 4.6;
  const xy = (p) => {
    const a = (p.cents / 1200) * 2 * Math.PI;
    return [rOf(p.k) * Math.sin(a), -rOf(p.k) * Math.cos(a)];
  };
  // The spiral path: each fifth moves 701.955 cents clockwise and steps outward.
  let d = "";
  for (let i = 0; i < pts.length - 1; i += 1) {
    const from = pts[i].k * 701.955;
    for (let s = 0; s <= 24; s += 1) {
      const c = from + (701.955 * s) / 24;
      const r = rOf(pts[i].k + s / 24);
      const a = (c / 1200) * 2 * Math.PI;
      d += `${i === 0 && s === 0 ? "M" : "L"}${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`;
    }
  }
  el("path", { d, class: "spiral-path" }, svg);
  const [gx, gy] = xy(pts[12]);
  el("line", { x1: 0, y1: 0, x2: 0, y2: -104, class: "c-axis" }, svg);
  el("line", { x1: 0, y1: 0, x2: (gx * 104) / rOf(12), y2: (gy * 104) / rOf(12), class: "bs-axis" }, svg);
  spiralDots = pts.map((p) => {
    const [x, y] = xy(p);
    const c = el("circle", { cx: x.toFixed(2), cy: y.toFixed(2), r: p.k === 0 || p.k === 12 ? 5 : 3.6, class: p.k === 12 ? "sd last" : p.k === 0 ? "sd first" : "sd" }, svg);
    return c;
  });
  const cl = el("text", { x: 0, y: -2, class: "comma-lab" }, svg);
  cl.textContent = `+${cents(PYTHAGOREAN_COMMA).toFixed(2)}¢`;
  const cs = el("text", { x: 0, y: 12, class: "comma-sub" }, svg);
  cs.textContent = "B♯ over C";
}

function stackFifths() {
  // Twelve fifths folded into the octave above middle C, each a pure 3/2 above the last.
  const c4 = frequency("equal", 0, state.a4);
  const pts = fifthsSpiral();
  const step = 0.32;
  const ctx = audio.start();
  if (!ctx) return;
  const t0 = ctx.currentTime + 0.04;
  let end = t0;
  pts.forEach((p, i) => {
    end = Math.max(end, voice(ctx, audio.destination(), c4 * 2 ** (p.cents / 1200), t0 + i * step, i === 12 ? 1.6 : 0.26, 0.16));
    if (!reduceMotion()) {
      setTimeout(() => {
        const dot = spiralDots[i];
        dot.classList.remove("ping");
        void dot.getBoundingClientRect();
        dot.classList.add("ping");
      }, (t0 - ctx.currentTime + i * step) * 1000);
    }
  });
  // Then C and B-sharp together, so the comma beats.
  end = Math.max(end, voice(ctx, audio.destination(), c4, t0 + 12 * step, 1.6, 0.16));
  audio.busy(end);
}

function hearComma() {
  const c4 = frequency("equal", 0, state.a4);
  play([[c4, c4 * PYTHAGOREAN_COMMA]], { length: 3 });
}

/* ---------- table ---------- */

function renderTable() {
  const rows = table(state.a4);
  $("tt-body").replaceChildren(
    ...rows.map((r) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td class="num">${r.degree}</td><th scope="row">${NOTE_LABELS[r.degree]}</th><td class="num c-equal">${r.etCents.toFixed(0)}</td><td class="num c-just">${r.justFraction}</td><td class="num c-just">${r.justCents.toFixed(2)}</td><td class="num c-pythagorean">${r.pythFraction}</td><td class="num c-pythagorean">${r.pythCents.toFixed(2)}</td><td class="num c-equal">${r.hz.equal.toFixed(2)}</td><td class="num c-just">${r.hz.just.toFixed(2)}</td><td class="num c-pythagorean">${r.hz.pythagorean.toFixed(2)}</td>`;
      return tr;
    }),
  );
  $("tbl-sub").textContent = `The same table the CLI prints, with frequencies for the octave above middle C at A4 = ${state.a4} Hz.`;
}

function csv() {
  const head = "degree,pitch,et_ratio,et_cents,just_ratio,just_cents,pythagorean_ratio,pythagorean_cents,et_hz,just_hz,pythagorean_hz";
  const body = table(state.a4).map((r) =>
    [r.degree, r.name, r.etRatio.toFixed(6), r.etCents.toFixed(2), r.justFraction, r.justCents.toFixed(2), r.pythFraction, r.pythCents.toFixed(2), r.hz.equal.toFixed(3), r.hz.just.toFixed(3), r.hz.pythagorean.toFixed(3)].join(","),
  );
  return [head, ...body].join("\n");
}

let toastTimer = 0;
function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 2200);
}

/* ---------- wiring ---------- */

function setA4(hz) {
  if (!Number.isFinite(hz) || hz < 380 || hz > 480) return;
  state.a4 = hz;
  $("a4").value = String(hz);
  for (const b of document.querySelectorAll("#ref-seg .seg-btn")) b.setAttribute("aria-pressed", String(Number(b.dataset.hz) === hz));
  paintKeyboard();
  renderCompare();
  renderTable();
}

function setTuning(t) {
  state.tuning = t;
  paintKeyboard();
}

function init() {
  initTheme($("theme"));
  initSpotlight();
  audio.bindControls($("mute"), $("volume"));
  buildKeyboard();
  buildSounds();
  buildProg();

  const refs = $("ref-seg");
  for (const r of REFS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "seg-btn";
    b.dataset.hz = String(r.hz);
    b.textContent = r.name;
    b.title = r.title;
    b.addEventListener("click", () => setA4(r.hz));
    refs.append(b);
  }
  $("a4").addEventListener("change", (e) => setA4(Number(e.target.value)));
  for (const b of document.querySelectorAll("[data-tuning]")) b.addEventListener("click", () => setTuning(b.dataset.tuning));

  const chips = $("cmp-chips");
  for (const c of COMPARISONS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.dataset.id = c.id;
    b.textContent = c.name;
    b.addEventListener("click", () => {
      state.cmp = c.id;
      renderCompare();
    });
    chips.append(b);
  }
  $("cols").addEventListener("click", (e) => {
    const b = e.target.closest("[data-play]");
    if (b) playTuning(b.dataset.play);
  });
  $("play-pair").addEventListener("click", () => playTuning("equal", "just"));
  $("stack").addEventListener("click", stackFifths);
  $("hear-comma").addEventListener("click", hearComma);
  $("copy-csv").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(csv());
      toast("Copied the table as CSV");
    } catch {
      toast("Couldn't reach the clipboard");
    }
  });

  document.addEventListener("keydown", (e) => {
    if (typing(e) || e.repeat) return;
    const k = e.key.toLowerCase();
    const d = KEYMAP.indexOf(k);
    if (d >= 0) pressKey(d);
    else if (k === "1" || k === "2" || k === "3") setTuning(TUNINGS[Number(k) - 1]);
    else if (k === "p") playTuning("equal", "just");
    else if (k === "m") $("mute").click();
    else return;
    e.preventDefault();
  });

  $("comma-cents").textContent = cents(PYTHAGOREAN_COMMA).toFixed(2);
  setA4(440);
  renderChart();
  renderSpiral();
  let lastW = $("dev").getBoundingClientRect().width;
  new ResizeObserver(() => {
    const w = $("dev").getBoundingClientRect().width;
    if (Math.abs(w - lastW) > 8) {
      lastW = w;
      renderChart();
    }
  }).observe($("dev"));
}

init();
