import { PYTHAGOREAN_COMMA, SYNTONIC_COMMA, cents, etRatio, table } from "./tuning.js";

const USAGE = "Usage: tuning-math [--a4 <Hz>] [--csv]";

const parseArgs = (argv: string[]): { a4: number | null; csv: boolean } => {
  let a4: number | null = null;
  let csv = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg === "--csv") csv = true;
    else if (arg === "--a4") {
      a4 = Number(argv[i + 1]);
      i += 1;
      if (!Number.isFinite(a4) || a4 < 200 || a4 > 1000) throw new Error(`--a4 needs a frequency in Hz between 200 and 1000.\n${USAGE}`);
    } else throw new Error(`Unknown argument: ${arg}\n${USAGE}`);
  }
  return { a4, csv };
};

const main = (): void => {
  const { a4, csv } = parseArgs(process.argv.slice(2));
  const rows = table(a4 ?? 440);

  if (csv) {
    const head = "degree,pitch,et_ratio,et_cents,just_ratio,just_cents,pythagorean_ratio,pythagorean_cents,et_hz,just_hz,pythagorean_hz";
    const body = rows.map((r) =>
      [r.degree, r.name, r.etRatio.toFixed(6), r.etCents.toFixed(2), r.justFraction, r.justCents.toFixed(2), r.pythFraction, r.pythCents.toFixed(2), r.hz.equal.toFixed(3), r.hz.just.toFixed(3), r.hz.pythagorean.toFixed(3)].join(","),
    );
    console.log([head, ...body].join("\n"));
    return;
  }

  const out: string[] = [];
  out.push("# Tuning table (octave-relative)");
  out.push("");
  const hzHead = a4 ? ` ET Hz | Just Hz | Pythagorean Hz |` : "";
  const hzRule = a4 ? `------:|--------:|---------------:|` : "";
  out.push(`| Degree | Pitch | ET ratio | ET cents | Just ratio | Just cents | Pythagorean ratio | Pythagorean cents |${hzHead}`);
  out.push(`|-------:|------|---------:|---------:|-----------:|-----------:|------------------:|------------------:|${hzRule}`);
  for (const r of rows) {
    const hz = a4 ? ` ${r.hz.equal.toFixed(2)} | ${r.hz.just.toFixed(2)} | ${r.hz.pythagorean.toFixed(2)} |` : "";
    out.push(
      `| ${r.degree} | ${r.name} | ${r.etRatio.toFixed(6)} | ${r.etCents.toFixed(2)} | ${r.justFraction} | ${r.justCents.toFixed(2)} | ${r.pythFraction} | ${r.pythCents.toFixed(2)} |${hz}`,
    );
  }
  out.push("");
  if (a4) out.push(`Frequencies are for the octave above middle C, with A4 = ${a4} Hz in equal temperament and every tuning sharing that C.`);
  out.push(`Equal-temperament semitone factor: ${etRatio(1).toFixed(6)} (twelfth root of two: 2^(1/12)).`);
  out.push(`Pythagorean comma: ${cents(PYTHAGOREAN_COMMA).toFixed(2)} cents, the gap left when twelve pure fifths try to close seven octaves.`);
  out.push(`Syntonic comma: ${cents(SYNTONIC_COMMA).toFixed(2)} cents, how much wider the Pythagorean major third (81/64) is than the just one (5/4).`);
  out.push("");
  out.push("Notes:");
  out.push("- Just ratios are **conventions**; different eras and modes pick different commas and compromises.");
  out.push("- Pythagorean ratios here stack pure fifths from C, from F (one fifth down) to F# (six up).");
  out.push("- Bach’s world was not “12-TET as default”; practical keyboards still **tempered** fifths. The math is how we describe the compromise.");
  out.push("");

  console.log(out.join("\n"));
};

main();
