import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { readStart } from "../src/start/file.ts";
import { MARK } from "../src/start/mark.ts";
import { build, buildStart, type Lists } from "../tools/build-start.ts";
import { invented, NOT_HELD, withFolder } from "./invented.ts";

const START_TEXT = "2027-01";
const { world, lists, start: START, gap } = invented(3);

/** A copy of the lists that a test may change. */
const copy = (): Lists => structuredClone(lists);

/** Runs the tool on a folder with these lists. */
function run(some: Lists) {
  return withFolder(some, (folder) => {
    const lines: string[] = [];
    const path = buildStart(folder, START_TEXT, (line) => lines.push(line));
    assert.equal(dirname(path), folder);
    return { file: readStart(readFileSync(path, "utf8")), text: lines.join("\n") };
  });
}

test("a start file is built from saved lists", () => {
  const { file, text } = run(lists);
  const onList = lists.tournaments.get(START)!.list;
  assert.equal(file.month, 202701);
  assert.deepEqual(gap.months, [202505, 202507]);
  assert.deepEqual(file.notHeld, [NOT_HELD]);
  assert.deepEqual(file.wrestlers.map(({ name }) => name), onList.map(({ id }) => world.wrestlers[id]!.name));
  assert.deepEqual(file.wrestlers.map(({ rank }) => rank), onList.map(({ rank }) => rank));
  assert.equal(new Set(file.stables.map(({ name }) => name)).size, 45);

  file.wrestlers.forEach((who, index) => {
    const truth = world.wrestlers[onList[index]!.id]!;
    const missed = truth.id === gap.id ? gap.months : [];
    const months = [NOT_HELD, ...missed];
    const real = truth.results.filter(({ date }) => !months.includes(100 * date.year + date.month));
    assert.equal(who.results.length, real.length, who.name);
    assert.deepEqual(who.offList, missed, who.name);
    who.results.forEach((result, at) => {
      const { wins, losses, absences, champion, playoff, extra } = real[at]!;
      assert.deepEqual([result.wins, result.losses, result.absences], [wins, losses, absences]);
      assert.equal(result.champion ?? false, champion);
      assert.equal(result.tied !== undefined, playoff);
      assert.equal(result.extra ?? "", extra);
    });
  });
  const count = file.wrestlers.reduce((sum, { results }) => sum + results.length, 0);
  assert.ok(text.includes(`${file.wrestlers.length} wrestlers in 45 stables`), text);
  assert.ok(text.includes(`${count} results`), text);
  assert.ok(text.includes("2 tournaments missed by 1 wrestler"), text);
});

test("the tool prints totals and no names", () => {
  const { text } = run(lists);
  const names = [...lists.people.map(({ name }) => name), ...world.stables.map(({ name }) => name)];
  assert.deepEqual(names.filter((name) => text.includes(name)), []);
});

test("those who left are kept without their names, as far as they are needed", () => {
  const { file } = run(lists);
  const gone = world.wrestlers.filter(({ left }) => left);
  assert.ok(file.others.length > 0 && file.others.length < gone.length);
  assert.ok(file.others.every((other) => !("name" in other)));
  assert.equal(file.bouts.length, 12);
  assert.deepEqual([file.bouts.at(0)!.month, file.bouts.at(-1)!.month], [202501, 202611]);
  const fought = file.bouts.reduce((sum, { won }) => sum + won.length, 0);
  const saved = file.bouts.reduce((sum, { month }) => sum + lists.tournaments.get(month)!.bouts!.length, 0);
  assert.equal(fought, saved);
  const titles = (results: readonly { champion: boolean; rank: { title: number } }[]) =>
    results.filter(({ champion, rank }) => champion && rank.title <= 4).length;
  const won = gone.map(({ results }) => titles(results.filter(({ date }) => 100 * date.year + date.month !== NOT_HELD)));
  assert.equal(file.champions.length, won.filter((count) => count > 0).length);
  assert.equal(file.champions.reduce((sum, one) => sum + one.won.length, 0), won.reduce((sum, count) => sum + count, 0));
});

