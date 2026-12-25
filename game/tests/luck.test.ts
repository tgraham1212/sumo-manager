import assert from "node:assert/strict";
import { test } from "node:test";
import { luck } from "../src/world/luck.ts";
import { newWorld } from "../src/world/start.ts";
import type { World } from "../src/world/state.ts";
import { TITLE } from "../src/world/types.ts";
import { playTournament } from "../src/world/world.ts";
import { settings } from "./help.ts";

const draws = (source: { next(): number }, count = 1000) =>
  Array.from({ length: count }, () => source.next());

test("an extra draw in one system leaves the others alone", () => {
  const plain = draws(luck(7, "bouts", 1));
  const diary = luck(7, "diary", 1);
  diary.next();
  assert.deepEqual(draws(luck(7, "bouts", 1)), plain);

  // The same in a whole world: one public comment less, and nothing else is different.
  const world = newWorld(7, settings());
  let quiet = structuredClone(world);
  let isWeak = false;
  while (!isWeak) {
    quiet = structuredClone(world);
    const { entrants, outcome } = playTournament(world);
    isWeak = entrants.some(({ id, rank }) => rank.title === TITLE.yokozuna && outcome.tallies.get(id)!.wins < 10);
  }
  for (const who of quiet.wrestlers) who.pressure = -5; // so nobody comments, and nobody retires over it
  playTournament(quiet);
  const comments = ({ wrestlers }: World) =>
    wrestlers.flatMap(({ diary }) => diary.filter(({ turn }) => turn === "comment")).length;
  assert.ok(comments(quiet) < comments(world));
  const without = ({ wrestlers }: World) =>
    wrestlers.map(({ pressure: _, diary: __, ...who }) => (who.left?.reason === "pressure" ? { ...who, left: null } : who));
  assert.deepEqual(quiet.list, world.list);
  assert.deepEqual(without(quiet), without(world));
});

test("another seed, system or tournament gives other luck", () => {
  const plain = draws(luck(7, "bouts", 1), 20);
  for (const other of [luck(8, "bouts", 1), luck(7, "growth", 1), luck(7, "bouts", 2)]) {
    const found = draws(other, 20);
    assert.ok(found.every((value, index) => value !== plain[index]));
  }
});

test("neighboring seeds and tournaments are unrelated", () => {
  // The first draws of 4000 neighboring streams should look like one good stream.
  for (const first of [
    Array.from({ length: 4000 }, (_, seed) => luck(seed, "bouts", 1).next()),
    Array.from({ length: 4000 }, (_, when) => luck(1, "bouts", when).next()),
  ]) {
    const mean = first.reduce((sum, value) => sum + value, 0) / first.length;
    assert.ok(Math.abs(mean - 0.5) < 0.02, `mean ${mean}`);
    let together = 0;
    for (let i = 1; i < first.length; i++) together += (first[i - 1]! - mean) * (first[i]! - mean);
    assert.ok(Math.abs(together / first.length / (1 / 12)) < 0.05, `neighbors ${together}`);
  }
});

test("draws spread as they should", () => {
  const source = luck(3, "spread", 0);
  const normal = Array.from({ length: 100_000 }, () => source.normal());
  const mean = normal.reduce((sum, value) => sum + value, 0) / normal.length;
  const spread = normal.reduce((sum, value) => sum + (value - mean) ** 2, 0) / normal.length;
  assert.ok(Math.abs(mean) < 0.015, `mean ${mean}`);
  assert.ok(Math.abs(spread - 1) < 0.02, `spread ${spread}`);
  const share = (limit: number) => normal.filter((value) => value < limit).length / normal.length;
  assert.ok(Math.abs(share(-2) - 0.02275) < 0.002, `below -2: ${share(-2)}`);
  assert.ok(Math.abs(share(1) - 0.84134) < 0.005, `below 1: ${share(1)}`);

  const counts = [0, 0, 0, 0, 0];
  for (let i = 0; i < 50_000; i++) counts[source.below(5)]! += 1;
  assert.ok(counts.every((count) => Math.abs(count - 10_000) < 500), counts.join());
  const yes = Array.from({ length: 50_000 }, () => source.chance(0.3)).filter(Boolean).length;
  assert.ok(Math.abs(yes / 50_000 - 0.3) < 0.01);
  assert.equal(source.chance(0), false);
  assert.equal(source.chance(1), true);
});

test("a pick follows the weights, and a shuffle keeps everyone", () => {
  const source = luck(4, "pick", 0);
  const counts = [0, 0, 0];
  for (let i = 0; i < 40_000; i++) counts[source.weighted([1, 0, 3])]! += 1;
  assert.equal(counts[1], 0);
  assert.ok(Math.abs(counts[0]! / 40_000 - 0.25) < 0.01);
  assert.deepEqual(source.shuffled([1, 2, 3, 4, 5]).sort(), [1, 2, 3, 4, 5]);
  assert.throws(() => source.weighted([0, 0]), /nothing to pick/);
});
