import {
  PYTHAGOREAN_COMMA,
  SYNTONIC_COMMA,
  type Temperament,
  cents,
  convergents,
  degreeName,
  etRatio,
  justMajor,
  majorThirds,
  nearestRatio,
  parseFraction,
  pythagorean,
  quarterCommaMeantone,
  werckmeisterIII,
} from "./tuning.js";
import { type Tuning, noteName, parseNote, scale, tuning, tunings } from "./scale.js";
import { toScala } from "./scala.js";
import { TUNER_INTERVALS, beatTable, coincidences, noteBeats } from "./beats.js";
import { SAMPLE_RATE, demoBeats, demoSegments, encodeWav, renderDemo } from "./wav.js";
import { writeFileSync } from "node:fs";

/** "+3.91" / "-10.26": signed distance from equal temperament, for the temperament table. */
const signed = (x: number): string => `${x >= 0 ? "+" : "−"}${Math.abs(x).toFixed(2)}`;

const fifthName = (f: { from: number }): string => `${degreeName(f.from)}–${degreeName(f.from + 7)}`;

const temperamentTable = (temperaments: Temperament[]): string[] => {
  const rows: string[] = [];
  rows.push("# Historical temperaments (cents above C, distance from ET, major third above)");
  rows.push("");
  rows.push(`| Pitch | ET | ${temperaments.map((t) => `${t.name} | M3`).join(" | ")} |`);
  rows.push(`|------|---:|${temperaments.map(() => "---:|---:").join("|")}|`);
  const thirds = temperaments.map(majorThirds);
  for (let d = 0; d < 12; d += 1) {
    const cells = temperaments.map((t, i) => {
      const c = t.cents[d]!;
      return `${c.toFixed(2)} (${signed(c - 100 * d)}) | ${thirds[i]![d]!.toFixed(2)}`;
    });
    rows.push(`| ${degreeName(d)} | ${(100 * d).toFixed(2)} | ${cells.join(" | ")} |`);
  }
  rows.push("");
  for (const t of temperaments) {
    const sizes = new Map<string, string[]>();
    for (const f of t.fifths) {
      const key = f.cents.toFixed(2);
      sizes.set(key, [...(sizes.get(key) ?? []), fifthName(f)]);
    }
    const summary = [...sizes.entries()]
      .sort((a, b) => b[1].length - a[1].length)
      .map(([size, names]) => (names.length > 4 ? `${names.length} × ${size}` : `${names.join(", ")} = ${size}`))
      .join("; ");
    rows.push(`- ${t.name} fifths: ${summary} (pure 3/2 = ${cents(3 / 2).toFixed(2)}).`);
  }
  return rows;
};

const printTable = (): void => {
  const rows: string[] = [];
  rows.push("# Tuning table (octave-relative)");
  rows.push("");
  rows.push("| Degree | Pitch | ET ratio | ET cents | Just ratio | Just cents | Pythagorean ratio | Pythagorean cents |");
  rows.push("|-------:|------|---------:|---------:|-----------:|-----------:|------------------:|------------------:|");

  for (let d = 0; d < 12; d += 1) {
    const etR = etRatio(d);
    const just = justMajor[d];
    const justR = just ? parseFraction(just) : etR;
    const pyt = pythagorean(d);
    rows.push(
      `| ${d} | ${degreeName(d)} | ${etR.toFixed(6)} | ${cents(etR).toFixed(2)} | ${just ?? "—"} | ${cents(justR).toFixed(2)} | ${pyt.fraction} | ${cents(pyt.ratio).toFixed(2)} |`,
    );
  }

  rows.push("");
  rows.push(`Equal-temperament semitone factor: ${etRatio(1).toFixed(6)} (twelfth root of two: 2^(1/12)).`);
  rows.push(`Pythagorean comma: ${cents(PYTHAGOREAN_COMMA).toFixed(2)} cents, the gap left when twelve pure fifths try to close seven octaves.`);
  rows.push(`Syntonic comma: ${cents(SYNTONIC_COMMA).toFixed(2)} cents (81/80), the gap between four pure fifths and a pure major third.`);
  rows.push("");
  rows.push("Notes:");
  rows.push("- Just ratios are **conventions**; different eras and modes pick different commas and compromises.");
  rows.push("- Pythagorean ratios here stack pure fifths from C, from F (one fifth down) to F# (six up).");
  rows.push("- Bach’s world was not “12-TET as default”; practical keyboards still **tempered** fifths. The math is how we describe the compromise.");
  rows.push("");
  rows.push(...temperamentTable([quarterCommaMeantone, werckmeisterIII]));
  rows.push("");

  console.log(rows.join("\n"));
};

