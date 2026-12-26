import assert from "node:assert/strict";
import { test } from "node:test";
import { ABROAD } from "../src/careers/recruits.ts";
import { IMPOSSIBLE } from "../src/realism/broken.ts";
import { guard } from "../src/realism/guard.ts";
import { newWorld } from "../src/world/start.ts";
import type { World } from "../src/world/state.ts";
import { type Bout, isSalaried, NOBODY_WON, type Rank, TITLE } from "../src/world/types.ts";
import { type Played, playTournament } from "../src/world/world.ts";
import { runWorlds } from "../tools/worker.ts";
import { settings } from "./help.ts";

/** The rank someone had in the last tournament. */
const rankOf = (world: World, id: number): Rank => world.wrestlers[id]!.results.at(-1)!.rank;

/** The first tournament, or the first with a playoff, with a fault put into it afterwards. */
function withFault(fault: (world: World, played: Played) => void, playoff = false): () => void {
  const world = newWorld(7, settings());
  let played = playTournament(world);
  guard(world, played);
  while (playoff && played.outcome.playoffs.length === 0) {
    played = playTournament(world);
    guard(world, played);
  }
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

test("real wrestlers from abroad may share a stable, and nobody joins them", () => {
  const [one, other, recruit] = [0, 1, 2];
  const share = (...real: boolean[]) => (world: World) =>
    [one, other, recruit].slice(0, real.length).forEach((place) => {
      Object.assign(world.wrestlers[world.list[place]!.id]!, { stable: 3, route: ABROAD, real: real[place] });
    });
  const alone = (change: (world: World) => unknown) => (world: World) => {
    for (const who of world.wrestlers) if (who.route === ABROAD && who.stable === 3) who.route = 0;
    change(world);
  };
  assert.doesNotThrow(withFault(alone(share(true, true))));
  assert.throws(withFault(alone(share(true, false))), /more than one wrestler from abroad/);
  assert.throws(withFault(alone(share(true, true, false))), /more than one wrestler from abroad/);
});

test("a run stops at an impossible world, and says where", async () => {
  const [stopped, fine] = await runWorlds([{ seed: 3, years: 1, broken: IMPOSSIBLE.name }, { seed: 3, years: 1 }]);
  assert.ok(stopped instanceof Error);
  assert.match(stopped.message, /an age of 87.*\(0\) \[seed 3, 1987-03-08\]$/);
  assert.ok(fine && !(fine instanceof Error), "the other worlds go on");
});

test("a win by default needs an opponent who dropped out", () => {
  // A loser of the last day is made to have dropped out the day before, or not to have. It is one
  // who was in every bout and in no playoff, since those have checks of their own.
  const last = (world: World, { outcome }: Played) => {
    const isPlain = (id: number) =>
      !outcome.playoffs.some(({ tied }) => tied.includes(id)) && !outcome.spells.some((spell) => spell.id === id);
    const bout = outcome.bouts.findLast(({ east, west }) =>
      isSalaried(rankOf(world, east)) && isPlain(east) && isPlain(west))!;
    const loser = bout.winner === bout.east ? bout.west : bout.east;
    return { bout, loser, spells: outcome.spells };
  };
  const right = withFault((world, played) => {
    const { bout, loser, spells } = last(world, played);
    bout.byDefault = true;
    spells.push({ id: loser, from: 14, back: 16 });
  });
  assert.doesNotThrow(right);
  const faults: [RegExp, (world: World, played: Played) => void][] = [
    [/by default against someone who did not drop out/, (world, played) => (last(world, played).bout.byDefault = true)],
    [/by default against someone who did not drop out/, (_, { outcome }) => {
      const first = outcome.bouts[0]!; // out before the first cards, so there is nothing to lose
      first.byDefault = true;
      outcome.spells.push({ id: first.winner === first.east ? first.west : first.east, from: 0, back: 2 });
    }],
    [/someone absent fights/, (world, played) => {
      const { loser, spells } = last(world, played);
      spells.push({ id: loser, from: 14, back: 16 });
    }],
    [/dropped out and lost nothing by default/, (world, played) => {
      const { bout, loser, spells } = last(world, played);
      const { outcome } = played;
      outcome.bouts.splice(outcome.bouts.indexOf(bout), 1);
      for (const id of [bout.east, bout.west]) {
        const tally = outcome.tallies.get(id)!;
        if (id === bout.winner) tally.wins--;
        else tally.losses--;
        tally.absences++;
      }
      spells.push({ id: loser, from: 14, back: 16 }, { id: bout.winner, from: 14, back: 16 });
    }],
    [/a bout has no winner/, (world, played) => (last(world, played).bout.winner = NOBODY_WON)],
  ];
  for (const [message, fault] of faults) assert.throws(withFault(fault), message);
});

test("each fault in a playoff is noticed", () => {
  const faults: [RegExp, (world: World, played: Played) => void][] = [
    [/a tie was not settled/, (_, { outcome }) => outcome.playoffs.pop()],
    [/a playoff went wrong/, (_, { outcome }) => outcome.playoffs[0]!.tied.pop()],
    [/a playoff bout went wrong/, (_, { outcome }) => (outcome.playoffs[0]!.bouts[0]!.byDefault = true)],
  ];
  for (const [message, fault] of faults) assert.throws(withFault(fault, true), message);
});

test("someone fit who has no bout is noticed", () => {
  // A bout vanishes, and both records call it an absence.
  const without = (isRight: (rank: Rank) => boolean) =>
    withFault((world, { outcome }) => {
      const index = outcome.bouts.findIndex(({ east, west, extraFor }) =>
        extraFor < 0 && isRight(rankOf(world, east)) && isRight(rankOf(world, west)));
      const [{ east, west, winner }] = outcome.bouts.splice(index, 1) as [Bout];
      for (const id of [east, west]) {
        const tally = outcome.tallies.get(id)!;
        if (id === winner) tally.wins--;
        else tally.losses--;
        tally.absences++;
      }
    });
  assert.throws(without(isSalaried), /has no bout on day \d+/);
  assert.throws(without((rank) => rank.title === TITLE.sandanme), /1 absences and only 0 with a reason/);
});

test("an absence that the diary leaves out is noticed", () => {
  const world = newWorld(7, settings());
  const played = playTournament(world);
  guard(world, played);
  const absent = played.entrants.find(({ id }) => played.outcome.tallies.get(id)!.absences > 0);
  assert.ok(absent, "somebody is absent");
  const { diary } = world.wrestlers[absent.id]!;
  diary.splice(diary.findIndex(({ turn }) => turn === "absent"), 1);
  assert.throws(() => guard(world, played), /an absence is not in the diary/);
});
