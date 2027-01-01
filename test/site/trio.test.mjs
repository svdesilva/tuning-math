import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { lcm, lcmAll, parseRatio } from "../../site/polyrhythm/rhythm.js";
import { intervalVector, primeForm, parseSet } from "../../site/harmony/pcset.js";

const site = resolve(dirname(fileURLToPath(import.meta.url)), "../../site");
const pages = ["index.html", "polyrhythm/index.html", "harmony/index.html"];

test("all three instruments are pages of one site, with the same tab bar", () => {
  for (const p of pages) {
    const html = readFileSync(join(site, p), "utf8");
    assert.match(html, /class="trio-tabs"/, p);
    assert.equal((html.match(/aria-current="page"/g) ?? []).length, 2, `${p}: current tab and footer entry`);
  }
});

test("every local file a page loads exists", () => {
  for (const p of pages) {
    const html = readFileSync(join(site, p), "utf8");
    const refs = [...html.matchAll(/(?:src|href)="([^"#:]+\.(?:js|css))"/g)].map((m) => m[1]);
    assert.ok(refs.length >= 4, p);
    for (const r of refs) assert.ok(existsSync(join(site, dirname(p), r)), `${p} -> ${r}`);
  }
});

test("the polyrhythm and harmony modules still compute", () => {
  assert.equal(lcm(3, 4), 12);
  assert.equal(lcmAll([3, 4, 5]), 60);
  assert.deepEqual(parseRatio("3:4"), [3, 4]);
  assert.deepEqual(intervalVector(parseSet("0 4 7")), [0, 0, 1, 1, 1, 0]);
  assert.deepEqual(primeForm(parseSet("0 4 7")), [0, 3, 7]);
});
