import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { Fighter } from "../src/opponents/fighter.ts";
import { lowerCard } from "../src/opponents/lower.ts";
import { pairUp } from "../src/opponents/matching.ts";
import { knownDay, topCard } from "../src/opponents/top.ts";
import { holdTournament, type Entrant, type Outcome } from "../src/opponents/tournament.ts";
import { luck } from "../src/world/luck.ts";
import { readSettings } from "../src/world/settings.ts";
import { division, isSalaried, TITLE, type Bout, type Rank } from "../src/world/types.ts";

const settings = readSettings(readFileSync("game/settings.json", "utf8")).opponents;

/** A ranking list with this many wrestlers in each division, in stables of uneven size. */
function entrants(sizes: readonly number[], seed: number): Entrant[] {
  const random = luck(seed, "test list", 0);
  const above = [1, 2, 2, 2]; // the yokozuna to the komusubi
  const list: Entrant[] = [];
  const add = (rank: Rank) => {
    const stable = Math.min(random.below(45), random.below(45));
    list.push({ id: 5000 - 7 * list.length, stable, rank, special: false });
  };
  sizes.forEach((size, level) => {
    let left = size;
    if (level === 0) {
      above.forEach((count, title) => {
        for (let i = 0; i < count; i++, left--) add({ title, number: 1, side: i });
      });
    }
    for (let i = 0; i < left; i++) {
      add({ title: TITLE.maegashira + level, number: 1 + Math.floor(i / 2), side: i % 2 });
    }
  });
  return list;
}

const SIZES = [
  [42, 28, 120, 178, 204, 50],
  [42, 28, 121, 178, 204, 50],
  [41, 28, 118, 160, 170, 41],
  [42, 27, 117, 150, 171, 39],
  [39, 26, 120, 180, 230, 60],
  [40, 25, 90, 120, 150, 25],
  [42, 28, 120, 260, 330, 70],
  [30, 18, 21, 16, 12, 6],
  [17, 12, 13, 0, 9, 3],
];

/** Plays a tournament in which a wrestler's number and some luck decide who wins. */
function play(sizes: readonly number[], seed: number): { list: Entrant[]; outcome: Outcome } {
  const list = entrants(sizes, seed);
  const place = new Map(list.map(({ id }, index) => [id, index]));
  const random = luck(seed, "test bouts", 0);
  const outcome = holdTournament(
    list,
    (east, west) => {
      const gap = place.get(west)! - place.get(east)!;
      return random.chance(0.5 + Math.max(-0.3, Math.min(0.3, gap / 100))) ? east : west;
    },
    luck(seed, "opponents", 0),
    settings,
  );
  return { list, outcome };
}

const cases = SIZES.flatMap((sizes) =>
  [1, 2, 3, 4, 5, 6].map((seed) => ({ name: `${sizes}, seed ${seed}`, ...play(sizes, seed) })),
);
const everyCase = (check: (list: Entrant[], outcome: Outcome, name: string) => void) => {
  for (const { list, outcome, name } of cases) check(list, outcome, name);
};

test("stablemates and repeats are never paired", () => {
  everyCase((list, { bouts }, name) => {
    const stable = new Map(list.map((entrant) => [entrant.id, entrant.stable]));
    const seen = new Set<string>();
    for (const { east, west } of bouts) {
      assert.notEqual(stable.get(east), stable.get(west), name);
      const pair = [east, west].sort((a, b) => a - b).join();
      assert.ok(!seen.has(pair), name);
      seen.add(pair);
    }
  });
});

const windowOf = (day: number): number => (day > 12 ? 7 : Math.ceil(day / 2));
const boutsOf = (bouts: readonly Bout[], id: number): Bout[] =>
  bouts.filter(({ east, west }) => east === id || west === id);

test("everyone gets the right number of bouts", () => {
  let extras = 0;
  everyCase((list, { bouts, tallies }, name) => {
    assert.equal(tallies.size, list.length);
    for (const { id, rank } of list) {
      const own = boutsOf(bouts, id);
      const tally = tallies.get(id)!;
      const say = `${name}, wrestler ${id}`;
      assert.equal(new Set(own.map(({ day }) => day)).size, own.length, `${say}, twice a day`);
      assert.equal(tally.absences, 0, say);
      const counted = own.filter(({ extraFor }) => extraFor !== id);
      assert.equal(tally.wins, counted.filter(({ winner }) => winner === id).length, say);
      assert.equal(tally.wins + tally.losses, isSalaried(rank) ? 15 : 7, say);
      if (isSalaried(rank)) {
        assert.equal(own.length, 15, say);
        assert.equal(tally.extra, "", say);
        continue;
      }
      // One bout in each window. Someone who fights twice in one rests in the next.
      const windows = counted.map(({ day }) => windowOf(day));
      windows.forEach((window, index) => assert.ok(window === index + 1 || window === index, say));
      const eighth = own.filter(({ extraFor }) => extraFor === id);
      assert.ok(eighth.length <= 1, say);
      const result = eighth.length === 0 ? "" : eighth[0].winner === id ? "won" : "lost";
      assert.equal(tally.extra, result, say);
      extras += eighth.length;
    }
  });
  assert.ok(extras > 0);
});

