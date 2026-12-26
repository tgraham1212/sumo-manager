import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { holdPlayoff } from "../src/opponents/playoff.ts";
import { holdTournament, type Entrant } from "../src/opponents/tournament.ts";
import { luck } from "../src/world/luck.ts";
import { readSettings } from "../src/world/settings.ts";
import { division, TITLE } from "../src/world/types.ts";

const settings = readSettings(readFileSync("game/settings.json", "utf8")).opponents;
const people = (count: number) => Array.from({ length: count }, (_, i) => 10 + i);
const strongest = (east: number, west: number) => Math.min(east, west);

test("each number tied has its format", () => {
  // The number of bouts when the strongest always wins. With three left it depends on the lots:
  // the strongest wins the first two bouts, or sits out first and then wins two.
  const formats: [number, number[]][] = [
    [2, [1]],
    [3, [2, 3]],
    [4, [3]],
    [5, [4, 5]],
    [6, [5, 6]],
    [7, [6]],
    [8, [7]],
    [9, [8, 9]], // four bouts and one sits out, which leaves five
    [13, [12]], // six bouts and one sits out, which leaves seven
  ];
  for (const [count, bouts] of formats) {
    const seen = new Set<number>();
    for (let seed = 1; seed <= 40; seed++) {
      const playoff = holdPlayoff(1, people(count), strongest, luck(seed, "playoff", 0));
      assert.equal(playoff.champion, 10);
      assert.equal(playoff.division, 1);
      assert.deepEqual(playoff.tied, people(count));
      seen.add(playoff.bouts.length);
    }
    assert.deepEqual([...seen].sort(), bouts, `${count} tied`);
  }
});

test("three play until one wins two in a row", () => {
  const random = luck(5, "three", 0);
  let longest = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const { bouts, champion } = holdPlayoff(
      0,
      people(3),
      (east, west) => (random.chance(0.5) ? east : west),
      luck(seed, "playoff", 0),
    );
    for (let i = 1; i < bouts.length; i++) {
      const stays = bouts[i - 1].winner;
      const waited = people(3).find((id) => id !== bouts[i - 1].east && id !== bouts[i - 1].west);
      assert.deepEqual([bouts[i].east, bouts[i].west].sort(), [stays, waited].sort());
      assert.equal(bouts[i].winner === stays, i === bouts.length - 1);
    }
    assert.equal(champion, bouts.at(-1)!.winner);
    longest = Math.max(longest, bouts.length);
  }
  assert.ok(longest > 3);
});

test("lots decide who meets whom", () => {
  const first = new Set<string>();
  for (let seed = 1; seed <= 60; seed++) {
    const { bouts } = holdPlayoff(0, people(4), strongest, luck(seed, "playoff", 0));
    first.add([bouts[0].east, bouts[0].west].sort().join());
  }
  assert.equal(first.size, 6);
});

/** A small list in which every stable has two wrestlers, neighbours on the list. */
function list(): Entrant[] {
  const sizes = [42, 28, 40, 40, 40, 20];
  return sizes.flatMap((size, level) =>
    Array.from({ length: size }, (_, i) => ({
      id: 1000 * (level + 1) + i,
      stable: 100 * level + Math.floor(i / 2),
      rank: { title: TITLE.maegashira + level, number: 1 + Math.floor(i / 2), side: i % 2 },
      special: false,
    })),
  );
}

test("a playoff bout is not in the record", () => {
  let playoffs = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const random = luck(seed, "bouts", 0);
    const calls = { usual: 0, playoff: 0 };
    const entrants = list();
    const outcome = holdTournament(
      entrants,
      (east, west, day) => {
        if (day === 16) calls.playoff++;
        else calls.usual++;
        return random.chance(0.5) ? east : west;
      },
      luck(seed, "opponents", 0),
      settings,
    );
    assert.equal(outcome.bouts.length, calls.usual);
    assert.equal(outcome.playoffs.flatMap(({ bouts }) => bouts).length, calls.playoff);
    assert.ok(outcome.bouts.every(({ day }) => day <= 15));
    for (let level = 0; level < 6; level++) {
      const own = entrants.filter(({ rank }) => division(rank) === level);
      const tallies = own.map(({ id }) => ({ id, ...outcome.tallies.get(id)! }));
      for (const { wins, losses } of tallies) assert.equal(wins + losses, level < 2 ? 15 : 7);
      const most = Math.max(...tallies.map(({ wins }) => wins));
      const best = tallies.filter(({ wins }) => wins === most);
      const playoff = outcome.playoffs.find((one) => one.division === level);
      assert.deepEqual(playoff?.tied ?? [best[0].id], best.map(({ id }) => id));
      assert.deepEqual(
        tallies.filter((tally) => tally.playoff).map(({ id }) => id),
        playoff?.tied ?? [],
      );
      const champions = tallies.filter(({ champion }) => champion);
      assert.equal(champions.length, 1);
      assert.equal(champions[0].id, playoff?.champion ?? best[0].id);
      if (playoff) playoffs++;
    }
  }
  assert.ok(playoffs > 10);
});

test("a playoff may pair stablemates", () => {
  // The first two on the makushita list share a stable, and nobody else ever beats them.
  const entrants = list();
  const [one, two] = entrants.filter(({ rank }) => division(rank) === 2).map(({ id }) => id);
  const outcome = holdTournament(
    entrants,
    (east, west) => ([one, two].includes(west) ? west : east),
    luck(1, "opponents", 0),
    settings,
  );
  const playoff = outcome.playoffs.find((each) => each.division === 2)!;
  assert.deepEqual(playoff.tied, [one, two]);
  assert.deepEqual([playoff.bouts[0].east, playoff.bouts[0].west].sort(), [one, two]);
});

test("whoever cannot fight loses each playoff bout by default", () => {
  for (let count = 2; count <= 9; count++) {
    for (let seed = 1; seed <= 40; seed++) {
      const random = luck(seed, "out", count);
      const out = new Set(people(count).filter(() => random.chance(0.4)));
      const fight = (east: number, west: number) => {
        assert.ok(!out.has(east) && !out.has(west), "someone who cannot fight does");
        return random.chance(0.5) ? east : west;
      };
      const lots = luck(seed, "playoff", 0);
      const { bouts, champion } = holdPlayoff(0, people(count), fight, lots, (id) => !out.has(id));
      if (out.size < count) assert.ok(!out.has(champion));
      else assert.equal(champion, 10); // the highest on the list
      for (const { east, west, byDefault } of bouts) assert.equal(byDefault, out.has(east) || out.has(west));
    }
  }
});
