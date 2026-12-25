import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { makeList, type Candidate } from "../src/ranking/list.ts";
import { ozekiChance, yokozunaChance } from "../src/ranking/promotion.ts";
import { luck } from "../src/world/luck.ts";
import { readSettings } from "../src/world/settings.ts";
import { TITLE, type Result } from "../src/world/types.ts";

const settings = readSettings(readFileSync("game/settings.json", "utf8")).ranking;

/** Results for some wins, each with a title of the ranking list and perhaps a championship. */
const run = (...parts: [title: number, wins: number, champion?: boolean][]): Result[] =>
  parts.map(([title, wins, champion = false], index) => ({
    date: { year: 2000, month: 2 * index + 1, day: 10 },
    rank: { title, number: 1, side: 0 },
    special: false,
    wins,
    losses: 15 - wins,
    absences: 0,
    extra: "",
    champion,
    playoff: false,
  }));

/** Three numbers of wins that add up to a total, the last one 9 or more. */
const three = (total: number): [number, number, number] => {
  const each = Math.floor(total / 3);
  return [each, total - 2 * each, each];
};
const { sekiwake, komusubi, maegashira, juryo, ozeki, yokozuna } = TITLE;

test("ozeki odds follow the table", () => {
  // Wins, then the chance with 0 to 2, 3, and 4 or more ozeki in place.
  const throughout: [number, number, number, number][] = [
    [27, 0, 0, 0], [31, 0, 0, 0], [32, 0.5, 0.25, 0.1], [33, 0.8, 0.6, 0.35],
    [34, 1, 1, 0.65], [35, 1, 1, 1], [36, 1, 1, 1], [45, 1, 1, 1],
  ];
  const lower: [number, number, number, number][] = [
    [31, 0, 0, 0], [32, 0, 0, 0], [33, 0.35, 0.15, 0.05], [34, 0.65, 0.4, 0.2],
    [35, 0.9, 0.75, 0.5], [36, 1, 1, 1], [45, 1, 1, 1],
  ];
  const columns = [[0, 1, 2], [3], [4, 5, 9]];
  const each = (table: typeof lower, check: (wins: number, inPlace: number, chance: number) => void) => {
    for (const [wins, ...chances] of table) {
      columns.forEach((counts, i) => counts.forEach((count) => check(wins, count, chances[i])));
    }
  };
  each(throughout, (wins, inPlace, chance) => {
    const [a, b, c] = three(wins);
    const say = `${wins} wins, ${inPlace} ozeki`;
    const chanceOf = (results: Result[]) => ozekiChance(results, inPlace, settings);
    assert.equal(chanceOf(run([sekiwake, a], [komusubi, b], [sekiwake, c])), chance, say);
    assert.equal(chanceOf(run([komusubi, a], [sekiwake, b, true], [komusubi, c])), chance, say);
  });
  each(lower, (wins, inPlace, chance) => {
    const [a, b, c] = three(wins);
    const say = `${wins} wins from lower down, ${inPlace} ozeki`;
    const chanceOf = (results: Result[]) => ozekiChance(results, inPlace, settings);
    assert.equal(chanceOf(run([maegashira, a, true], [komusubi, b], [sekiwake, c])), chance, say);
    assert.equal(chanceOf(run([maegashira, a], [maegashira, b], [komusubi, c, true])), chance, say);
    const without = wins >= 36 ? 1 : 0;
    assert.equal(chanceOf(run([maegashira, a], [komusubi, b], [sekiwake, c])), without, say);
    // A title below the top division does not help.
    assert.equal(chanceOf(run([juryo, a, true], [komusubi, b], [sekiwake, c])), without, say);
  });
});

