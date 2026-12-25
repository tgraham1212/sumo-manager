import assert from "node:assert/strict";
import { test } from "node:test";
import { ABROAD } from "../src/careers/recruits.ts";
import { IMPOSSIBLE } from "../src/realism/broken.ts";
import { guard } from "../src/realism/guard.ts";
import { newWorld } from "../src/world/start.ts";
import type { World } from "../src/world/state.ts";
import { TITLE } from "../src/world/types.ts";
import { type Played, playTournament } from "../src/world/world.ts";
import { runWorlds } from "../tools/worker.ts";
import { settings } from "./help.ts";

/** One tournament with a fault put into it afterwards. */
function withFault(fault: (world: World, played: Played) => void): () => void {
  const world = newWorld(7, settings());
  const played = playTournament(world);
  guard(world, played);
  fault(world, played);
  return () => guard(world, played);
}

test("an impossible world stops with its seed and date", () => {
  const where = /\[seed 7, 1987-01-11\]$/;
  // A broken rule of sumo: two stablemates are paired. Both are named.
  const paired = withFault((world, { entrants, outcome }) => {
    const bout = outcome.bouts[0]!;
    const east = entrants.find(({ id }) => id === bout.east)!;
    const west = entrants.find(({ id }) => id === bout.west)!;
    west.stable = east.stable;
    world.wrestlers[bout.east]!.name = "Oneyama";
    world.wrestlers[bout.west]!.name = "Twoyama";
  });
  assert.throws(paired, /stablemates are paired: Oneyama \(\d+\) and Twoyama \(\d+\) \[seed 7/);
  assert.throws(paired, where);

  // An impossible number, and a turn without a cause.
  assert.throws(withFault((world) => (world.wrestlers[3]!.level = NaN)), /a level of NaN.*seed 7/);
  const uncaused = withFault((world) => {
    const who = world.wrestlers.find(({ diary, left }) => diary.length > 0 && !left)!;
    who.diary.at(-1)!.causes = [];
  });
  assert.throws(uncaused, /no cause for ".+".*seed 7, 1987-01-11/);
});

test("each kind of fault is noticed", () => {
  const faults: [RegExp, (world: World, played: Played) => void][] = [
    [/meets twice/, (_, { outcome }) => outcome.bouts.push({ ...outcome.bouts[0]!, day: 15 })],
    [/two bouts on day/, (_, { outcome }) => {
      const one = outcome.bouts[0]!;
      const met = outcome.bouts.filter(({ east, west }) => east === one.east || west === one.east);
      const other = outcome.bouts.find(
        ({ day, west }) => day === one.day && !met.some((bout) => bout.east === west || bout.west === west),
      )!;
      outcome.bouts.push({ ...one, west: other.west, winner: one.east });
    }],
    [/no winner/, (_, { outcome }) => (outcome.bouts[0]!.winner = -5)],
    [/did not enter/, (_, { outcome }) => (outcome.bouts[0]!.east = 99_999)],
    [/do not add up/, (_, { outcome }) => outcome.bouts.pop()],
    [/champions in the divisions/, (_, { outcome }) => {
      for (const tally of outcome.tallies.values()) tally.champion = false;
    }],
    [/on the list twice/, (world) => (world.list[5]!.id = world.list[6]!.id)],
    [/out of order/, (world) => (world.list[5]!.rank = world.list[90]!.rank)],
    [/in division 1, not 42/, (world) => {
      world.list.filter(({ rank }) => rank.title === TITLE.maegashira).at(-1)!.rank = {
        title: TITLE.juryo,
        number: 0,
        side: 0,
      };
    }],
    [/champion did not have the most wins/, (_, { entrants, outcome }) => {
      const top = entrants.filter(({ rank }) => rank.title === TITLE.maegashira).map(({ id }) => outcome.tallies.get(id)!);
      for (const { rank, id } of entrants) if (rank.title <= TITLE.maegashira) outcome.tallies.get(id)!.champion = false;
      top.find(({ wins }) => wins < 8)!.champion = true;
    }],
    [/a tie was not settled/, (_, { outcome }) => outcome.playoffs.pop()],
    [/a playoff went wrong/, (_, { outcome }) => outcome.playoffs[0]!.tied.pop()],
    [/a pressure of NaN/, (world) => (world.wrestlers[0]!.pressure = NaN)],
    [/a will of Infinity/, (world) => (world.wrestlers[0]!.will = Infinity)],
    [/a fame of NaN/, (world) => (world.stables[3]!.fame = NaN)],
    [/more than one wrestler from abroad/, (world) => {
      const [one, other] = world.list.map(({ id }) => world.wrestlers[id]!);
      Object.assign(one!, { stable: 3, route: ABROAD });
      Object.assign(other!, { stable: 3, route: ABROAD });
    }],
    [/a form of 9/, (world) => (world.wrestlers[0]!.form = 9)],
    [/has no stable/, (world) => (world.wrestlers[0]!.stable = 45)],
    [/an age of/, (world) => (world.wrestlers[0]!.birth.year = 1900)],
  ];
  for (const [message, fault] of faults) assert.throws(withFault(fault), message);
});

test("a run stops at an impossible world, and says where", async () => {
  const [stopped, fine] = await runWorlds([{ seed: 3, years: 1, broken: IMPOSSIBLE.name }, { seed: 3, years: 1 }]);
  assert.ok(stopped instanceof Error);
  assert.match(stopped.message, /an age of 87.*\(0\) \[seed 3, 1987-03-08\]$/);
  assert.ok(fine && !(fine instanceof Error), "the other worlds go on");
});
