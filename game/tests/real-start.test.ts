import assert from "node:assert/strict";
import { test } from "node:test";
import { ABROAD } from "../src/careers/recruits.ts";
import { guard } from "../src/realism/guard.ts";
import { type StartFile, toRank } from "../src/start/file.ts";
import { realWorld } from "../src/start/real.ts";
import type { Entry } from "../src/stories/diary.ts";
import { ageAt, dateText } from "../src/world/calendar.ts";
import { newWorld } from "../src/world/start.ts";
import type { World, Wrestler } from "../src/world/state.ts";
import { compareRanks, TITLE } from "../src/world/types.ts";
import { playTournament } from "../src/world/world.ts";
import { runYears, settings } from "./help.ts";
import { fileOf, invented, monthOf, NOT_HELD } from "./invented.ts";

const past = invented(3);
const file = fileOf(past);
const world = realWorld(1, file, settings());

function play(some: World, years: number): World {
  for (let i = 0; i < 6 * years; i++) guard(some, playTournament(some));
  return some;
}
const later = play(realWorld(1, file, settings()), 5);

test("everyone in the file is in the world", () => {
  assert.equal(world.wrestlers.length, file.wrestlers.length);
  assert.equal(world.list.length, file.wrestlers.length);
  world.list.forEach(({ id, rank, special }, place) => {
    const [who, real] = [world.wrestlers[id]!, file.wrestlers[place]!];
    assert.equal(who.name, real.name);
    assert.deepEqual(rank, toRank(real.rank));
    assert.equal(special, real.special ?? false);
    assert.equal(monthOf(who.birth), real.born);
    assert.equal(monthOf(who.joined), real.joined);
    assert.equal(world.stables[who.stable]!.name, file.stables[real.stable!]!.name);
    assert.equal(who.route === ABROAD, real.abroad);
    assert.equal(who.left, null);
  });
  assert.deepEqual(world.stables.map(({ name, master }) => ({ name, master })), file.stables);
  assert.equal(world.stables.length, 45);
  assert.equal(world.settings.start.year, 2027);
});

test("every result in the file is in the world", () => {
  file.wrestlers.forEach(({ results, offList }, id) => {
    const held = world.wrestlers[id]!.results;
    assert.deepEqual(held.map(({ date }) => monthOf(date)), results.map(({ month }) => month));
    results.forEach((real, index) => {
      const { rank, wins, losses, absences, special, extra, champion, playoff } = held[index]!;
      assert.deepEqual([rank, wins, losses, absences], [toRank(real.rank), real.wins, real.losses, real.absences]);
      assert.deepEqual([special, extra, champion, playoff], [real.special ?? false, real.extra ?? "", real.champion ?? false, real.tied !== undefined]);
    });
    // Nothing is made up for a tournament that was not held, or one they were not on the list for.
    for (const month of [NOT_HELD, ...offList]) {
      assert.ok(!held.some(({ date }) => monthOf(date) === month));
      assert.ok(!world.wrestlers[id]!.diary.some(({ date, turn }) => monthOf(date) === month && turn === "absent"));
    }
  });
  assert.ok(file.wrestlers.some(({ offList }) => offList.length === 2));
});

test("a first list is all real or all generated", () => {
  assert.ok(world.list.every(({ id }) => world.wrestlers[id]!.real));
  const generated = newWorld(1, settings());
  assert.ok(generated.list.every(({ id }) => !generated.wrestlers[id]!.real));
  const recruits = later.wrestlers.slice(file.wrestlers.length);
  assert.ok(recruits.length > 200, `${recruits.length}`);
  assert.ok(recruits.every(({ real }) => !real));
  assert.ok(later.wrestlers.slice(0, file.wrestlers.length).every(({ real }) => real));
});

test("everyone is marked as real or generated", () => {
  for (const some of [later, runYears(1, 1).world]) {
    for (const one of [...some.wrestlers, ...some.stables]) assert.equal(typeof one.real, "boolean");
  }
  assert.ok(later.stables.every(({ real }) => real));
  const recruit = later.wrestlers.at(-1)!;
  assert.ok(!recruit.real && later.stables[recruit.stable]!.real);
  assert.ok(runYears(1, 1).world.stables.every(({ real }) => !real));
});

