import assert from "node:assert/strict";
import { test } from "node:test";
import { bestLevel, pronenessFrom, stillHurt } from "../src/start/hidden.ts";
import { type Estimate, estimateLevels, usualLevel } from "../src/start/estimate.ts";
import { type RealResult, toRank } from "../src/start/file.ts";
import { realWorld } from "../src/start/real.ts";
import { luck } from "../src/world/luck.ts";
import { onLine } from "../src/world/maths.ts";
import type { Result } from "../src/world/types.ts";
import { division, DIVISION_NAMES, TITLE } from "../src/world/types.ts";
import { playTournament } from "../src/world/world.ts";
import { mean, settings } from "./help.ts";
import { fileOf, invented } from "./invented.ts";
import { levelOf, scaleOf, settledWorlds } from "./settled.ts";

const rules = settings();
const settled = await settledWorlds([401, 402, 403, 404]);

/** Everyone active in the settled worlds, with what the game reads from their results. */
const everyone = settled.flatMap(({ file, truth }) => {
  const estimates = estimateLevels(file, rules);
  return file.wrestlers.map((who, place) => ({ who, place, real: truth[place]!, found: estimates[place]! }));
});
const inDivision = (level: number) =>
  everyone.filter(({ who }) => division(toRank(who.rank)) === level);

test("hidden levels are found from results", () => {
  const miss = mean(everyone.map(({ real, found }) => Math.abs(found.level - real.level)));
  const byPlace = mean(everyone.map(({ real, place }) => Math.abs(usualLevel(place, rules.estimate) - real.level)));
  assert.ok(miss <= 8, `an average miss of ${miss.toFixed(1)} points`);
  assert.ok(byPlace > miss + 2, `the place alone misses by ${byPlace.toFixed(1)}`);
  DIVISION_NAMES.forEach((name, level) => {
    const tooHigh = mean(inDivision(level).map(({ real, found }) => found.level - real.level));
    assert.ok(Math.abs(tooHigh) <= 4, `${name}: ${tooHigh.toFixed(1)} points too high`);
  });
});

test("the estimate knows how unsure it is", () => {
  const within = (spreads: number) =>
    mean(everyone.map(({ real, found }) => (Math.abs(found.level - real.level) <= spreads * found.spread ? 1 : 0)));
  assert.ok(within(1) >= 0.55 && within(1) <= 0.75, `${within(1).toFixed(2)} within one spread`);
  assert.ok(within(2) >= 0.88, `${within(2).toFixed(2)} within two spreads`);
});

test("the scale matches a settled world", () => {
  const [top, juryo, makushita, sandanme] = rules.ranking.sizes;
  const parts = [0, 8, top!, top! + juryo!, 190, 190 + sandanme!, 480, 520];
  assert.equal(top! + juryo! + makushita!, 190);
  const wrong = parts.slice(1).flatMap((end, index) => {
    const from = parts[index]!;
    const given = mean(Array.from({ length: end - from }, (_, i) => usualLevel(from + i, rules.estimate)));
    const real = levelOf(settled, from, end);
    return Math.abs(given - real) <= 4 ? [] : [`places ${from + 1} to ${end}: ${given.toFixed(1)}, and really ${real.toFixed(1)}`];
  });
  assert.deepEqual(wrong, [], `the new scale is ${JSON.stringify(scaleOf(settled))}`);
});

const file = fileOf(invented(3));

test("two seeds draw different hidden numbers", () => {
  const estimates = estimateLevels(file, rules);
  const worlds = Array.from({ length: 12 }, (_, seed) => realWorld(seed, file, rules));
  const [one, other] = worlds;
  assert.deepEqual(one!.wrestlers.map(({ results }) => results), other!.wrestlers.map(({ results }) => results));
  assert.deepEqual(one!.list, other!.list);
  file.wrestlers.forEach((_, id) => {
    const levels = worlds.map(({ wrestlers }) => wrestlers[id]!.level);
    assert.ok(new Set(levels).size > 1);
  });
  // Together the draws lie around the estimate, as wide as it is unsure.
  const steps = worlds.flatMap(({ wrestlers }) =>
    wrestlers.slice(0, 300).map(({ level }, id) => (level - estimates[id]!.level) / estimates[id]!.spread),
  );
  assert.ok(Math.abs(mean(steps)) < 0.06, `${mean(steps)}`);
  assert.ok(Math.abs(Math.sqrt(mean(steps.map((step) => step * step))) - 1) < 0.05);
  for (const part of ["timing", "speed", "form", "steadiness", "will", "proneness"] as const) {
    assert.notDeepEqual(one!.wrestlers.map((who) => who[part]), other!.wrestlers.map((who) => who[part]), part);
  }
});

