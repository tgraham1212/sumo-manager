import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { test } from "node:test";
import { check, readSettings } from "../src/world/settings.ts";
import { paths, withoutEffect } from "./changes.ts";

const file = readFileSync("game/settings.json", "utf8");
const shape = { bouts: { weight: 0, odds: [0, 0] } };

test("the settings file is complete", () => {
  assert.equal(readSettings(file).start.year, JSON.parse(file).start.year);
});

test("a missing setting is refused by name", () => {
  assert.throws(() => check(shape, { bouts: { weight: 1 } }), /missing: bouts\.odds/);
  assert.throws(() => check(shape, { bouts: { weight: 1, odds: [1] } }), /bouts\.odds needs 2/);
  assert.throws(() => check(shape, {}), /missing: bouts/);
});

test("an unknown setting is refused by name", () => {
  const extra = { bouts: { weight: 1, odds: [1, 2], wait: 3 } };
  assert.throws(() => check(shape, extra), /unknown: bouts\.wait/);
});

test("a setting that is not a number is refused", () => {
  for (const wrong of ["1", null, NaN, Infinity, true, [1]]) {
    assert.throws(() => check(shape, { bouts: { weight: wrong, odds: [1, 2] } }), /bouts\.weight/);
  }
  assert.throws(() => check(shape, { bouts: { weight: 1, odds: { a: 1 } } }), /bouts\.odds/);
});

test("changing any setting changes the world", async () => {
  const all = paths();
  assert.ok(all.length > 500);
  assert.deepEqual(await withoutEffect(all, Math.min(4, availableParallelism())), []);
});
