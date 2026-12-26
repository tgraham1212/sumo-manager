import assert from "node:assert/strict";
import { test } from "node:test";
import { growthRate } from "../src/careers/growth.ts";
import { bestLevel, pronenessFrom, sorenessAfter, stillHurt } from "../src/start/hidden.ts";
import { type Estimate, estimateLevels, routeOf, usualLevel } from "../src/start/estimate.ts";
import { type RealResult, type RealWrestler, toRank } from "../src/start/file.ts";
import { countOf, type Month } from "../src/start/months.ts";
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

/** The usual growth of someone in the weeks after each of these tournaments (Calc 6). */
const grownAfter = (who: RealWrestler, months: readonly Month[]): number =>
  months.reduce((sum, month) => {
    const [age, years] = [who.born, who.joined].map((from) => (countOf(month) - countOf(from)) / 12);
    return sum + growthRate({ timing: 0, speed: 1, route: routeOf(who, rules.recruits) }, age!, years!, rules.growth) / 6;
  }, 0);
const near = (one: number, other: number, within = 1e-9) =>
  assert.ok(Math.abs(one - other) < within, `${one}, and not ${other}`);
/** Rules in which every place has the same usual level, so that only bouts and time tell people apart. */
const flat = settings();
flat.estimate.levels = flat.estimate.levels.map(() => 100);

test("part of a surprise is put down to form", () => {
  // One bout between two equals of whom 18 points of spread are believed. Both strengths move by x:
  // what the bout says for the winner, w (1 - chance), is what holds them back, x / (V + F).
  const { pointWeight, formSpread } = flat.bouts;
  const [unsure, form] = [flat.estimate.firstSpread ** 2, formSpread ** 2];
  let x = 0;
  for (let i = 0; i < 200; i++) x += ((unsure + form) * pointWeight * (1 - 1 / (1 + Math.exp(-pointWeight * 2 * x))) - x) / 2;
  const share = unsure / (unsure + form);
  const chance = 1 / (1 + Math.exp(-pointWeight * 2 * x));
  const said = pointWeight ** 2 * chance * (1 - chance);
  const [winner, loser] = [100, 101];
  const estimates = [[[1, winner, loser] as [number, number, number]], []].map((won) =>
    estimateLevels({ ...file, bouts: [{ month: 202611, won }] }, flat),
  );
  const [after, before] = estimates as [Estimate[], Estimate[]];
  near(after[winner]!.level - before[winner]!.level, share * x, 0.002);
  near(after[loser]!.level - before[loser]!.level, -share * x, 0.002);
  const shrunk = share ** 2 * (unsure + form - 1 / (1 / (unsure + form) + said));
  near(before[winner]!.spread ** 2 - after[winner]!.spread ** 2, shrunk, 0.01);
});

test("time passes across a cancelled tournament", () => {
  // Without bouts only growth is left. September 2026 was not held, and yet three times two months pass.
  const bouts = [202607, 202611].map((month) => ({ month, won: [] }));
  const estimates = estimateLevels({ ...file, bouts, notHeld: [...file.notHeld, 202609] }, flat);
  const known = file.wrestlers.flatMap((who, place) =>
    who.results.some(({ month }) => month === 202607) && who.joined < 202605 ? [{ who, found: estimates[place]! }] : [],
  );
  assert.ok(known.length > 300);
  for (const { who, found } of known) near(found.level, 100 + grownAfter(who, [202607, 202609, 202611]));
});