/** The estimates if some bouts of the last tournament had gone another way. */
function withBouts(change: (bout: [day: number, winner: number, loser: number]) => [number, number, number]): Estimate[] {
  const bouts = file.bouts.map((one, index) => (index < 11 ? one : { ...one, won: one.won.map(change) }));
  return estimateLevels({ ...file, bouts }, rules);
}

test("a win raises the winner and lowers the loser", () => {
  const before = estimateLevels(file, rules);
  const [day, winner, loser] = file.bouts[11]!.won.find((bout) => bout[1] < 40 && bout[2] < 40)!;
  const after = withBouts((bout) => (bout[0] === day && bout[1] === winner ? [day, loser, winner] : bout));
  assert.ok(after[winner]!.level < before[winner]!.level - 1);
  assert.ok(after[loser]!.level > before[loser]!.level + 1);
});

test("part of a surprise is put down to form", () => {
  const moody = settings();
  moody.bouts.formSpread = 12;
  const [usual, unsure] = [rules, moody].map((some) => mean(estimateLevels(file, some).map(({ spread }) => spread)));
  assert.ok(unsure! > usual! + 0.5, `${unsure!.toFixed(1)} and ${usual!.toFixed(1)}`);
});

test("without bouts only the place or the way in counts", () => {
  const { estimate, recruits } = rules;
  const others = structuredClone(file);
  others.bouts = [];
  // Two who are on their first list, having joined one tournament before the start.
  const [youth, graduate] = others.wrestlers.slice(-2);
  Object.assign(youth!, { joined: 202611, born: 201105, abroad: false, results: [], offList: [] });
  Object.assign(graduate!, { joined: 202611, born: 200403, abroad: false, results: [], offList: [] });
  const estimates = estimateLevels(others, rules);
  others.wrestlers.forEach((who, place) => {
    if (who.joined === 202611) return;
    assert.deepEqual(estimates[place], { level: usualLevel(place, estimate), spread: estimate.firstSpread });
  });
  // Their place says nothing yet, but one left junior high school and the other a university.
  assert.deepEqual(estimates.slice(-2), [0, 3].map((route) => ({ level: recruits.levels[route], spread: recruits.levelSpreads[route] })));
});

const result = (change: Partial<Result>): Result => ({
  date: { year: 2026, month: 11, day: 8 },
  rank: { title: TITLE.makushita, number: 20, side: 0 },
  special: false,
  wins: 4,
  losses: 3,
  absences: 0,
  extra: "",
  champion: false,
  playoff: false,
  ...change,
});
const asInGame = ({ rank, wins, losses, absences }: RealResult): Result => result({ rank: toRank(rank), wins, losses, absences });
const healthy = Array.from({ length: 60 }, () => result({}));
const out = result({ wins: 1, losses: 2, absences: 4 });
const away = result({ wins: 0, losses: 0, absences: 7 });
const typical = (results: readonly Result[]): number =>
  mean(Array.from({ length: 400 }, (_, seed) => pronenessFrom(results, luck(seed, "test", 0), rules.injuries)));

test("absences raise the proneness to injury", () => {
  const often = [...healthy.slice(0, 52), out, result({}), out, result({}), away, result({}), out, result({})];
  assert.ok(typical(healthy) < 0.8, `never absent: ${typical(healthy)}`);
  assert.ok(typical(often) > typical(healthy) * 1.5, `often absent: ${typical(often)}`);
  // One long absence is one injury, and a newcomer without a record is like anyone.
  const long = [...healthy.slice(0, 52), out, away, away, away, ...healthy.slice(0, 4)];
  const short = [...healthy.slice(0, 55), out, ...healthy.slice(0, 4)];
  assert.ok(Math.abs(typical(long) - typical(short)) < 0.05);
  assert.ok(Math.abs(typical([]) - 1) < 0.15, `no record: ${typical([])}`);
  // An ozeki or a yokozuna can also withdraw by choice, so their absences there prove nothing.
  const yokozuna = Array.from({ length: 20 }, () => result({ rank: { title: TITLE.yokozuna, number: 1, side: 0 }, wins: 0, losses: 0, absences: 15 }));
  assert.equal(typical(yokozuna), typical([]));
});

test("proneness is found from absences", () => {
  const known = everyone.filter(({ who }) => who.results.length >= 60);
  const source = luck(1, "test", 0);
  const found = known.map(({ who, real }) => {
    return { drawn: pronenessFrom(who.results.map(asInGame), source, rules.injuries), real: real.proneness };
  });
  const sorted = found.sort((a, b) => a.drawn - b.drawn);
  const third = Math.floor(sorted.length / 3);
  const [least, most] = [sorted.slice(0, third), sorted.slice(-third)].map((some) => mean(some.map(({ real }) => real)));
  assert.ok(most! > least! * 1.3, `really ${least!.toFixed(2)} and ${most!.toFixed(2)}`);
  const ratio = mean(found.map(({ drawn }) => drawn)) / mean(found.map(({ real }) => real));
  assert.ok(ratio > 0.85 && ratio < 1.15, `drawn ${ratio.toFixed(2)} times the truth`);
});

