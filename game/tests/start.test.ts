import assert from "node:assert/strict";
import { test } from "node:test";
import { ABROAD } from "../src/careers/recruits.ts";
import { luck } from "../src/world/luck.ts";
import { ringName } from "../src/world/names.ts";
import { newWorld } from "../src/world/start.ts";
import { compareRanks, division } from "../src/world/types.ts";
import { settings } from "./help.ts";

test("a new world has its stables and wrestlers", () => {
  for (const seed of [1, 2, 3]) {
    const world = newWorld(seed, settings());
    assert.equal(world.stables.length, 45);
    assert.ok(world.wrestlers.length >= 560 && world.wrestlers.length <= 640);
    for (const stable of world.stables) {
      assert.ok(stable.master !== "");
      assert.ok(world.wrestlers.some((wrestler) => wrestler.stable === stable.id), stable.name);
    }
    assert.deepEqual(world.wrestlers.map(({ id }) => id), world.wrestlers.map((_, index) => index));
    assert.ok([...world.wrestlers, ...world.stables].every(({ real }) => !real));
  }
});

test("a stable starts with one wrestler from abroad at most", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const world = newWorld(seed, settings());
    const homes = world.wrestlers.filter(({ route }) => route === ABROAD).map(({ stable }) => stable);
    assert.equal(new Set(homes).size, homes.length, `seed ${seed}`);
    assert.ok(homes.length > 20, `seed ${seed}: ${homes.length}`);
  }
});

test("nobody joined before the age of 15", () => {
  for (let seed = 1; seed <= 20; seed++) {
    for (const { name, birth, joined } of newWorld(seed, settings()).wrestlers) {
      const months = 12 * (joined.year - birth.year) + joined.month - birth.month;
      assert.ok(months >= 180, `seed ${seed}: ${name} joined after ${months} months`);
    }
  }
});

test("a world that needs too many names stops with a reason", () => {
  const few = settings();
  few.start.stables = 60;
  assert.throws(() => newWorld(1, few), /names/);
  const used = new Set<string>();
  assert.throws(() => {
    for (let i = 0; i < 10_000; i++) used.add(ringName(used, luck(1, "names", i)));
  }, /names/);
  assert.ok(used.size > 2000, `${used.size}`);
});

test("a world too small for its divisions is refused", () => {
  const small = settings();
  small.start.wrestlers = 400;
  assert.throws(() => newWorld(1, small), /at least 402 wrestlers/);
});

test("names are all different", () => {
  const { wrestlers, stables } = newWorld(4, settings());
  assert.equal(new Set(wrestlers.map(({ name }) => name)).size, wrestlers.length);
  assert.equal(new Set(stables.map(({ name }) => name)).size, stables.length);
  assert.equal(new Set(stables.map(({ master }) => master)).size, stables.length);
});

test("the first ranking list has everyone once, the strong ones mostly on top", () => {
  const { list, wrestlers } = newWorld(5, settings());
  assert.deepEqual(list.map(({ id }) => id).sort((a, b) => a - b), wrestlers.map(({ id }) => id));
  for (let i = 1; i < list.length; i++) {
    assert.ok(compareRanks(list[i - 1]!.rank, list[i]!.rank) < 0);
  }
  const sizes = [0, 0, 0, 0, 0, 0];
  for (const { rank } of list) sizes[division(rank)]! += 1;
  assert.deepEqual(sizes.slice(0, 4), [42, 28, 120, 160]);
  const mean = (from: number, to: number) =>
    list.slice(from, to).reduce((sum, { id }) => sum + wrestlers[id]!.level, 0) / (to - from);
  assert.ok(mean(0, 42) > mean(42, 70) && mean(42, 70) > mean(70, 190));
  assert.ok(mean(70, 190) > mean(190, 350) && mean(190, 350) > mean(350, list.length));
});

test("everyone is of an age to fight", () => {
  const world = newWorld(6, settings());
  for (const { birth } of world.wrestlers) {
    const age = world.settings.start.year - birth.year + (1 - birth.month) / 12;
    assert.ok(age >= 15 && age < 42, `${age}`);
  }
});