// A generated world with a past that is wholly known, read as if it were real. The game must then
// find the same situation and the same diary from the results alone.
const known = [10, 48].map((seed) => {
  const whole = invented(seed, 2021);
  const some = realWorld(1, fileOf(whole), settings());
  const truth = new Map(whole.world.wrestlers.map((who) => [who.name + monthOf(who.birth), who]));
  const pairs = some.wrestlers.map((who) => ({ who, real: truth.get(who.name + monthOf(who.birth))! }));
  return { truth: whole.world, some, pairs: pairs.filter(({ real }) => real.id !== whole.gap.id) };
});

test("everyone starts in their real situation", () => {
  const seen = { danger: 0, returning: 0, lostSalary: 0, pressure: 0 };
  for (const { truth, some, pairs } of known) {
    for (const { who, real } of pairs) {
      assert.equal(who.danger, real.danger, `${who.name}: in danger`);
      assert.equal(who.returning, real.returning, `${who.name}: may come straight back`);
      assert.equal(who.lostSalary, real.lostSalary, `${who.name}: since losing a salary`);
      for (const part of ["danger", "returning", "lostSalary"] as const) if (who[part]) seen[part]++;
      // A yokozuna who sat out by choice counts as hurt, because the record does not say.
      const byChoice = real.diary.some(({ turn, causes }) => turn === "absent" && causes.some(({ why }) => why === "withdrew"));
      if (byChoice) assert.ok(who.pressure <= real.pressure);
      else assert.equal(who.pressure, real.pressure, `${who.name}: pressure`);
      if (who.pressure > 0) seen.pressure++;
    }
    // Fame comes from the same results, those of people who have left included.
    for (const { name, fame } of some.stables) {
      const before = truth.stables.find((stable) => stable.name === name)!;
      assert.ok(Math.abs(fame - before.fame) < 1e-6, `${name}: ${fame} and ${before.fame}`);
    }
  }
  assert.ok(Object.values(seen).every((count) => count > 0), JSON.stringify(seen));
});

/** A file in which someone at the top has other last results. */
function withLast(change: (who: StartFile["wrestlers"][0]) => void, title: number): { who: Wrestler; some: World } {
  const other = structuredClone(file);
  const at = other.wrestlers.findIndex(({ rank, results }) => rank[0] === title && results.slice(-4).every((one) => one.rank[0] === title));
  assert.ok(at >= 0, `nobody was at rank ${title} four times`);
  change(other.wrestlers[at]!);
  other.bouts = [];
  const some = realWorld(1, other, settings());
  return { who: some.wrestlers[at]!, some };
}

test("an ozeki in danger can lose the rank", () => {
  // The weakest and the strongest level there is, so that January goes one way and then the other.
  for (const [level, kind, title] of [[1, "dropped", TITLE.sekiwake], [250, "saved", TITLE.ozeki]] as const) {
    const { who, some } = withLast(({ results }) => {
      Object.assign(results.at(-2)!, { wins: 9, losses: 6, absences: 0 });
      Object.assign(results.at(-1)!, { wins: 6, losses: 9, absences: 0 });
    }, TITLE.ozeki);
    assert.ok(who.danger);
    assert.equal(who.diary.at(-1)!.turn, "danger");
    who.level = level;
    const january = playTournament(some);
    assert.equal(who.results.at(-1)!.wins >= 8, kind === "saved");
    assert.equal(january.decisions.find(({ id }) => id === who.id)?.kind, kind);
    assert.equal(some.list.find(({ id }) => id === who.id)!.rank.title, title);
  }
});

test("an ozeki whom the real list spared is still in danger", () => {
  // The Association can leave the rank to someone who could not help losing, as in an epidemic.
  const spare = ({ results }: StartFile["wrestlers"][0], ...last: number[]) =>
    last.forEach((wins, index) => Object.assign(results.at(index - last.length)!, { wins, losses: 15 - wins, absences: 0 }));
  const spared = withLast((who) => spare(who, 9, 6, 4), TITLE.ozeki).who;
  assert.deepEqual([spared.danger, spared.returning], [true, false]);
  assert.deepEqual(spared.diary.slice(-2).map(({ turn }) => turn), ["danger", "danger"]);

  // The next losing record cost the rank all the same.
  const fallen = withLast((who) => {
    spare(who, 6, 4, 4);
    who.rank = [TITLE.sekiwake, 1, 0];
  }, TITLE.ozeki).who;
  assert.deepEqual([fallen.danger, fallen.returning], [false, true]);
  assert.equal(fallen.diary.at(-1)!.turn, "dropped");
});

