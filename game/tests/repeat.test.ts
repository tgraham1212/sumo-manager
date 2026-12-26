import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fingerprint } from "../src/realism/fingerprint.ts";
import { realWorld } from "../src/start/real.ts";
import { playTournament } from "../src/world/world.ts";
import { files, outside } from "./code.ts";
import { runYears, settings } from "./help.ts";
import { fileOf, invented } from "./invented.ts";

const seven = runYears(7, 10).world;

test("the same seed gives the same world", () => {
  const again = runYears(7, 10).world;
  assert.deepEqual(again, seven);
  assert.equal(fingerprint(again), fingerprint(seven));
});

test("the same start file gives the same world", () => {
  const file = fileOf(invented(3));
  const levels = (seed: number) => realWorld(seed, structuredClone(file), settings()).wrestlers.map(({ level }) => level);
  assert.notDeepEqual(levels(8), levels(7), "hidden numbers are drawn again for each seed");
  const run = (seed: number) => {
    const world = realWorld(seed, structuredClone(file), settings());
    for (let i = 0; i < 30; i++) playTournament(world);
    return world;
  };
  const [one, again] = [run(7), run(7)];
  assert.deepEqual(again, one);
  assert.equal(fingerprint(again), fingerprint(one));
  const other = run(8);
  assert.notEqual(fingerprint(other), fingerprint(one));
  assert.notDeepEqual(other.list, one.list);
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
