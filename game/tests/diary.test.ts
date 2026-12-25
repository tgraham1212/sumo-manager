import assert from "node:assert/strict";
import { test } from "node:test";
import { entryFor } from "../src/careers/recruits.ts";
import type { Cause, Entry } from "../src/stories/diary.ts";
import { dateText } from "../src/world/calendar.ts";
import type { World, Wrestler } from "../src/world/state.ts";
import { compareRanks, division, isSalaried, rankText, TITLE } from "../src/world/types.ts";
import { runYears } from "./help.ts";

const { world, played } = runYears(11, 30);
const all = world.wrestlers.flatMap((who) => who.diary.map((entry) => ({ who, entry })));

/** The result of the tournament that an entry belongs to. */
const resultAt = (who: Wrestler, { date }: Entry) =>
  who.results.findLast((result) => result.date.year === date.year && result.date.month === date.month);

test("every turn has a cause", () => {
  assert.ok(all.length > 3000);
  for (const { who, entry } of all) {
    assert.ok(entry.causes.length > 0, `${who.name}: ${entry.turn}`);
    assert.ok(Number.isFinite(entry.age) && entry.age >= 15, dateText(entry.date));
  }
  // The world holds every kind of turn.
  const turns = new Set(all.map(({ entry }) => entry.turn));
  assert.equal(turns.size, 12, [...turns].join());
});

test("a cause names something that happened", () => {
  const holds = (who: Wrestler, entry: Entry, cause: Cause): boolean => {
    const result = resultAt(who, entry);
    switch (cause.why) {
      case "record":
        return (
          result?.wins === cause.wins &&
          result.losses === cause.losses &&
          result.absences === cause.absences &&
          compareRanks(result.rank, cause.rank) === 0
        );
      case "run": {
        const last = who.results.indexOf(result!);
        const run = who.results.slice(Math.max(0, last - cause.tournaments + 1), last + 1);
        const titles = run.filter(({ champion, rank }) => champion && division(rank) === 0);
        // Ozeki looks at three tournaments, yokozuna at two, and winning a rank back at one.
        const looksAt = entry.turn === "restored" ? 1 : entry.rank?.title === TITLE.ozeki ? 3 : 2;
        assert.equal(cause.tournaments, looksAt);
        return (
          run.length === cause.tournaments &&
          run.reduce((sum, { wins }) => sum + wins, 0) === cause.wins &&
          titles.length === cause.titles
        );
      }
      case "playoff":
        return played.some(({ date, outcome }) =>
          date.year === entry.date.year && date.month === entry.date.month &&
          outcome.playoffs.some(({ champion, tied }) => champion === who.id && tied.length === cause.tied),
        );
      case "danger": {
        const before = who.diary.slice(0, who.diary.indexOf(entry)).findLast(({ turn }) => turn === "danger");
        return before !== undefined;
      }
      case "offers":
        return who.stable === cause.stable && cause.offers >= 1;
      case "amateur result":
        return who.past.some(({ event, best }) => event === cause.event && best === cause.best);
      case "voice":
        return /Council|master|press/.test(cause.who);
      case "pressure":
        return result!.rank.title === TITLE.yokozuna && result!.wins < 10 && cause.tournaments >= 1;
      case "leaving":
        return who.left?.reason === cause.reason && who.results.length === cause.tournaments;
    }
  };
  for (const { who, entry } of all) {
    for (const cause of entry.causes) {
      assert.ok(holds(who, entry, cause), `${who.name}: ${entry.turn} by ${JSON.stringify(cause)}`);
    }
  }
});

test("a special entry names the result that earned it", () => {
  let special = 0;
  for (const { entry } of all) {
    if (entry.turn !== "joined" || !entry.rank) continue;
    special++;
    const cause = entry.causes.find(({ why }) => why === "amateur result");
    assert.ok(cause?.why === "amateur result");
    const earned = entryFor(cause.best, cause.event === "high-school championships");
    assert.equal(earned, entry.rank.title === TITLE.makushita ? "makushita" : "sandanme");
  }
  assert.ok(special > 100, `${special}`);
});

test("no turn is left out", () => {
  // Counted from the results alone, without looking at the diary's own code.
  const has = (who: Wrestler, date: { year: number; month: number }, turn: string) =>
    who.diary.some((entry) => entry.turn === turn && entry.date.year === date.year && entry.date.month === date.month);
  for (const who of world.wrestlers) {
    if (who.left) assert.ok(has(who, who.left.date, "retired"));
    if (who.id >= world.settings.start.wrestlers) assert.ok(has(who, who.joined, "joined"));
    who.results.forEach((result, index) => {
      if (result.champion) assert.ok(has(who, result.date, "title"));
      const next = who.results[index + 1];
      if (!next) return;
      const [old, now] = [result.rank, next.rank];
      const name = `${who.name} from ${rankText(old)} to ${rankText(now)} in ${dateText(result.date)}`;
      if (isSalaried(now) && !isSalaried(old)) assert.ok(has(who, result.date, "salary won"), name);
      if (!isSalaried(now) && isSalaried(old)) assert.ok(has(who, result.date, "salary lost"), name);
      if (now.title === TITLE.yokozuna && old.title !== TITLE.yokozuna) {
        assert.ok(has(who, result.date, "new top rank"), name);
      }
      if (old.title === TITLE.ozeki && now.title > TITLE.ozeki) {
        assert.ok(has(who, result.date, "dropped"), name);
      }
      if (now.title === TITLE.ozeki && old.title > TITLE.ozeki) {
        const turns = ["new top rank", "restored"];
        assert.ok(turns.some((turn) => has(who, result.date, turn)), name);
      }
      const highest = Math.min(...who.results.slice(0, index + 1).map(({ rank }) => division(rank)));
      if (division(now) < highest) assert.ok(has(who, result.date, "new division"), name);
    });
  }
});

test("an old career can still be read", () => {
  const early = (state: World) =>
    state.wrestlers.find((who) => who.id >= state.settings.start.wrestlers && who.left)!;
  const who = early(world);
  assert.ok(who.joined.year <= world.settings.start.year + 1);
  const before = JSON.stringify(who);
  const again = runYears(11, 40).world.wrestlers[who.id]!;
  assert.equal(JSON.stringify(again), before);
  assert.equal(again.diary[0]?.turn, "joined");
  assert.equal(again.diary.at(-1)?.turn, "retired");
});