test("old lists with only the top division serve to find past champions", () => {
  const old = copy();
  for (const [month, { list }] of old.tournaments) {
    if (month < 202001) old.tournaments.set(month, { list: list.filter(({ rank }) => rank[0] <= 4) });
  }
  // Those who are still active had their first results on whole lists.
  const isOld = new Set(lists.tournaments.get(START)!.list.map(({ id }) => id));
  for (const [month, { list }] of old.tournaments) {
    if (month < 202001) old.tournaments.get(month)!.list = list.map((row) => (isOld.has(row.id) ? { ...row, id: 100_000 + row.id } : row));
  }
  for (const id of isOld) {
    const one = old.people.find((some) => some.id === id)!;
    old.people.push({ ...one, id: 100_000 + id, joined: 194910 });
    one.joined = Math.max(one.joined, 201911);
  }
  const file = build(old, START);
  assert.equal(readStart(JSON.stringify(file)).wrestlers.length, isOld.size);
  assert.ok(file.others.every(({ results }) => results.every(({ month }) => month >= 202001)));
  assert.ok(file.champions.some(({ won }) => won[0]! < 202001));
});

test("a start file is never written inside a repository", () => {
  withFolder(lists, (folder) => {
    const refused = () => assert.throws(() => buildStart(folder, START_TEXT, () => {}), /inside a git repository/);
    writeFileSync(join(folder, ".git"), "gitdir: elsewhere"); // as in a second working folder
    refused();
    assert.ok(!readdirSync(folder).some((name) => name.startsWith("start")));
  });
  withFolder(lists, (folder) => {
    mkdirSync(join(dirname(folder), ".git"));
    assert.throws(() => buildStart(folder, START_TEXT, () => {}), /inside a git repository/);
    assert.ok(!existsSync(join(folder, `start-${START}.json`)));
  });
});

test("saved lists without the mark are refused", () => {
  // The check on commits finds a file with real wrestlers by its mark alone.
  for (const name of ["people.json", "202403.json"]) {
    withFolder(lists, (folder) => {
      const { mark, ...rest } = JSON.parse(readFileSync(join(folder, name), "utf8"));
      assert.equal(mark, MARK);
      writeFileSync(join(folder, name), JSON.stringify(rest));
      assert.throws(() => buildStart(folder, START_TEXT, () => {}), new RegExp(`${name} does not have the mark`));
    });
  }
});

test("the tool stops at what it does not know, and never guesses", () => {
  const wrong: [change: (some: Lists) => unknown, message: RegExp][] = [
    [({ tournaments }) => tournaments.delete(202403), /no whole list of 2024-03/],
    [({ tournaments }) => (tournaments.get(202403)!.list = tournaments.get(202403)!.list.filter(({ rank }) => rank[0] !== 8)), /no whole list of 2024-03/],
    [({ tournaments }) => [...tournaments.keys()].filter((month) => month < 202301).forEach((month) => tournaments.delete(month)), /no whole list of 20(19|2[0-2])-/],
    [({ tournaments }) => tournaments.delete(START), /no list of 2027-01/],
    [({ people }) => (people[world.list[0]!.id]!.joined = 0), /Person .* joined/],
    [({ people }) => people.splice(world.list[0]!.id, 1), /Person .* not among the people/],
    [({ tournaments }) => tournaments.get(202403)!.list.forEach((row) => delete row.champion), /2024-03.*champion/],
    [
      ({ tournaments }) => {
        const { list } = tournaments.get(202403)!;
        const champion = list.find((row) => row.champion)!;
        const last = list.find((row) => row.rank[0] === 4 && row.wins < 8)!;
        delete champion.champion;
        last.champion = true;
      },
      /2024-03.*champion.*most wins/,
    ],
    [({ tournaments }) => delete tournaments.get(202609)!.bouts, /no bouts of 2026-09/],
    [({ tournaments }) => (tournaments.get(202609)!.list[50]!.wins += 1), /2026-09.*15/],
  ];
  for (const [change, message] of wrong) {
    const some = copy();
    change(some);
    assert.throws(() => readStart(JSON.stringify(build(some, START))), message);
  }
});