test("the best level so far fits the best rank", () => {
  // It matters only for leaving: whoever is far below their best leaves more often (Calc 7).
  const { falls, fallTimes } = rules.leaving;
  const ratio = (some: typeof everyone) => {
    const times = (gap: number) => onLine(falls, fallTimes, gap);
    const found = some.map(({ who, real: { level } }) => bestLevel(level, [...who.results, who].map(({ rank }) => toRank(rank)), rules) - level);
    return mean(found.map(times)) / mean(some.map(({ real }) => times(real.best - real.level)));
  };
  assert.ok(Math.abs(ratio(everyone) - 1) <= 0.05, `everyone: ${ratio(everyone).toFixed(2)} times as often`);
  DIVISION_NAMES.forEach((name, level) => {
    assert.ok(Math.abs(ratio(inDivision(level)) - 1) <= 0.15, `${name}: ${ratio(inDivision(level)).toFixed(2)} times as often`);
  });
});

test("a real world starts with what the record says", () => {
  const worlds = Array.from({ length: 12 }, (_, seed) => realWorld(seed, file, rules));
  for (const { best, level, results, id } of worlds[0]!.wrestlers) {
    assert.equal(best, bestLevel(level, [...results.map(({ rank }) => rank), toRank(file.wrestlers[id]!.rank)], rules));
  }
  const pronenessOf = (some: (absences: number) => boolean) => {
    const ids = file.wrestlers.flatMap(({ results }, id) => (some(results.filter(({ absences }) => absences > 0).length) ? [id] : []));
    assert.ok(ids.length > 40);
    return mean(worlds.flatMap(({ wrestlers }) => ids.map((id) => wrestlers[id]!.proneness)));
  };
  const [often, never] = [pronenessOf((absences) => absences >= 4), pronenessOf((absences) => absences === 0)];
  assert.ok(often > 1.3 * never, `${often.toFixed(2)} and ${never.toFixed(2)}`);
});

test("someone absent at the end may miss more", () => {
  const share = (results: readonly Result[], isBack: boolean) => {
    const drawn = Array.from({ length: 2000 }, (_, seed) => stillHurt(results, isBack, luck(seed, "test", 0), rules.injuries));
    return mean(drawn.map((misses) => (misses > 0 ? 1 : 0)));
  };
  const near = (one: number, other: number) => assert.ok(Math.abs(one - other) < 0.04, `${one}, and not ${other}`);
  const [none, one, two, more] = rules.injuries.missed as [number, number, number, number];
  near(share([...healthy, out], false), 1 - none);
  assert.equal(share([...healthy, out], true), 0, "back in the same tournament");
  assert.equal(share(healthy, false), 0);
  // The longer it has lasted, the likelier it was one of the long ones.
  near(share([...healthy, out, away], false), (two + more) / (one + two + more));
  near(share([...healthy, out, away, away], false), more / (two + more));
  // Hurt before a tournament, they miss that one first.
  near(share([...healthy, away], false), 1 - none);
});

test("an injury from before the start keeps someone out", () => {
  const other = structuredClone(file);
  const last = other.bouts.at(-1)!.month;
  const hurt = other.wrestlers.filter(({ results, rank }) => results.at(-1)?.month === last && rank[0] > TITLE.ozeki).slice(0, 200);
  for (const { results } of hurt) {
    for (const one of results.slice(-3)) {
      const bouts = one.wins + one.losses + one.absences;
      Object.assign(one, { wins: 0, losses: 0, absences: bouts, champion: false });
      delete one.extra;
      delete one.tied;
    }
  }
  other.bouts = [];
  // Half of them then dropped off the list, came back by fighting off it, and are on it again.
  const back = hurt.slice(0, 100);
  for (const { results, offList } of back) offList.push(results.pop()!.month);
  const world = realWorld(1, other, rules);
  const injured = world.wrestlers.filter(({ injury }) => injury);
  const names = new Set(back.map(({ name }) => name));
  assert.ok(!injured.some(({ name }) => names.has(name)), "back on the list after dropping off it");
  assert.ok(injured.length > 30 && injured.every(({ results }) => results.at(-1)!.absences > 0), `${injured.length}`);
  assert.ok(injured.every(({ soreness }) => soreness === rules.injuries.soreness));
  const first = playTournament(world).date;
  for (const who of injured) {
    assert.equal(who.results.at(-1)!.absences, who.results.at(-1)!.rank.title <= TITLE.juryo ? 15 : 7);
    // The real record gives no reason, so the diary dates the injury to the game's own first tournament.
    const { causes } = who.diary.findLast(({ turn }) => turn === "absent")!;
    assert.deepEqual(causes[0], { why: "injury", date: first, day: 0, opponent: -1 });
  }
});
