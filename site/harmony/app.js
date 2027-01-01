import {
  complement,
  intervalVector,
  invert,
  label,
  midiToHz,
  noteNames,
  normalForm,
  orbitSize,
  parseSet,
  pretty,
  primeForm,
  setClassName,
  symmetries,
  toText,
  transposeSorted,
  voicing,
  NOTE_NAMES,
} from "./pcset.js";
import * as audio from "../audio.js";
import { initSpotlight, initTheme, reduceMotion, typing } from "../ui.js";

const $ = (id) => document.getElementById(id);
const SVG = "http://www.w3.org/2000/svg";
const R = 80;
const PRESETS = [
  { name: "C major", set: "C E G" },
  { name: "A minor", set: "A C E" },
  { name: "Diminished 7th", set: "0 3 6 9" },
  { name: "Augmented", set: "0 4 8" },
  { name: "Tristan chord", set: "F B D# G#" },
  { name: "All-interval", set: "0 1 4 6" },
  { name: "Pentatonic", set: "C D E G A" },
  { name: "Whole-tone", set: "0 2 4 6 8 10" },
  { name: "Diatonic", set: "C D E F G A B" },
];
const IC_NAMES = ["m2 / M7", "M2 / m7", "m3 / M6", "M3 / m6", "P4 / P5", "tritone"];

const state = { set: [0, 4, 7], op: "T", n: 4, animating: false };
const sub = (n) => `<sub>${n}</sub>`;
const pos = (pc, r = R) => {
  const a = (pc * Math.PI) / 6;
  return [r * Math.sin(a), -r * Math.cos(a)];
};
const fmtSet = (s) => (s.length ? `{ ${s.join(", ")} }` : "{ }");
const apply = (set, op, n) => (op === "T" ? transposeSorted(set, n) : invert(set, n));

/* ---------- clock ---------- */

function buildClock() {
  const ticks = $("ticks");
  for (let i = 0; i < 60; i += 1) {
    const major = i % 5 === 0;
    const [x1, y1] = pos(i / 5, major ? 86 : 88);
    const [x2, y2] = pos(i / 5, 91);
    const l = document.createElementNS(SVG, "line");
    l.setAttribute("x1", x1.toFixed(2));
    l.setAttribute("y1", y1.toFixed(2));
    l.setAttribute("x2", x2.toFixed(2));
    l.setAttribute("y2", y2.toFixed(2));
    l.setAttribute("class", major ? "tick major" : "tick");
    ticks.append(l);
  }
  const points = $("points");
  for (let pc = 0; pc < 12; pc += 1) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "pt";
    b.dataset.pc = String(pc);
    const [x, y] = pos(pc, 50 * (R / 100) * 2); // the ring sits at 80% of the radius
    b.style.setProperty("--x", `${50 + x / 2}%`);
    b.style.setProperty("--y", `${50 + y / 2}%`);
    b.innerHTML = `<span class="pt-name">${pretty(NOTE_NAMES[pc])}</span><span class="pt-num">${pc === 10 ? "t" : pc === 11 ? "e" : pc}</span>`;
    b.setAttribute("aria-label", `${pretty(NOTE_NAMES[pc])}, pitch class ${pc}`);
    b.addEventListener("click", () => toggle(pc));
    b.addEventListener("keydown", (e) => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (d) {
        e.preventDefault();
        points.children[(pc + d + 12) % 12].focus();
      }
    });
    points.append(b);
  }
}

function polygonPoints(set) {
  return set.map((pc) => pos(pc).map((v) => v.toFixed(2)).join(",")).join(" ");
}

function drawShape() {
  const { set } = state;
  $("poly").setAttribute("points", set.length >= 2 ? polygonPoints(set) : "");
  const verts = $("verts");
  verts.replaceChildren(
    ...set.map((pc) => {
      const [x, y] = pos(pc);
      const c = document.createElementNS(SVG, "circle");
      c.setAttribute("cx", x.toFixed(2));
      c.setAttribute("cy", y.toFixed(2));
      c.setAttribute("r", "4");
      c.setAttribute("class", "vert");
      return c;
    }),
  );
  for (const b of $("points").children) {
    const on = set.includes(Number(b.dataset.pc));
    b.setAttribute("aria-pressed", String(on));
  }
}

function drawPreview() {
  const target = state.set.length ? apply(state.set, state.op, state.n) : [];
  $("preview").setAttribute("points", target.length >= 2 ? polygonPoints(target) : "");
  const axis = $("axis");
  if (state.op === "I") {
    axis.setAttribute("visibility", "visible");
    axis.setAttribute("transform", `rotate(${state.n * 15})`);
  } else {
    axis.setAttribute("visibility", "hidden");
  }
}

/* ---------- analysis ---------- */