test("only a full run with a good end can lead to ozeki", () => {
  const chance = (...parts: Parameters<typeof run>) => ozekiChance(run(...parts), 1, settings);
  assert.equal(chance([sekiwake, 15], [sekiwake, 15]), 0, "two tournaments are not enough");
  assert.equal(chance([sekiwake, 15], [sekiwake, 15], [sekiwake, 7]), 0, "a losing record at the end");
  assert.equal(chance([sekiwake, 15], [sekiwake, 15], [maegashira, 15]), 0, "not at a high rank yet");
  assert.equal(chance([ozeki, 12], [sekiwake, 12], [sekiwake, 12]), 0, "a tournament as ozeki");
  assert.equal(chance([ozeki, 0], [sekiwake, 12], [sekiwake, 12], [sekiwake, 12]), 1);
  assert.equal(chance([sekiwake, 15], [sekiwake, 15], [sekiwake, 8], [sekiwake, 8], [sekiwake, 8]), 0);
});

test("yokozuna odds follow the table", () => {
  // Titles, wins, the usual chance, and the chance with no yokozuna in place.
  const table: [boolean, boolean, number, number, number][] = [
    [false, true, 23, 0, 0], [false, true, 24, 0.05, 0.15], [false, true, 25, 0.35, 0.6],
    [false, true, 26, 0.8, 0.9], [false, true, 27, 0.8, 0.9], [false, true, 28, 1, 1],
    [false, true, 30, 1, 1], [false, false, 23, 0, 0], [false, false, 26, 0, 0],
    [false, false, 28, 0, 0], [true, true, 22, 1, 1], [true, true, 25, 1, 1], [true, true, 30, 1, 1],
  ];
  for (const [first, second, wins, usual, none] of table) {
    const [a, b] = [Math.floor(wins / 2), Math.ceil(wins / 2)];
    const say = `${wins} wins, titles ${first} ${second}`;
    for (const [x, y] of [[first, second], [second, first]]) {
      const results = run([ozeki, 0], [ozeki, a, x], [ozeki, b, y]);
      for (const inPlace of [1, 2, 4]) assert.equal(yokozunaChance(results, inPlace, settings), usual, say);
      assert.equal(yokozunaChance(results, 0, settings), none, say);
      const early = run([sekiwake, a, x], [ozeki, b, y]);
      assert.equal(yokozunaChance(early, 0, settings), 0, "the first was not as ozeki");
    }
  }
  assert.equal(yokozunaChance(run([ozeki, 15, true]), 0, settings), 0);
});

test("the list promotes as often as the table says", () => {
  const candidate = (id: number, results: Result[]): Candidate => ({ id, results, danger: false, returning: false });
  const count = (candidates: Candidate[], id: number, kind: string, chance: number) => {
    let promoted = 0;
    for (let seed = 0; seed < 2000; seed++) {
      const decisions = makeList(candidates, [], luck(seed, "ranking", 1), settings).decisions;
      const found = decisions.filter((decision) => decision.id === id);
      for (const decision of found) assert.deepEqual(decision, { id, kind, chance });
      promoted += found.length;
    }
    assert.ok(Math.abs(promoted / 2000 - chance) < 0.04, `${kind}: ${promoted} of 2000, not ${chance}`);
  };
  const ordinary = [3, 4, 5, 6].map((id) => candidate(id, run([maegashira, 8])));
  const hopeful = candidate(2, run([sekiwake, 11], [sekiwake, 11], [sekiwake, 11]));
  const strong = candidate(1, run([ozeki, 12], [ozeki, 13, true]));
  count([hopeful, ...ordinary], 2, "ozeki", 0.8);
  count([strong, ...ordinary], 1, "yokozuna", 0.6);
  // Those who hold the rank already make it harder.
  const inPlace = (title: number, many: number) =>
    Array.from({ length: many }, (_, i) => candidate(10 + i, run([title, 10])));
  count([...inPlace(ozeki, 3), hopeful, ...ordinary], 2, "ozeki", 0.6);
  count([...inPlace(ozeki, 4), hopeful, ...ordinary], 2, "ozeki", 0.35);
  count([...inPlace(yokozuna, 1), strong, ...ordinary], 1, "yokozuna", 0.35);
});
