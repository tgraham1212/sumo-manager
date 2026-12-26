import assert from "node:assert/strict";
import { test } from "node:test";
import { chanceToLeave } from "../src/careers/leaving.ts";
import { isSalaried } from "../src/world/types.ts";
import { mean, runYears, settings } from "./help.ts";

const worlds = [1, 2, 3].map((seed) => runYears(seed, 60));

test("about one in nine leaves each year", () => {
  // The first 40 years are start-up years.
  const shares = worlds.map(({ played }) => {
    const settled = played.slice(6 * 40);
    const left = settled.reduce((sum, { left }) => sum + left.length, 0) / (settled.length / 6);
    return left / mean(settled.map(({ list }) => list.length));
  });
  assert.ok(mean(shares) >= 0.1 && mean(shares) <= 0.13, shares.join());
});

test("older wrestlers rarely stay after losing a salary", () => {
  const share = (from: number, to: number) => {
    let lost = 0;
    let gone = 0;
    for (const { world } of worlds) {
      for (const who of world.wrestlers) {
        for (const { date, age, turn } of who.diary) {
          if (turn !== "salary lost" || age < from || age >= to || date.year >= 2046) continue;
          lost++;
          const left = who.left?.date;
          if (left && 12 * (left.year - date.year) + left.month - date.month <= 12) gone++;
        }
      }
    }
    return { share: gone / lost, lost };
  };
  const old = share(33, 99);
  const young = share(0, 25);
  assert.ok(old.lost > 60 && young.lost > 60, `${old.lost} old, ${young.lost} young`);
  assert.ok(old.share >= 0.65 && old.share <= 0.85, `33 or older: ${old.share} of ${old.lost}`);
  assert.ok(young.share < 0.2, `under 25: ${young.share} of ${young.lost}`);
});

test("everyone who left has a reason in the diary", () => {
  const reasons = new Set<string>();
  for (const { world } of worlds) {
    for (const { left, diary } of world.wrestlers) {
      if (!left) continue;
      const last = diary.at(-1);
      assert.equal(last?.turn, "retired");
      const cause = last?.causes[0];
      assert.ok(cause?.why === "leaving" && cause.reason === left.reason);
      reasons.add(left.reason);
    }
  }
  assert.equal(reasons.size, 7, [...reasons].join());
});

/** Someone settled in makushita, near their best. */
const someone = { will: 0, pressure: 0, lostSalary: 0, best: 120, level: 118, route: 0, age: 30, yearsIn: 14, hurt: false };

test("a stronger will stays longer, and a salary keeps people in", () => {
  const chance = (will: number, title: number) =>
    chanceToLeave({ ...someone, will, rank: { title, number: 5, side: 0 } }, settings().leaving).chance;
  assert.ok(chance(1, 6) < chance(0, 6) && chance(0, 6) < chance(-1, 6));
  assert.ok(isSalaried({ title: 4, number: 5, side: 0 }) && chance(0, 4) < chance(0, 6));
});

test("even the strongest will gives in around fifty", () => {
  for (const title of [0, 1, 4, 5, 6, 7, 8]) {
    const who = { ...someone, will: 2, age: 50, rank: { title, number: 5, side: 0 } };
    const { chance } = chanceToLeave(who, settings().leaving);
    assert.ok(1 - Math.pow(1 - chance, 6) >= 0.4, `title ${title}: ${chance}`);
  }
});

test("a first year has its own chance, whatever the age and division", () => {
  const { leaving } = settings();
  const inAYear = (route: number, age: number, title: number) => {
    const rank = { title, number: 50, side: 0 };
    const { chance, reason } = chanceToLeave({ ...someone, best: 90, level: 90, route, age, rank, yearsIn: 0.5 }, leaving);
    assert.equal(reason, "never settled in");
    return 1 - Math.pow(1 - chance, 6);
  };
  for (const title of [6, 7, 8]) {
    assert.ok(Math.abs(inAYear(3, 23, title) - 0.025) < 0.001, `university, title ${title}: ${inAYear(3, 23, title)}`);
    assert.ok(Math.abs(inAYear(1, 18, title) - 0.13) < 0.001, `high school, title ${title}: ${inAYear(1, 18, title)}`);
  }
});

test("only people in their first year never settle in", () => {
  for (const { world } of worlds) {
    for (const { name, joined, left } of world.wrestlers) {
      if (left?.reason !== "never settled in") continue;
      const months = 12 * (left.date.year - joined.year) + left.date.month - joined.month;
      assert.ok(months < 12, `${name} left after ${months} months`);
    }
  }
});