function render() {
  const { set } = state;
  drawShape();
  drawPreview();
  const empty = set.length === 0;
  $("set-text").textContent = fmtSet(set);
  $("set-names").textContent = noteNames(set).map(pretty).join(" ");
  const pf = empty ? null : label(primeForm(set));
  const name = pf && setClassName(pf);
  $("set-class").textContent = empty
    ? "Tap a note on the clock, or type a set."
    : `${set.length} ${set.length === 1 ? "note" : "notes"}${name ? ` · ${name}` : ""}`;
  $("normal").textContent = empty ? "–" : `[${normalForm(set).join(", ")}]`;
  $("prime").textContent = pf ?? "–";
  const vec = intervalVector(set);
  $("vector").textContent = empty ? "–" : `<${vec.join("")}>`;
  $("complement").textContent = set.length === 12 ? "{ } (none left)" : empty ? "all twelve" : fmtSet(complement(set));
  $("center-label").textContent = pf ?? "∅";
  $("center-sub").textContent = empty ? "empty set" : "prime form";
  renderVector(vec);
  renderOps();
  $("play-chord").disabled = empty;
  $("play-arp").disabled = empty;
  $("clear").disabled = empty;
  $("apply").disabled = empty || state.animating;
  const input = $("set-input");
  if (document.activeElement !== input) input.value = toText(set);
  try {
    history.replaceState(null, "", empty ? location.pathname : `#${set.join("-")}`);
  } catch {}
}

function renderVector(vec) {
  const max = Math.max(1, ...vec);
  $("ivec-bars").replaceChildren(
    ...vec.map((count, i) => {
      const li = document.createElement("li");
      li.className = "ic";
      li.innerHTML = `<span class="ic-count num">${count}</span><span class="ic-track"><span class="ic-bar"></span></span><span class="ic-label"><b>ic${i + 1}</b><span>${IC_NAMES[i]}</span></span><span class="sr"> pairs</span>`;
      const bar = li.querySelector(".ic-bar");
      bar.style.setProperty("--h", `${(count / max) * 100}%`);
      if (count === 0) bar.classList.add("zero");
      li.title = `${count} ${count === 1 ? "pair" : "pairs"} a ${IC_NAMES[i]} apart`;
      return li;
    }),
  );
}

function renderOps() {
  const { set, op, n } = state;
  $("n-out").textContent = `n = ${n}`;
  $("apply-name").innerHTML = `${op}${sub(n)}`;
  for (const b of document.querySelectorAll("[data-op]")) b.setAttribute("aria-pressed", String(b.dataset.op === op));
  if (!set.length) {
    $("op-desc").textContent = "";
    $("sym").textContent = "";
    return;
  }
  const target = apply(set, op, n);
  $("op-desc").innerHTML =
    op === "T"
      ? `T${sub(n)} adds ${n} to every note: ${fmtSet(set)} becomes ${fmtSet(target)}. The dashed outline shows where it lands.`
      : `I${sub(n)} sends each note x to ${n} − x, a mirror across the axis through ${n / 2}: ${fmtSet(set)} becomes ${fmtSet(target)}.`;
  const sym = symmetries(set);
  const ops = [...sym.t.map((k) => `T${sub(k)}`), ...sym.i.map((k) => `I${sub(k)}`)];
  const size = orbitSize(set);
  $("sym").innerHTML = `Maps onto itself under ${ops.join(", ")}. Its set class has <strong>${size}</strong> ${size === 1 ? "member" : "distinct members"} (24 ÷ ${24 / size}).`;
}

/* ---------- changes ---------- */

function setSet(next, { sound = false } = {}) {
  state.set = [...new Set(next)].sort((a, b) => a - b);
  $("set-err").textContent = "";
  $("set-input").removeAttribute("aria-invalid");
  for (const c of document.querySelectorAll("#presets .chip")) c.setAttribute("aria-pressed", "false");
  render();
  if (sound) playChord();
}

function toggle(pc) {
  const on = state.set.includes(pc);
  setSet(on ? state.set.filter((x) => x !== pc) : [...state.set, pc]);
  if (!on) playNotes([voicing([pc])[0]], 0, 0.9);
}

function runOp() {
  if (!state.set.length || state.animating) return;
  const target = apply(state.set, state.op, state.n);
  const shape = $("shape");
  const finish = () => {
    shape.classList.add("no-anim");
    shape.style.transform = "";
    shape.getBoundingClientRect();
    shape.classList.remove("no-anim");
    state.animating = false;
    setSet(target);
    playChord();
  };
  if (reduceMotion()) return finish();
  state.animating = true;
  $("apply").disabled = true;
  const theta = state.n * 15;
  if (state.op === "I") {
    shape.classList.add("no-anim");
    shape.style.transform = `rotate(${theta}deg) scaleX(1) rotate(${-theta}deg)`;
    shape.getBoundingClientRect();
    shape.classList.remove("no-anim");
    shape.style.transform = `rotate(${theta}deg) scaleX(-1) rotate(${-theta}deg)`;
  } else {
    shape.style.transform = `rotate(${state.n * 30}deg)`;
  }
  let done = false;
  const end = () => {
    if (done) return;
    done = true;
    finish();
  };
  shape.addEventListener("transitionend", end, { once: true });
  setTimeout(end, 1100);
}