const APPROX_USAGE = "Usage: tuning-math approx <cents> [maxDenominator=32]";

/** `approx <cents> [maxDen]`: the simple fractions that best describe an interval given in cents. */
const printApprox = (args: string[]): void => {
  const [rawCents, rawDen = "32"] = args;
  const target = Number(rawCents);
  const maxDen = Number(rawDen);
  if (rawCents === undefined || !Number.isFinite(target) || !Number.isInteger(maxDen) || maxDen < 1) {
    throw new Error(APPROX_USAGE);
  }
  const fmt = (x: number): string => (Math.abs(x) < 0.005 ? "0.00" : `${x > 0 ? "+" : "−"}${Math.abs(x).toFixed(2)}`);
  const rows: string[] = [];
  rows.push(`# Simple ratios near ${target} cents (denominators up to ${maxDen})`);
  rows.push("");
  rows.push("| Convergent | Ratio | Cents | Error (cents) |");
  rows.push("|-----------:|------:|------:|--------------:|");
  convergents(target, maxDen).forEach((c, i) => {
    rows.push(`| ${i + 1} | ${c.num}/${c.den} | ${c.cents.toFixed(2)} | ${fmt(c.errorCents)} |`);
  });
  const best = nearestRatio(target, maxDen);
  rows.push("");
  rows.push(`Nearest fraction with denominator ≤ ${maxDen}: ${best.num}/${best.den} (${best.cents.toFixed(2)} cents, ${fmt(best.errorCents)}).`);
  rows.push("Each convergent beats every fraction with a smaller denominator; positive error means the fraction is sharp of the target.");
  console.log(rows.join("\n"));
};

const SCALE_USAGE = `Usage: tuning-math scale [tuning=et] [--root C4] [--a4 440]  (tunings: ${Object.keys(tunings).join(", ")})`;

/** Pull `--name value` pairs out of an argument list, leaving the positional arguments. */
const takeOptions = (args: string[], names: string[]): { positional: string[]; options: Map<string, string> } => {
  const positional: string[] = [];
  const options = new Map<string, string>();
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i]!;
    if (arg.startsWith("--")) {
      const value = args[i + 1];
      if (!names.includes(arg.slice(2)) || value === undefined) throw new Error(`Bad option: ${arg}`);
      options.set(arg.slice(2), value);
      i += 1;
    } else positional.push(arg);
  }
  return { positional, options };
};

/** `scale [tuning] [--root note] [--a4 hz]`: MIDI numbers and frequencies for one octave. */
const printScale = (args: string[]): void => {
  let parsed: ReturnType<typeof takeOptions>;
  try {
    parsed = takeOptions(args, ["root", "a4"]);
  } catch (err) {
    throw new Error(`${err instanceof Error ? err.message : String(err)}\n${SCALE_USAGE}`);
  }
  const { positional, options } = parsed;
  if (positional.length > 1) throw new Error(SCALE_USAGE);
  const t = tuning(positional[0] ?? "et");
  const root = parseNote(options.get("root") ?? "C4");
  const a4 = Number(options.get("a4") ?? "440");
  const fmt = (x: number): string => (Math.abs(x) < 0.005 ? "0.00" : `${x > 0 ? "+" : "−"}${Math.abs(x).toFixed(2)}`);
  const rows: string[] = [];
  rows.push(`# ${t.name}: one octave from ${noteName(root)}, A4 = ${a4} Hz`);
  rows.push("");
  rows.push("| MIDI | Note | Cents above root | Hz | ET Hz | vs ET (cents) |");
  rows.push("|-----:|-----|-----------------:|---:|------:|--------------:|");
  for (const n of scale(t, root, a4)) {
    rows.push(`| ${n.midi} | ${n.name} | ${n.cents.toFixed(2)} | ${n.hz.toFixed(2)} | ${n.etHz.toFixed(2)} | ${fmt(n.offsetCents)} |`);
  }
  rows.push("");
  rows.push("A4 (MIDI 69) is the anchor: every note sits at its tuning's distance from A, so C moves when the tuning changes.");
  console.log(rows.join("\n"));
};

