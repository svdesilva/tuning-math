import {
  PYTHAGOREAN_COMMA,
  SYNTONIC_COMMA,
  type Temperament,
  cents,
  degreeName,
  etRatio,
  justMajor,
  majorThirds,
  parseFraction,
  pythagorean,
  quarterCommaMeantone,
  werckmeisterIII,
} from "./tuning.js";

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

const main = (): void => {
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

main();
