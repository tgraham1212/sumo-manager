import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fingerprint } from "../src/realism/fingerprint.ts";
import { files, outside } from "./code.ts";
import { runYears } from "./help.ts";

const seven = runYears(7, 10).world;

test("the same seed gives the same world", () => {
  const again = runYears(7, 10).world;
  assert.deepEqual(again, seven);
  assert.equal(fingerprint(again), fingerprint(seven));
});

test("another seed gives another world", () => {
  const other = runYears(8, 1).world;
  const same = runYears(7, 1).world;
  assert.notEqual(fingerprint(other), fingerprint(same));
  assert.notDeepEqual(other.list, same.list);
});

test("a world matches its recorded fingerprint", () => {
  // A pull request that means to change the world records the new one, so no change goes unseen.
  const recorded = JSON.parse(readFileSync("game/tests/fingerprint.json", "utf8"));
  assert.equal(fingerprint(seven), recorded["seed 7, 10 years"]);
});

test("only our own maths is used", () => {
  for (const file of files("game/src")) {
    const found = outside(readFileSync(file, "utf8"));
    assert.deepEqual(found.filter((name) => name.startsWith("Math") || name === "**"), [], file);
  }
});

test("a fingerprint notices the smallest change", () => {
  const before = fingerprint(seven);
  const who = seven.wrestlers[100]!;
  const changes: [() => void, () => void][] = [
    [() => (who.level += 1e-12), () => (who.level -= 1e-12)],
    [() => (who.name += "a"), () => (who.name = who.name.slice(0, -1))],
    [() => (who.lostSalary += 1), () => (who.lostSalary -= 1)],
    [() => (seven.choices[0]!.chosen += 1), () => (seven.choices[0]!.chosen -= 1)],
  ];
  const level = who.level;
  for (const [change, undo] of changes) {
    change();
    assert.notEqual(fingerprint(seven), before);
    undo();
    who.level = level;
    assert.equal(fingerprint(seven), before);
  }
  // A saved world has no −0, so 0 and −0 must look the same.
  assert.equal(fingerprint({ ...seven, tournament: -0 }), fingerprint({ ...seven, tournament: 0 }));
});