test("without bouts only the place or the way in counts", () => {
  const { estimate, recruits } = rules;
  const others = structuredClone(file);
  others.bouts = [];
  // Three on their first list. The last one joined two tournaments ago, and the one between was not held.
  const newcomers = others.wrestlers.slice(-3);
  const [youth, graduate, late] = newcomers;
  Object.assign(youth!, { joined: 202611, born: 201105, abroad: false, results: [], offList: [] });
  Object.assign(graduate!, { joined: 202611, born: 200403, abroad: false, results: [], offList: [] });
  Object.assign(late!, { joined: 202609, born: 201105, abroad: false, results: [], offList: [] });
  const newest = new Set(others.wrestlers.filter(({ joined }) => joined >= 202609));
  const estimates = estimateLevels(others, rules);
  others.wrestlers.forEach((who, place) => {
    if (!newest.has(who)) assert.deepEqual(estimates[place], { level: usualLevel(place, estimate), spread: estimate.firstSpread });
  });
  // Their place says nothing yet, but one left junior high school and the other a university. They
  // have trained since.
  const isLike = (place: number, route: number, months: Month[]) => {
    const { level, spread } = estimates.at(place)!;
    near(level, recruits.levels[route]! + grownAfter(newcomers.at(place)!, months));
    assert.ok(spread > recruits.levelSpreads[route]! && spread < recruits.levelSpreads[route]! + 1);
  };
  isLike(-3, 0, [202611]);
  isLike(-2, 3, [202611]);
  assert.equal(estimates.at(-1)!.level, usualLevel(others.wrestlers.length - 1, estimate), "it missed a tournament");
  estimates.splice(0, Infinity, ...estimateLevels({ ...others, notHeld: [...others.notHeld, 202611] }, rules));
  isLike(-1, 0, [202609, 202611]);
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
  const [none, one, two, more] = rules.injuries.missed as [number, number, number, number];
  near(share([...healthy, out], false), 1 - none, 0.04);
  assert.equal(share([...healthy, out], true), 0, "back in the same tournament");
  assert.equal(share(healthy, false), 0);
  // The longer it has lasted, the likelier it was one of the long ones.
  near(share([...healthy, out, away], false), (two + more) / (one + two + more), 0.04);
  near(share([...healthy, out, away, away], false), more / (two + more), 0.04);
  // The long ones last three to six tournaments, each as likely.
  [3 / 4, 2 / 3, 1 / 2, 0, 0].forEach((expected, index) => {
    near(share([...healthy, out, ...Array.from({ length: 3 + index }, () => away)], false), expected, 0.04);
  });
  // Hurt before a tournament, they miss that one first.
  near(share([...healthy, away], false), 1 - none, 0.04);
});

test("an absence leaves soreness that heals", () => {
  const { soreness, sorenessKept } = rules.injuries;
  const after = (...results: Result[]) => sorenessAfter([...healthy, ...results], rules.injuries);
  assert.equal(after(), 0);
  assert.equal(after(out), soreness);
  assert.equal(after(out, away, away), soreness, "it heals only in tournaments fought to the end");
  near(after(out, result({}), result({})), soreness * sorenessKept ** 2);
  assert.equal(after(out, ...healthy.slice(0, 20)), 0);
  const { wrestlers } = realWorld(1, file, rules);
  assert.deepEqual(wrestlers.map((who) => who.soreness), wrestlers.map(({ results }) => sorenessAfter(results, rules.injuries)));
});

test("whoever fought to the end is not still hurt", () => {
  const other = structuredClone(file);
  const { month, won } = other.bouts.at(-1)!;
  const lastDay = new Map<number, number>();
  for (const [day, ...both] of won) for (const id of both) lastDay.set(id, day);
  // Someone who dropped out loses one bout by default. So with a salary, fighting on day 13 is no return.
  const groups = [
    { name: "salaried", isIn: (title: number) => title > TITLE.ozeki && title <= TITLE.juryo, until: 13, last: 15 },
    { name: "others", isIn: (title: number) => title > TITLE.juryo, until: 10, last: 13 },
  ].map(({ name, isIn, until, last }) => {
    const ids = other.wrestlers.flatMap(({ results }, id) => {
      const result = results.at(-1);
      return result?.month === month && result.absences === 0 && isIn(result.rank[0]) && lastDay.get(id)! >= last ? [id] : [];
    });
    return { name, until, back: ids.filter((_, index) => index % 2 === 0), gone: ids.filter((_, index) => index % 2 === 1) };
  });
  const until = new Map(groups.flatMap((group) => group.gone.map((id) => [id, group.until] as const)));
  other.bouts.at(-1)!.won = won.filter(([day, ...both]) => both.every((id) => day <= (until.get(id) ?? Infinity)));
  for (const { back, gone } of groups) for (const id of [...back, ...gone]) other.wrestlers[id]!.results.at(-1)!.absences = 1;
  const worlds = Array.from({ length: 12 }, (_, seed) => realWorld(seed, other, rules));
  for (const { name, back, gone } of groups) {
    // Some opponents of those who dropped out have lost their last bout too, so only the others count.
    const seen = new Map<number, number>();
    for (const [day, ...both] of other.bouts.at(-1)!.won) for (const id of both) seen.set(id, day);
    const returned = back.filter((id) => seen.get(id) === lastDay.get(id));
    const share = (ids: number[]) => mean(worlds.flatMap(({ wrestlers }) => ids.map((id) => (wrestlers[id]!.injury ? 1 : 0))));
    assert.ok(returned.length >= 8 && gone.length > 20, `${name}: ${returned.length} and ${gone.length}`);
    assert.equal(share(returned), 0, `${name} who came back`);
    near(share(gone), 1 - rules.injuries.missed[0]!, 0.08);
  }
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
