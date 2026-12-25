import assert from "node:assert/strict";
import { test } from "node:test";
import { chanceToLeave, decideToLeave, nextPressure, pressureChance } from "../src/careers/leaving.ts";
import { luck } from "../src/world/luck.ts";
import { TITLE } from "../src/world/types.ts";
import { settings } from "./help.ts";

const leaving = settings().leaving;
const bad = { wins: 6, champion: false };
const yokozuna = (pressure: number, will = 0) => ({
  will,
  pressure,
  lostSalary: 0,
  best: 180,
  level: 150,
  route: 0,
  age: 33,
  tournaments: 90,
  rank: { title: TITLE.yokozuna, number: 1, side: 0 },
});

test("pressure rises until the yokozuna retires", () => {
  let pressure = 0;
  let before = 0;
  while (before < 1) {
    pressure = nextPressure(pressure, bad, leaving);
    const now = pressureChance(pressure, leaving);
    assert.ok(now > before, `step ${pressure}`);
    before = now;
  }
  // Even the most stubborn one gives in at last.
  for (let seed = 0; seed < 200; seed++) {
    const source = luck(seed, "test", 0);
    let steps = 0;
    let tournaments = 0;
    do {
      steps = nextPressure(steps, bad, leaving);
      tournaments++;
    } while (!decideToLeave(yokozuna(steps, 2), source, leaving));
    assert.ok(tournaments < 40, `${tournaments} tournaments`);
  }
});

test("ten wins ease it and a title clears it", () => {
  assert.equal(nextPressure(5, { wins: 10, champion: false }, leaving), 2);
  assert.equal(nextPressure(2, { wins: 12, champion: false }, leaving), 0);
  assert.equal(nextPressure(9, { wins: 13, champion: true }, leaving), 0);
  assert.equal(pressureChance(0, leaving), 0);
});

test("a stronger will holds out longer", () => {
  const chance = (will: number) => chanceToLeave(yokozuna(3, will), leaving).chance;
  assert.ok(chance(1) < chance(0) && chance(0) < chance(-1));
});

test("a yokozuna grows old like anyone else", () => {
  const at = (age: number) => chanceToLeave({ ...yokozuna(0), age, level: 180 }, leaving);
  assert.ok(at(28).chance < 0.01, `${at(28).chance} at 28`);
  assert.ok(at(36).chance > 3 * at(28).chance);
  assert.equal(at(36).reason, "age");
  assert.equal(chanceToLeave(yokozuna(3), leaving).reason, "pressure");
});
