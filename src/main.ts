import { PYTHAGOREAN_COMMA, cents, degreeName, etRatio, justMajor, parseFraction, pythagorean } from "./tuning.js";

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
  rows.push("");
  rows.push("Notes:");
  rows.push("- Just ratios are **conventions**; different eras and modes pick different commas and compromises.");
  rows.push("- Pythagorean ratios here stack pure fifths from C, from F (one fifth down) to F# (six up).");
  rows.push("- Bach’s world was not “12-TET as default”; practical keyboards still **tempered** fifths. The math is how we describe the compromise.");
  rows.push("");

  console.log(rows.join("\n"));
};

main();
