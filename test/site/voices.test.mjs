import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_VOICE, VOICES, voiceById } from "../../site/voices.js";

test("every sound has a unique id, a name and a player", () => {
  assert.equal(new Set(VOICES.map((v) => v.id)).size, VOICES.length);
  for (const v of VOICES) {
    assert.ok(v.name && v.title);
    assert.equal(typeof v.play, "function");
  }
});

test("an unknown or stale saved sound falls back to the default", () => {
  assert.equal(voiceById("kazoo").id, DEFAULT_VOICE);
  assert.equal(voiceById(null).id, DEFAULT_VOICE);
  assert.equal(voiceById("organ").id, "organ");
});