const EXPORT_USAGE = `Usage: tuning-math export scl <tuning>  (tunings: ${Object.keys(tunings).join(", ")})`;

/** `export scl <tuning>`: a Scala .scl file on stdout, ready to redirect into a synth's tuning folder. */
const printExport = (args: string[]): void => {
  const [format, name, ...extra] = args;
  if (format !== "scl" || name === undefined || extra.length > 0) throw new Error(EXPORT_USAGE);
  const key = name.toLowerCase();
  process.stdout.write(toScala(tuning(key), `${key}.scl`));
};

const BEATS_USAGE = [
  "Usage: tuning-math beats <lower> <upper> [--tuning et] [--a4 440]   beat rate between two notes",
  `       tuning-math beats [--tuning et] [--root F3] [--a4 440]       tuner's table of thirds, fourths, fifths and sixths  (tunings: ${Object.keys(tunings).join(", ")})`,
].join("\n");

const wideOrNarrow = (offsetCents: number): string => (Math.abs(offsetCents) < 0.005 ? "pure" : offsetCents > 0 ? "wide" : "narrow");

/** `beats <lower> <upper>`: the partials that nearly coincide and how fast they beat. */
const printNoteBeats = (t: Tuning, lower: number, upper: number, a4: number): void => {
  const b = noteBeats(t, lower, upper, a4);
  const rows: string[] = [];
  rows.push(`# Beats between ${b.lower.name} and ${b.upper.name} (${t.name}, A4 = ${a4} Hz)`);
  rows.push("");
  rows.push(`${b.lower.name} = ${b.lower.hz.toFixed(2)} Hz, ${b.upper.name} = ${b.upper.hz.toFixed(2)} Hz: an interval of ${b.intervalCents.toFixed(2)} cents.`);
  if (b.beats === undefined) {
    rows.push("No partials up to the 16th come within 50 cents of coinciding, so there is no beat rate to count.");
  } else {
    const c = b.beats;
    rows.push(
      `Nearest pure interval: ${c.lowerPartial}:${c.upperPartial}, which this is ${Math.abs(c.offsetCents).toFixed(2)} cents ${wideOrNarrow(c.offsetCents)}.`,
    );
    rows.push(
      `Coinciding partials: ${c.lowerPartial} × ${b.lower.name} = ${c.lowerPartialHz.toFixed(2)} Hz and ${c.upperPartial} × ${b.upper.name} = ${c.upperPartialHz.toFixed(2)} Hz.`,
    );
    rows.push(`Beat rate: ${c.beatsPerSecond.toFixed(2)} beats per second.`);
    rows.push("");
    rows.push(`| ${b.lower.name} partial | ${b.upper.name} partial | Hz | Hz | Beats/s | Cents |`);
    rows.push("|---:|---:|---:|---:|---:|---:|");
    for (const p of coincidences(b.lower.hz, b.upper.hz)) {
      rows.push(
        `| ${p.lowerPartial} | ${p.upperPartial} | ${p.lowerPartialHz.toFixed(2)} | ${p.upperPartialHz.toFixed(2)} | ${p.beatsPerSecond.toFixed(2)} | ${signed(p.offsetCents)} |`,
      );
    }
  }
  console.log(rows.join("\n"));
};

