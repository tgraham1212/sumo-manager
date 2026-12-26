import assert from "node:assert/strict";
import { test } from "node:test";
import { bornGrowth, growthRate, nextLevel, nextTraining } from "../src/careers/growth.ts";
import { luck } from "../src/world/luck.ts";
import { mean, settings } from "./help.ts";

const growth = settings().growth;

/** Follows many wrestlers of one age for a year, and returns their average change. */
function yearFrom(age: number, people = 3000): number {
  const source = luck(1, `test ${age}`, 0);
  const changes = Array.from({ length: people }, () => {
    const born = { ...bornGrowth(source, growth), route: 0 };
    let level = 120;
    for (let i = 0; i < 6; i++) {
      level = nextLevel({ ...born, level }, age + i / 6, 5, 0, source, growth);
    }
    return level - 120;
  });
  return mean(changes);
}

test("average growth follows age", () => {
  for (const age of [16, 16.5, 17]) {
    const rise = yearFrom(age);
    assert.ok(rise >= 7 && rise <= 10, `${age}: ${rise}`);
  }
  for (const age of [22, 23, 24]) {
    const rise = yearFrom(age);
    assert.ok(rise >= 2 && rise <= 4, `${age}: ${rise}`);
  }
  for (const age of [25, 26, 27]) assert.ok(Math.abs(yearFrom(age)) < 2.2, `${age}: ${yearFrom(age)}`);
  assert.ok(mean([30, 31, 32, 33, 34, 35].map((age) => yearFrom(age))) < -1.5);
});

test("timing differs between wrestlers", () => {
  /** The age at which someone stops growing, with luck left out. */
  const peak = (timing: number) => {
    let age = 15;
    while (growthRate({ timing, speed: 1, route: 0 }, age, 9, growth) > 0) age += 0.05;
    return age;
  };
  assert.ok(Math.abs(peak(3) - peak(0) - 3) < 0.11, `${peak(3)} and ${peak(0)}`);
  assert.ok(peak(0) > 27 && peak(0) < 29);

  const source = luck(2, "test", 0);
  const people = Array.from({ length: 20_000 }, () => bornGrowth(source, growth));
  const far = people.filter(({ timing }) => Math.abs(timing) >= 3).length / people.length;
  assert.ok(far > 0.005 && far < 0.04, `three years off: ${far}`);
  assert.ok(people.some(({ speed }) => speed > 1.2) && people.some(({ speed }) => speed < 0.8));
});

test("a stable's training drifts and evens out", () => {
  const source = luck(3, "test", 0);
  const seen: number[] = [];
  for (let training = 0, i = 0; i < 50_000; i++) {
    seen.push((training = nextTraining(training, source, growth)));
  }
  assert.ok(Math.abs(mean(seen)) < 0.1);
  assert.ok(Math.max(...seen) < 6 * growth.trainingSpread);
});

test("a level stays on the scale from 1 to 250", () => {
  const source = luck(4, "test", 0);
  const who = { timing: 0, speed: 1, route: 0 };
  for (let i = 0; i < 2000; i++) {
    assert.ok(nextLevel({ ...who, level: 250 }, 17, 1, 5, source, growth) <= 250);
    assert.ok(nextLevel({ ...who, level: 1 }, 40, 9, -5, source, growth) >= 1);
  }
});

test("training, catching up and luck add to growth", () => {
  const who = { timing: 0, speed: 1, route: 0, level: 120 };
  /** The average change and its spread in one tournament, with the same luck each time. */
  const step = (training: number) => {
    const source = luck(5, "test", 0);
    const changes = Array.from({ length: 20_000 }, () => nextLevel(who, 28, 9, training, source, growth) - 120);
    const middle = mean(changes);
    return { middle, spread: Math.sqrt(mean(changes.map((change) => (change - middle) ** 2))) };
  };
  assert.ok(Math.abs(step(1.2).middle - step(0).middle - 1.2 / 6) < 1e-9);
  // Six tournaments of luck make a year's: at 28 the settings give about 4 points.
  assert.ok(Math.abs(step(0).spread * Math.sqrt(6) - 4) < 0.15, `${step(0).spread}`);

  const rate = (route: number, years: number) => growthRate({ timing: 0, speed: 1, route }, 24, years, growth);
  assert.equal(rate(4, 0.5) - rate(0, 0.5), growth.catchUp[4]);
  assert.ok(rate(4, 2.5) - rate(0, 2.5) > 0 && rate(4, 2.5) < rate(4, 0.5));
  assert.equal(rate(4, 5), rate(0, 5));
});