test("an eighth bout is rare, and only in the last window", () => {
  everyCase((list, { bouts }, name) => {
    const eighths = bouts.filter(({ extraFor }) => extraFor >= 0);
    for (const { day } of eighths) assert.ok(day >= 13, `${name}, day ${day}`);
    if (list.length >= 400) assert.ok(eighths.length <= 2, `${name}: ${eighths.length}`);
  });
});

test("the judges know the results of real cards", () => {
  // The top division's card is made early on the day before. Juryo waits for that day's results.
  assert.deepEqual([1, 2, 3, 13, 14, 15].map((day) => knownDay(day, 0)), [0, 0, 1, 11, 13, 14]);
  assert.deepEqual([1, 2, 3, 13, 14, 15].map((day) => knownDay(day, 1)), [0, 1, 2, 12, 13, 14]);
});

test("near the end a visitor from makushita meets someone who is losing", () => {
  let [losing, all] = [0, 0];
  everyCase((list, { bouts }) => {
    if (list.length < 400) return;
    const rank = new Map(list.map((entrant) => [entrant.id, entrant.rank]));
    for (const { day, east, west } of bouts) {
      if (day < 13 || division(rank.get(east)!) !== 1 || division(rank.get(west)!) !== 2) continue;
      const before = boutsOf(bouts, east).filter((bout) => bout.day < day);
      const wins = before.filter(({ winner }) => winner === east).length;
      all++;
      if (2 * wins < before.length) losing++;
    }
  });
  assert.ok(all > 50 && losing >= 0.85 * all, `${losing} of ${all}`); // 90% in real tournaments
});

test("a gap in the top division is not filled by the same wrestler every day", () => {
  let odd = 0;
  everyCase((list, { bouts }, name) => {
    const rank = new Map(list.map((entrant) => [entrant.id, entrant.rank]));
    if (list.length < 400 || list.filter((one) => division(one.rank) === 0).length % 2 === 0) return;
    odd++;
    const visits = new Map<number, number>();
    for (const { east, west } of bouts) {
      if (division(rank.get(east)!) !== 0 || division(rank.get(west)!) !== 1) continue;
      visits.set(west, (visits.get(west) ?? 0) + 1);
    }
    assert.ok(Math.max(...visits.values()) <= 3, `${name}: ${[...visits.values()].join()}`);
  });
  assert.ok(odd > 0);
});

test("the highest ranks meet nearly every sekiwake", () => {
  let [met, all] = [0, 0];
  everyCase((list, { bouts }) => {
    const high = list.filter(({ rank }) => rank.title <= TITLE.ozeki);
    for (const one of high) {
      const own = boutsOf(bouts, one.id).flatMap(({ east, west }) => [east, west]);
      for (const other of list.filter(({ rank }) => rank.title === TITLE.sekiwake)) {
        if (other.stable === one.stable) continue;
        all++;
        if (own.includes(other.id)) met++;
      }
    }
  });
  assert.ok(met >= 0.85 * all, `${met} of ${all}`); // 90% in real tournaments
});

test("divisions are crossed only when they should be", () => {
  everyCase((list, { bouts }, name) => {
    if (list.length < 400) return;
    const rank = new Map(list.map((entrant) => [entrant.id, entrant.rank]));
    for (let day = 1; day <= 15; day++) {
      const crossed = [0, 0];
      for (const { east, west } of bouts.filter((bout) => bout.day === day)) {
        const [high, low] = [rank.get(east)!, rank.get(west)!];
        if (division(high) > 1 || division(high) === division(low)) continue;
        assert.equal(division(low), division(high) + 1, name);
        crossed[division(high)]++;
        if (division(low) === 2 && day < 13) assert.ok(low.number <= 5, `${name}, ${low.number}`);
      }
      const fit = [0, 1].map((level) => list.filter((one) => division(one.rank) === level).length);
      assert.equal(crossed[0], fit[0] % 2, `${name}, day ${day}`);
      const short = (fit[0] + fit[1]) % 2;
      if (day < 13) assert.equal(crossed[1], short, `${name}, day ${day}`);
      else assert.ok(crossed[1] === short || crossed[1] === short + 2, `${name}, day ${day}`);
    }
  });
});

test("an eighth bout on day 15 goes to someone near the top who is losing", () => {
  let found = 0;
  everyCase((list, { bouts, tallies }, name) => {
    if (list.length < 400) return;
    const byId = new Map(list.map((entrant) => [entrant.id, entrant]));
    for (const { day, east, west, extraFor } of bouts) {
      if (extraFor < 0 || !isSalaried(byId.get(east)!.rank)) continue;
      assert.equal(day, 15, name);
      assert.equal(extraFor, west, name);
      assert.ok(byId.get(west)!.rank.number <= 8, name);
      assert.ok(tallies.get(west)!.wins <= 3, name);
      found++;
    }
  });
  assert.ok(found > 0);
});

/** The top two divisions with the given wins and losses by place, each in a stable of their own. */
const salaried = (record: (place: number) => [number, number]): Fighter[] =>
  entrants([42, 28], 1).map(({ id, rank }, place) => {
    const [wins, losses] = record(place);
    return { id, stable: place, rank, place, wins, losses, met: new Set<number>() };
  });