/** `beats` with no notes: the beat rates a tuner checks across one octave. */
const printBeatTable = (t: Tuning, root: number, a4: number): void => {
  const rows: string[] = [];
  rows.push(`# Beat rates in ${t.name}, from ${noteName(root)} (A4 = ${a4} Hz)`);
  rows.push("");
  rows.push(`| Lower | ${TUNER_INTERVALS.map((iv) => `${iv.name} | beats/s`).join(" | ")} |`);
  rows.push(`|------|${TUNER_INTERVALS.map(() => "-----|-------:").join("|")}|`);
  for (const row of beatTable(t, root, a4)) {
    const cells = row.intervals.map((b) => `${b.upper.name} | ${b.beats ? b.beats.beatsPerSecond.toFixed(2) : "—"}`);
    rows.push(`| ${row.lower.name} | ${cells.join(" | ")} |`);
  }
  rows.push("");
  rows.push("Beats per second between the lowest coinciding partials (5:4 for the third, 4:3, 3:2 and 5:3). A pure interval beats at 0.");
  rows.push("In equal temperament each column rises by a factor of 2^(1/12) per semitone, the even ladder a tuner listens for.");
  console.log(rows.join("\n"));
};

const printBeats = (args: string[]): void => {
  let parsed: ReturnType<typeof takeOptions>;
  try {
    parsed = takeOptions(args, ["tuning", "root", "a4"]);
  } catch (err) {
    throw new Error(`${err instanceof Error ? err.message : String(err)}\n${BEATS_USAGE}`);
  }
  const { positional, options } = parsed;
  const t = tuning(options.get("tuning") ?? "et");
  const a4 = Number(options.get("a4") ?? "440");
  if (positional.length === 2) printNoteBeats(t, parseNote(positional[0]!), parseNote(positional[1]!), a4);
  else if (positional.length === 0) printBeatTable(t, parseNote(options.get("root") ?? "F3"), a4);
  else throw new Error(BEATS_USAGE);
};

const WAV_USAGE = `Usage: tuning-math wav <tuning> [--out <tuning>.wav] [--root C4] [--a4 440]  (tunings: ${Object.keys(tunings).join(", ")})`;

/** `wav <tuning>`: a listening demo as a 16-bit WAV file, scale then third, fifth and triad. */
const printWav = (args: string[]): void => {
  let parsed: ReturnType<typeof takeOptions>;
  try {
    parsed = takeOptions(args, ["out", "root", "a4"]);
  } catch (err) {
    throw new Error(`${err instanceof Error ? err.message : String(err)}\n${WAV_USAGE}`);
  }
  const { positional, options } = parsed;
  if (positional.length !== 1) throw new Error(WAV_USAGE);
  const key = positional[0]!.toLowerCase();
  const t = tuning(key);
  const root = parseNote(options.get("root") ?? "C4");
  const a4 = Number(options.get("a4") ?? "440");
  const out = options.get("out") ?? `${key}.wav`;
  const segments = demoSegments(t, root, a4);
  const samples = renderDemo(segments);
  writeFileSync(out, encodeWav(samples));
  const beats = demoBeats(t, root, a4);
  const rate = (x: number | undefined): string => (x === undefined ? "—" : `${x.toFixed(2)}/s`);
  console.log(
    `Wrote ${out}: ${(samples.length / SAMPLE_RATE).toFixed(1)} s, ${SAMPLE_RATE} Hz 16-bit mono, ${samples.length} samples. ` +
      `${t.name}: one octave from ${noteName(root)}, then the major third, fifth and triad on ${noteName(root)} ` +
      `(third beats ${rate(beats.third)}, fifth ${rate(beats.fifth)}).`,
  );
};

const main = (): void => {
  const [command, ...rest] = process.argv.slice(2);
  if (command === undefined) printTable();
  else if (command === "approx") printApprox(rest);
  else if (command === "scale") printScale(rest);
  else if (command === "export") printExport(rest);
  else if (command === "beats") printBeats(rest);
  else if (command === "wav") printWav(rest);
  else throw new Error(`Unknown command: ${command}\n${APPROX_USAGE}\n${SCALE_USAGE}\n${EXPORT_USAGE}\n${BEATS_USAGE}\n${WAV_USAGE}`);
};

try {
  main();
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
}
