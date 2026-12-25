import assert from "node:assert/strict";
import { test } from "node:test";
import { findStables, NOBODY } from "../src/careers/offers.ts";
import { ABROAD, arrivals } from "../src/careers/recruits.ts";
import { luck } from "../src/world/luck.ts";
import { newWorld } from "../src/world/start.ts";
import { playTournament } from "../src/world/world.ts";
import { settings } from "./help.ts";

/** A new world with this many recruits at the door. */
function recruiting(count: number) {
  const world = newWorld(1, settings());
  const date = { year: 1987, month: 3, day: 8 };
  const people = arrivals(world, date, luck(1, "recruits", 1)).slice(0, count);
  assert.equal(people.length, count);
  return { world, people, ...findStables(world, people, date, luck(1, "offers", 1)) };
}

test("a choice is recorded with its options", () => {
  const { world, people, choices, signings } = recruiting(2);
  const ids = people.map(({ id }) => id);
  const first = choices.slice(0, world.stables.length);
  assert.deepEqual(first.map(({ stable }) => stable), world.stables.map(({ id }) => id));
  assert.ok(first.some(({ options }) => ids.every((id) => options.includes(id))));
  for (const { options, chosen } of choices) {
    assert.ok(options.includes(chosen));
    assert.ok(options.includes(NOBODY));
  }
  // Every offer that a recruit received is there, and no other.
  for (const { recruit, offers } of signings) {
    assert.deepEqual(choices.filter(({ chosen }) => chosen === recruit).map(({ stable }) => stable), offers);
  }

  // The world keeps them.
  const before = world.choices.length;
  const { joined, date } = playTournament(world);
  const kept = world.choices.slice(before);
  assert.ok(joined.length > 0 && joined.every((id) => kept.some(({ chosen }) => chosen === id)));
  assert.ok(kept.every((choice) => choice.date === date));
});

test("each recruit signs once, with someone who asked", () => {
  const { people, choices, signings } = recruiting(20);
  assert.deepEqual(signings.map(({ recruit }) => recruit).sort((a, b) => a - b), people.map(({ id }) => id));
  for (const { recruit, stable, offers } of signings) {
    assert.ok(offers.includes(stable));
    for (const asked of offers) {
      assert.ok(choices.some((choice) => choice.stable === asked && choice.chosen === recruit));
    }
  }
});

test("a fuller house asks for more", () => {
  const { world, people } = recruiting(20);
  // One stable takes in fifty of the others' wrestlers.
  world.wrestlers.filter(({ stable }) => stable !== 7).slice(0, 50).forEach((who) => (who.stable = 7));
  let full = 0;
  let others = 0;
  for (let i = 0; i < 40; i++) {
    const { signings } = findStables(world, people, { year: 1987, month: 3, day: 8 }, luck(i, "offers", 1));
    full += signings.filter(({ offers }) => offers.includes(7)).length;
    others += signings.filter(({ offers }) => offers.includes(8)).length;
  }
  assert.ok(full < others / 3, `${full} offers from the full stable, ${others} from another`);
});

test("only a stable with a free place asks someone from abroad", () => {
  const { world, people } = recruiting(6);
  for (const who of world.wrestlers) who.route = 0;
  world.wrestlers.find(({ stable }) => stable === 3)!.route = ABROAD;
  for (const person of people) person.route = ABROAD;
  for (let i = 0; i < 20; i++) {
    const { signings, choices } = findStables(world, people, { year: 1987, month: 3, day: 8 }, luck(i, "offers", 1));
    assert.ok(!choices.some(({ stable, chosen }) => stable === 3 && chosen !== NOBODY));
    assert.equal(new Set(signings.map(({ stable }) => stable)).size, people.length);
  }
});