/* ---------- sound ---------- */

// A soft, bell-like electric piano: a few harmonics through a lowpass that closes as the note decays.
function pianoNote(ctx, dest, freq, t, peak, length) {
  const osc = ctx.createOscillator();
  osc.setPeriodicWave(audio.harmonics([1, 0.42, 0.2, 0.1, 0.05, 0.03]));
  osc.frequency.value = freq;
  const shimmer = ctx.createOscillator();
  shimmer.type = "sine";
  shimmer.frequency.value = freq * 2.0;
  shimmer.detune.value = 3;
  const sg = ctx.createGain();
  sg.gain.value = 0.12;
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.Q.value = 0.4;
  lp.frequency.setValueAtTime(Math.min(9000, freq * 10), t);
  lp.frequency.exponentialRampToValueAtTime(Math.max(400, freq * 2.5), t + 1.2);
  const g = ctx.createGain();
  const end = audio.envelope(g.gain, t, { peak, attack: 0.008, decay: 1.4, sustain: 0.35, length, release: 0.6 });
  osc.connect(lp);
  shimmer.connect(sg).connect(lp);
  lp.connect(g).connect(dest);
  osc.start(t);
  shimmer.start(t);
  osc.stop(end);
  shimmer.stop(end);
  return end;
}

function playNotes(midis, spacing = 0, length = 1.6) {
  const ctx = audio.start();
  if (!ctx || !midis.length) return;
  const t0 = ctx.currentTime + 0.03;
  const peak = 0.26 / Math.sqrt(spacing ? 1 : midis.length);
  let end = t0;
  midis.forEach((m, i) => {
    end = Math.max(end, pianoNote(ctx, audio.destination(), midiToHz(m), t0 + i * spacing, peak, length));
  });
  audio.busy(end);
  pulseClock(midis.map((m) => m % 12), spacing);
}

function playChord() {
  if (state.set.length) playNotes(voicing(state.set), 0, 1.6);
}

function playArp() {
  if (!state.set.length) return;
  const up = voicing(state.set);
  const top = up.length > 1 ? [up[0] + 12] : [];
  playNotes([...up, ...top], 0.16, 0.5);
}

function pulseClock(pcs, spacing) {
  if (reduceMotion()) return;
  pcs.forEach((pc, i) => {
    const b = $("points").children[pc];
    setTimeout(() => {
      b.classList.remove("ping");
      void b.offsetWidth;
      b.classList.add("ping");
    }, i * spacing * 1000);
  });
}

/* ---------- start-up ---------- */

function init() {
  buildClock();
  initTheme($("theme"));
  initSpotlight();
  audio.bindControls($("mute"), $("volume"));

  const chips = $("presets");
  for (const p of PRESETS) {
    const c = document.createElement("button");
    c.type = "button";
    c.className = "chip";
    c.textContent = p.name;
    c.setAttribute("aria-pressed", "false");
    c.addEventListener("click", () => {
      setSet(parseSet(p.set), { sound: true });
      c.setAttribute("aria-pressed", "true");
    });
    chips.append(c);
  }

  $("entry").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = $("set-input");
    try {
      setSet(parseSet(input.value));
      input.blur();
    } catch (err) {
      $("set-err").textContent = err.message;
      input.setAttribute("aria-invalid", "true");
    }
  });
  $("play-chord").addEventListener("click", playChord);
  $("play-arp").addEventListener("click", playArp);
  $("clear").addEventListener("click", () => setSet([]));
  for (const b of document.querySelectorAll("[data-op]")) {
    b.addEventListener("click", () => {
      state.op = b.dataset.op;
      render();
    });
  }
  const step = (d) => {
    state.n = (state.n + d + 12) % 12;
    render();
  };
  $("n-down").addEventListener("click", () => step(-1));
  $("n-up").addEventListener("click", () => step(1));
  $("apply").addEventListener("click", runOp);

  document.addEventListener("keydown", (e) => {
    if (typing(e)) return;
    const k = e.key.toLowerCase();
    if (k === "p") playChord();
    else if (k === "a") playArp();
    else if (k === "m") $("mute").click();
    else return;
    e.preventDefault();
  });

  const fromHash = location.hash.slice(1);
  if (/^\d{1,2}(-\d{1,2})*$/.test(fromHash)) {
    try {
      state.set = parseSet(fromHash.replaceAll("-", " "));
    } catch {}
  }
  render();
}

init();
