import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { makeList, type Candidate, type NewList } from "../src/ranking/list.ts";
import { luck } from "../src/world/luck.ts";
import { readSettings } from "../src/world/settings.ts";
import { TITLE, type Result } from "../src/world/types.ts";
import { runYears } from "./help.ts";

const settings = readSettings(readFileSync("game/settings.json", "utf8")).ranking;
const { yokozuna, ozeki, sekiwake, komusubi, maegashira } = TITLE;

const result = (title: number, wins: number, number = 1, absences = 0): Result => ({
  date: { year: 2000, month: 1, day: 10 },
  rank: { title, number, side: 0 },
  special: false,
  wins,
  losses: 15 - wins - absences,
  absences,
  extra: "",
  champion: false,
  playoff: false,
});

/** The next list for one wrestler, with id 0, among 45 others whose records are nearly even. */
function next(results: Result[], state: { danger?: boolean; returning?: boolean } = {}, seed = 1): NewList {
  const others = Array.from({ length: 45 }, (_, i): Candidate => ({
    id: i + 1,
    results: [result(maegashira, i % 2 ? 7 : 8, i + 1)],
    danger: false,
    returning: false,
  }));
  const one = { id: 0, results, danger: false, returning: false, ...state };
  return makeList([one, ...others], [], luck(seed, "ranking", 1), settings);
}
const titleOf = (list: NewList) => list.places.find((place) => place.id === 0)?.rank.title;
const kinds = (list: NewList) => list.decisions.filter((one) => one.id === 0).map((one) => one.kind);

test("two losing records cost the rank", () => {
  const first = next([result(ozeki, 9), result(ozeki, 7)]);
  assert.deepEqual([titleOf(first), kinds(first)], [ozeki, ["danger"]]);
  const second = next([result(ozeki, 7), result(ozeki, 7)], { danger: true });
  assert.deepEqual([titleOf(second), kinds(second)], [sekiwake, ["dropped"]]);
  const saved = next([result(ozeki, 0), result(ozeki, 8)], { danger: true });
  assert.deepEqual([titleOf(saved), kinds(saved)], [ozeki, ["saved"]]);
  const away = next([result(ozeki, 7), result(ozeki, 0, 1, 15)], { danger: true });
  assert.deepEqual([titleOf(away), kinds(away)], [sekiwake, ["dropped"]]);
  assert.deepEqual(kinds(next([result(ozeki, 8)])), []);
});

test("ten wins restore it at once", () => {
  const before = [result(ozeki, 5), result(ozeki, 6)];
  for (let seed = 0; seed < 20; seed++) {
    const back = next([...before, result(sekiwake, 10)], { returning: true }, seed);
    assert.deepEqual([titleOf(back), kinds(back)], [ozeki, ["restored"]]);
    const missed = next([...before, result(sekiwake, 9)], { returning: true }, seed);
    assert.deepEqual([titleOf(missed), kinds(missed)], [sekiwake, []]);
  }
});

test("after a missed return the run starts again", () => {
  const missed = [result(sekiwake, 12), result(ozeki, 5), result(ozeki, 6), result(sekiwake, 9)];
  for (let seed = 0; seed < 20; seed++) {
    const second = next([...missed, result(sekiwake, 15)], {}, seed);
    assert.deepEqual([titleOf(second), kinds(second)], [sekiwake, []], "ten wins no longer do");
    const third = next([...missed, result(sekiwake, 15), result(sekiwake, 13)], {}, seed);
    assert.deepEqual([titleOf(third), kinds(third)], [ozeki, ["ozeki"]]);
  }
});

test("a yokozuna is never dropped", () => {
  const bad = Array.from({ length: 6 }, (_, i) => result(yokozuna, i, 1, i));
  for (let count = 1; count <= bad.length; count++) {
    const list = next(bad.slice(0, count), { danger: true });
    assert.deepEqual([titleOf(list), kinds(list)], [yokozuna, []]);
  }
});

test("the ozeki stand in order of their wins, and a new one comes last", () => {
  const candidate = (id: number, ...results: Result[]): Candidate => ({ id, results, danger: false, returning: false });
  const run = [result(sekiwake, 13), result(sekiwake, 13), result(sekiwake, 13)];
  const others = [4, 5, 6, 7, 8].map((id) => candidate(id, result(komusubi, 8)));
  const old = [candidate(1, result(ozeki, 8)), candidate(2, result(ozeki, 11)), candidate(3, ...run)];
  const { places } = makeList([...old, ...others], [], luck(1, "ranking", 1), settings);
  assert.deepEqual(places.slice(0, 3).map((place) => place.id), [2, 1, 3]);
});

test("ozeki fall and return in a whole world too", () => {
  let [fell, stayed, returned] = [0, 0, 0];
  for (const { results } of runYears(3, 40).world.wrestlers) {
    const titleAt = (index: number) => results[index]?.rank.title;
    const isLosing = (index: number) => titleAt(index) === ozeki && results[index]!.wins < 8;
    results.forEach(({ wins }, index) => {
      if (titleAt(index) === undefined || index + 1 === results.length) return;
      if (isLosing(index) && isLosing(index - 1)) {
        assert.equal(titleAt(index + 1), sekiwake);
        fell++;
      } else if (isLosing(index)) {
        assert.equal(titleAt(index + 1), ozeki);
        stayed++;
      } else if (titleAt(index - 1) === ozeki && titleAt(index) === sekiwake && wins >= 10) {
        assert.equal(titleAt(index + 1), ozeki);
        returned++;
      }
    });
  }
  assert.ok(fell > 5 && stayed > 20 && returned > 0, `${fell} fell, ${stayed} stayed, ${returned} returned`);
});