const opponentOf = (card: [Fighter, Fighter][], place: number): number =>
  card.flatMap(([a, b]) => (a.place === place ? [b.place] : b.place === place ? [a.place] : []))[0];

test("on day 1 the yokozuna meets the lowest komusubi and most others a neighbour", () => {
  const card = topCard(1, salaried(() => [0, 0]), settings);
  for (let place = 0; place < 6; place++) assert.equal(opponentOf(card, place), place + 6);
  for (let place = 12; place < 70; place += 2) assert.equal(opponentOf(card, place), place + 1);
});

test("someone from lower down who leads near the end meets a yokozuna or ozeki", () => {
  const leader = (wins: number) => salaried((place) => (place === 30 ? [wins, 11 - wins] : [6, 5]));
  assert.ok(opponentOf(topCard(12, leader(11), settings), 30) <= 2);
  assert.ok(opponentOf(topCard(12, leader(4), settings), 30) > 6);
  // Once they have met the yokozuna and both ozeki, a sekiwake or komusubi comes next.
  const list = leader(11).map((one, place) => {
    const met = place === 30 ? [0, 1, 2] : place <= 2 ? [30] : [];
    return { ...one, met: new Set(met.map((other) => 5000 - 7 * other)) };
  });
  const next = opponentOf(topCard(12, list, settings), 30);
  assert.ok(next >= 3 && next <= 6, `place ${next}`);
});

test("on day 15 those with seven wins and seven losses meet each other", () => {
  const sevenAll = [9, 20, 30, 41];
  const list = salaried((place) => (sevenAll.includes(place) ? [7, 7] : [6 + 2 * (place % 2), 7]));
  const card = topCard(15, list, settings);
  for (const place of sevenAll) assert.ok(sevenAll.includes(opponentOf(card, place)));
});

test("the same luck gives the same tournament", () => {
  const text = () => JSON.stringify(play(SIZES[0], 3).outcome.bouts);
  assert.equal(text(), text());
  assert.notEqual(text(), JSON.stringify(play(SIZES[0], 4).outcome.bouts));
});

type Cost = (a: number, b: number) => number;

/** The lowest total cost of all the ways to pair people up. Infinity means there is no way. */
function lowest(people: readonly number[], cost: Cost): number {
  if (people.length === 0) return 0;
  const [first, ...rest] = people;
  return Math.min(
    ...rest.map((other) => {
      const own = cost(first, other);
      return own === Infinity ? own : own + lowest(rest.filter((x) => x !== other), cost);
    }),
  );
}

test("everyone is paired whenever that can be done, at the lowest cost", () => {
  const random = luck(1, "awkward cases", 0);
  let yes = 0;
  let no = 0;
  for (let i = 0; i < 3000; i++) {
    const count = 2 * (1 + random.below(5));
    const share = 0.15 + 0.6 * random.next();
    const costs = Array.from({ length: count }, () =>
      Array.from({ length: count }, () => (random.chance(share) ? random.below(20) - 5 : Infinity)),
    );
    const cost: Cost = (a, b) => costs[Math.min(a, b)][Math.max(a, b)];
    const best = lowest([...Array(count).keys()], cost);
    if (best === Infinity) {
      no++;
      assert.throws(() => pairUp(count, cost), /cannot all be paired/);
      continue;
    }
    yes++;
    const partner = pairUp(count, cost);
    let twice = 0;
    partner.forEach((other, one) => {
      assert.equal(partner[other], one);
      assert.notEqual(other, one);
      twice += cost(one, other);
    });
    assert.equal(twice, 2 * best);
  }
  assert.ok(yes > 500 && no > 500, `${yes} possible, ${no} not`);
});

test("a lower division leaves out nobody it could pair", () => {
  const random = luck(2, "awkward cases", 0);
  let possibleCards = 0;
  for (let i = 0; i < 2000; i++) {
    const count = 2 + random.below(9);
    const stables = 2 + random.below(3);
    const people: Fighter[] = Array.from({ length: count }, (_, place) => ({
      id: 100 + place,
      stable: random.below(stables),
      rank: { title: TITLE.jonokuchi, number: 1 + place, side: 0 },
      place,
      wins: random.below(3),
      losses: 0,
      met: new Set<number>(),
    }));
    const cost: Cost = (a, b) => (people[a].stable === people[b].stable ? Infinity : 0);
    const everyone = [...people.keys()];
    const without = everyone.map((out) => everyone.filter((x) => x !== out));
    const groups = count % 2 ? without : [everyone];
    if (groups.every((group) => lowest(group, cost) === Infinity)) {
      assert.throws(() => lowerCard(people), /cannot all be paired/);
      continue;
    }
    const { pairs, alone } = lowerCard(people);
    for (const [a, b] of pairs) assert.notEqual(a.stable, b.stable);
    assert.equal(alone.length, count % 2);
    assert.equal(new Set([...pairs.flat(), ...alone]).size, count);
    possibleCards++;
  }
  assert.ok(possibleCards > 500);
});