test("absences put a yokozuna under pressure", () => {
  const { who } = withLast(({ results }) => {
    Object.assign(results.at(-4)!, { wins: 15, losses: 0, absences: 0, champion: true }); // takes back all pressure
    Object.assign(results.at(-3)!, { wins: 0, losses: 0, absences: 15, champion: false });
    Object.assign(results.at(-2)!, { wins: 1, losses: 3, absences: 11, champion: false });
    Object.assign(results.at(-1)!, { wins: 2, losses: 3, absences: 10, champion: false });
  }, TITLE.yokozuna);
  // Half a step for a tournament missed altogether, and a whole one for each of the others.
  assert.equal(who.pressure, 2.5);
});

test("a special entrant who starts with the world has the entry in the diary", () => {
  const other = structuredClone(file);
  const at = other.wrestlers.findIndex(({ rank }) => rank[0] === TITLE.makushita && rank[1] === 58);
  Object.assign(other.wrestlers[at]!, { special: true, joined: other.month, results: [], offList: [] });
  other.bouts = [];
  const who = realWorld(1, other, settings()).wrestlers[at]!;
  assert.deepEqual(who.diary.map(({ turn, rank }) => [turn, rank]), [["joined", toRank(other.wrestlers[at]!.rank)]]);
});

test("the real career is in the diary", () => {
  const line = ({ date, turn, rank }: Entry) => `${dateText(date)} ${turn} ${rank ? rank.title : "-"}`;
  let entries = 0;
  for (const { pairs } of known) {
    for (const { who, real } of pairs) {
      // What people said is not in the results, and neither is a loss by default without an absence.
      const isShown = ({ turn, causes }: Entry) =>
        turn !== "comment" && turn !== "joined" && !(turn === "absent" && causes.some((one) => one.why === "record" && one.absences === 0));
      assert.deepEqual(who.diary.slice(1).map(line), real.diary.filter(isShown).map(line), who.name);
      entries += who.diary.length;
      const [first] = who.diary;
      assert.equal(first!.turn, "joined");
      assert.deepEqual(first!.causes, [{ why: "really happened" }]);
      assert.equal(monthOf(first!.date), monthOf(who.joined));
      for (const { turn, causes, date, age } of who.diary) {
        assert.ok(Math.abs(age - ageAt(who.birth, date)) < 1e-9);
        if (turn === "absent") assert.equal(causes[0]!.why, "not in the record");
        assert.ok(causes.length > 0 && !causes.some(({ why }) => why === "injury" || why === "withdrew"));
      }
    }
  }
  assert.ok(entries > 2500, `${entries}`);
  // A promotion to ozeki names the wins of three tournaments.
  const promoted = known.flatMap(({ pairs }) => pairs.flatMap(({ who }) => who.diary.filter(({ turn, rank }) => turn === "new top rank" && rank!.title === TITLE.ozeki).map((entry) => ({ who, entry }))));
  assert.ok(promoted.length > 0);
  for (const { who, entry } of promoted) {
    const at = who.results.findIndex(({ date }) => monthOf(date) === monthOf(entry.date));
    const wins = who.results.slice(Math.max(0, at - 2), at + 1).reduce((sum, one) => sum + one.wins, 0);
    assert.ok(entry.causes.some((one) => one.why === "run" && one.wins === wins && wins >= 25), `${who.name}: ${wins}`);
  }
});

test("a real world runs for ten years", () => {
  const some = play(realWorld(5, file, settings()), 10);
  assert.equal(some.tournament, 60);
  for (let i = 1; i < some.list.length; i++) assert.ok(compareRanks(some.list[i - 1]!.rank, some.list[i]!.rank) < 0);
  // Real results stay as they were.
  file.wrestlers.forEach(({ results }, id) => {
    assert.deepEqual(some.wrestlers[id]!.results.slice(0, results.length), world.wrestlers[id]!.results);
  });
});
