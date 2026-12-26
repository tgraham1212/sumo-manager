import assert from "node:assert/strict";
import { test } from "node:test";
import { chanceToLeave, decideToLeave, nextPressure, pressureChance } from "../src/careers/leaving.ts";
import { luck } from "../src/world/luck.ts";
import type { Settings } from "../src/world/settings.ts";
import { newWorld } from "../src/world/start.ts";
import type { Wrestler } from "../src/world/state.ts";
import { TITLE } from "../src/world/types.ts";
import { playTournament } from "../src/world/world.ts";
import { settings } from "./help.ts";

const leaving = settings().leaving;
const bad = { wins: 6, champion: false, excused: false };
const yokozuna = (pressure: number, will = 0) => ({
  will,
  pressure,
  lostSalary: 0,
  best: 180,
  level: 150,
  route: 0,
  age: 33,
  yearsIn: 15,
  rank: { title: TITLE.yokozuna, number: 1, side: 0 },
  hurt: false,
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
  assert.equal(nextPressure(5, { wins: 10, champion: false, excused: false }, leaving), 2);
  assert.equal(nextPressure(2, { wins: 12, champion: false, excused: false }, leaving), 0);
  assert.equal(nextPressure(9, { wins: 13, champion: true, excused: false }, leaving), 0);
  assert.equal(pressureChance(0, leaving), 0);
});

test("a tournament missed through injury counts half", () => {
  const missed = { wins: 0, champion: false, excused: true };
  for (const before of [0, 1, 2.5, 7]) {
    const [half, whole] = [missed, bad].map((result) => nextPressure(before, result, leaving) - before);
    assert.ok(half! > 0 && whole === 2 * half!, `from ${before}: ${half} and ${whole}`);
    assert.ok(pressureChance(before + half!, leaving) > pressureChance(before, leaving), `from ${before}`);
  }
  // Sitting out by choice is no excuse, and no injury is one for a tournament that was fought.
  assert.equal(nextPressure(1, { ...missed, excused: false }, leaving), nextPressure(1, bad, leaving));
});

test("only an injury that lasted all 15 days is an excuse", () => {
  // The pressure that one tournament adds to the yokozuna of the invented start.
  const added = (change: (rules: Settings, who: Wrestler) => void): number => {
    const rules = settings();
    const world = newWorld(1, rules);
    const who = world.wrestlers[world.list[0]!.id]!;
    change(world.settings, who);
    playTournament(world);
    assert.ok(who.results[0]!.rank.title === TITLE.yokozuna && who.results[0]!.absences > 0);
    return who.pressure;
  };
  const injury = { date: { year: 1986, month: 11, day: 20 }, day: 12, opponent: 1, misses: 1 };
  assert.equal(added((_, who) => (who.injury = injury)), 0.5, "still recovering");
  assert.equal(added(({ withdrawing }) => (withdrawing.yokozunaStart = 1)), 1, "sat out by choice");
  assert.equal(added(({ injuries }, who) => {
    injuries.before = [0, 0];
    who.proneness = 1e6; // hurt in the first bout
  }), 1, "hurt on the way");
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
