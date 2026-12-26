import assert from "node:assert/strict";
import { test } from "node:test";
import { chanceToWin } from "../src/bouts/odds.ts";
import { backOn, bornProneness, chanceAfterBout, chanceBefore, healed, nextMissed, strengthOf } from "../src/injuries/hurt.ts";
import { luck } from "../src/world/luck.ts";
import { newWorld } from "../src/world/start.ts";
import { TITLE } from "../src/world/types.ts";
import { playTournament } from "../src/world/world.ts";
import { countAbsences } from "./absence-counts.ts";
import { mean, settings } from "./help.ts";

const { injuries, bouts } = settings();
const counts = await countAbsences();
const between = (name: string, value: number, low: number, high: number) =>
  assert.ok(value >= low && value <= high, `${name}: ${value}, not ${low} to ${high}`);
const rank = (title: number) => ({ title, number: 5, side: 0 });

test("wrestlers drop out at the real rate", () => {
  for (let level = 0; level < 5; level++) {
    const name = `dropping out ${level}`;
    assert.ok(counts.of(name) > 40_000, `division ${level + 1}: ${counts.of(name)} bouts`);
    between(`division ${level + 1}, in 100 bouts`, 100 * counts.share(name), 0.3, 0.5);
  }
  between("after a loss", counts.share("after a loss"), 0.8, 0.9);
});

test("about one in four returns in the same tournament", () => {
  assert.ok(counts.of("back again") > 5000);
  between("back again", counts.share("back again"), 0.2, 0.29);
  // A yokozuna or an ozeki does not, and nobody does who is hurt late.
  const source = luck(1, "test", 0);
  for (let i = 0; i < 200; i++) {
    for (const title of [TITLE.yokozuna, TITLE.ozeki]) assert.equal(backOn(2, rank(title), source, injuries), null);
    assert.equal(backOn(9, rank(TITLE.juryo), source, injuries), null);
    const day = backOn(4, rank(TITLE.juryo), source, injuries); // loses by default on day 5
    if (day !== null) assert.ok(day >= 8 && day <= 10, `back on day ${day}`);
  }
});

test("some never fight again, and most of them are older", () => {
  between("never again", counts.share("never again"), 0.05, 0.11);
  const [young, old] = [counts.share("never again under 30"), counts.share("never again over 36")];
  assert.ok(counts.of("never again over 36") > 100, `${counts.of("never again over 36")} over 36`);
  assert.ok(young > 0 && old >= 5 * young, `${young} under 30, ${old} over 36`);
});

test("a wrestler is weaker after an absence, and recovers in a year", () => {
  between("points of share lost", -100 * counts.share("soon after"), 1, 5);
  between("a year later", -100 * counts.share("a year after"), -1, 1);
  // The same without luck, against someone just as strong.
  const lost = (soreness: number) => {
    const who = { level: 120, form: 0 };
    return 100 * (0.5 - chanceToWin(strengthOf({ ...who, soreness }), who, bouts));
  };
  let soreness = injuries.soreness;
  const each = Array.from({ length: 7 }, () => {
    const now = lost(soreness);
    soreness = healed(soreness, injuries);
    return now;
  });
  between("the first two", mean(each.slice(0, 2)), 1, 5);
  assert.ok(each[6]! >= 0 && each[6]! < 1, `after six full tournaments: ${each[6]}`);
  for (let i = 0; i < 20; i++) soreness = healed(soreness, injuries);
  assert.equal(soreness, 0, "in the end nothing is left");
});

test("only a full tournament heals", () => {
  const world = newWorld(1, settings());
  for (const who of world.wrestlers) who.proneness = 0; // nobody else is hurt
  const [absent, present] = [20, 21].map((place) => world.wrestlers[world.list[place]!.id]!);
  for (const who of [absent!, present!]) who.soreness = 2;
  absent!.injury = { date: { year: 1986, month: 11, day: 20 }, day: 12, opponent: 1, misses: 1 };
  playTournament(world);
  assert.deepEqual([absent!.results[0]!.absences, present!.results[0]!.absences], [15, 0]);
  assert.deepEqual([absent!.soreness, present!.soreness], [2, healed(2, injuries)]);
});

test("those often absent before are absent more often", () => {
  const [none, some, many] = ["none", "some", "many"].map((name) => counts.share(`absent after ${name} before`));
  assert.ok(counts.of("absent after many before") > 1000, `${counts.of("absent after many before")}`);
  assert.ok(many! >= 2 * none!, `${none} with none before, ${many} with four or more`);
  assert.ok(some! > none! && some! < many!, `${some} in between`);
});

test("proneness is 1 on average, and raises every risk", () => {
  const source = luck(2, "test", 0);
  const people = Array.from({ length: 50_000 }, () => bornProneness(source, injuries));
  between("average", mean(people), 0.97, 1.03);
  between("those with twice the risk", people.filter((one) => one > 2).length / people.length, 0.05, 0.2);
  for (const won of [true, false]) {
    assert.ok(chanceAfterBout(2, won, injuries) > chanceAfterBout(1, won, injuries));
    assert.ok(chanceAfterBout(1e6, won, injuries) <= 1);
  }
  assert.ok(chanceAfterBout(1, false, injuries) > chanceAfterBout(1, true, injuries));
  assert.ok(chanceBefore(2, rank(TITLE.juryo), injuries) > chanceBefore(1, rank(TITLE.juryo), injuries));
  assert.ok(chanceBefore(1, rank(TITLE.makushita), injuries) > chanceBefore(1, rank(TITLE.juryo), injuries));
});

test("most miss no whole tournament, and nobody more than six", () => {
  const source = luck(3, "test", 0);
  const missed = Array.from({ length: 20_000 }, () => nextMissed(source, injuries));
  const share = (count: number) => missed.filter((one) => one === count).length / missed.length;
  between("none", share(0), 0.7, 0.8);
  assert.ok(share(1) > share(2) && share(2) > share(4) && share(6) > 0);
  assert.equal(Math.max(...missed), 6);
});
