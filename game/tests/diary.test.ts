import assert from "node:assert/strict";
import { test } from "node:test";
import { entryFor } from "../src/careers/recruits.ts";
import type { Cause, Entry } from "../src/stories/diary.ts";
import { dateText } from "../src/world/calendar.ts";
import type { Wrestler } from "../src/world/state.ts";
import { compareRanks, division, isSalaried, rankText, TITLE } from "../src/world/types.ts";
import { runYears } from "./help.ts";

const { world, played } = runYears(14, 30);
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
  assert.equal(turns.size, 13, [...turns].join());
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
      case "injury": {
        // After a bout they really fought against that opponent, or between two tournaments.
        if (cause.day === 0) return cause.opponent === -1;
        const then = played.find(({ date }) => date.year === cause.date.year && date.month === cause.date.month);
        return then!.outcome.bouts.some(({ day, east, west, byDefault }) =>
          !byDefault && day === cause.day && [who.id, cause.opponent].every((id) => id === east || id === west));
      }
      case "withdrew":
        // Only the loss by default can come after it.
        return result!.rank.title <= TITLE.ozeki && result!.wins === cause.wins &&
          result!.losses === cause.losses + (cause.day === 0 ? 0 : 1);
      case "offers":
        return who.stable === cause.stable && cause.offers >= 1;
      case "amateur result":
        return who.past.some(({ event, best }) => event === cause.event && best === cause.best);
      case "voice":
        return /Council|master|press/.test(cause.who);
      case "pressure":
        return result!.rank.title === TITLE.yokozuna && result!.wins < 10 && cause.steps >= 1;
      case "leaving":
        return who.left?.reason === cause.reason && who.results.length === cause.tournaments;
      case "really happened":
      case "not in the record":
        return who.real; // see real-start.test.ts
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
      if (old.title === TITLE.ozeki && now.title > TITLE.ozeki) {
        assert.ok(has(who, result.date, "dropped"), name);
      }
      if (now.title === TITLE.ozeki && old.title > TITLE.ozeki) {
        const turns = ["new top rank", "restored"];
        assert.ok(turns.some((turn) => has(who, result.date, turn)), name);
      }
      if (old.title === TITLE.ozeki && now.title === TITLE.ozeki && result.wins < 8) {
        assert.ok(has(who, result.date, "danger"), name);
      }
      const titles = who.results.slice(0, index + 1).map(({ rank }) => rank.title);
      if (now.title < TITLE.maegashira && now.title < Math.min(...titles)) {
        assert.ok(has(who, result.date, "new top rank"), name);
      }
      const highest = Math.min(...who.results.slice(0, index + 1).map(({ rank }) => division(rank)));
      if (division(now) < highest) assert.ok(has(who, result.date, "new division"), name);
    });
  }
});

test("each absence has an entry and a cause", () => {
  const isIn = (entry: Entry, { date }: { date: { year: number; month: number } }) =>
    entry.date.year === date.year && entry.date.month === date.month;
  let [wholeInRow, choices] = [0, 0];
  for (const { outcome, date, entrants } of played) {
    const lost = new Set(outcome.bouts.filter(({ byDefault }) => byDefault)
      .flatMap(({ east, west, winner }) => [east, west].filter((id) => id !== winner)));
    for (const { id } of entrants) {
      const who = world.wrestlers[id]!;
      const entries = who.diary.filter((entry) => entry.turn === "absent" && isIn(entry, { date }));
      const isAbsent = outcome.tallies.get(id)!.absences > 0 || lost.has(id);
      assert.equal(entries.length, isAbsent ? 1 : 0, `${who.name} in ${dateText(date)}`);
      if (!isAbsent) continue;
      const [first] = entries[0]!.causes;
      assert.ok(first!.why === "injury" || first!.why === "withdrew", first!.why);
      if (first!.why === "withdrew") choices++;
      // Someone who misses a second tournament in a row for the same reason names the same injury.
      if (first!.why !== "injury" || isIn(entries[0]!, first!)) continue;
      const before = who.diary.filter(({ turn, date: when }) => turn === "absent" && (when.year < date.year || (when.year === date.year && when.month < date.month)));
      const same = before.some(({ causes }) => causes.some((one) => JSON.stringify(one) === JSON.stringify(first)));
      const then = played.find((one) => isIn({ date: first!.why === "injury" ? first!.date : date } as Entry, one))!;
      const bouts = then.outcome.bouts.filter(({ east, west }) => east === id || west === id);
      assert.ok(same || bouts.at(-1)!.day === (first as { day: number }).day, "or it was the last bout of the one before");
      wholeInRow++;
    }
  }
  assert.ok(wholeInRow > 100 && choices > 5, `${wholeInRow} still recovering, ${choices} by choice`);
});
