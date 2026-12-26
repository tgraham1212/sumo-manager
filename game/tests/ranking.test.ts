import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { makeList, type Candidate, type NewList } from "../src/ranking/list.ts";
import { chanceToPass } from "../src/ranking/close.ts";
import { standings } from "../src/ranking/points.ts";
import { isWinning } from "../src/ranking/promotion.ts";
import { luck } from "../src/world/luck.ts";
import { readSettings } from "../src/world/settings.ts";
import { compareRanks, division, isSalaried, rankText, TITLE, type Rank, type Result } from "../src/world/types.ts";

const settings = readSettings(readFileSync("game/settings.json", "utf8")).ranking;
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

/** The ranks of an old list: the number of wrestlers with each title, from yokozuna down. */
const OLD = [2, 3, 2, 2, 33, 28, 120, 160, 204, 46];
const RANKS = OLD.flatMap((count, title) =>
  Array.from({ length: count }, (_, i): Rank => ({ title, number: Math.floor(i / 2) + 1, side: i % 2 })),
);

const result = (rank: Rank, wins: number, more: Partial<Result> = {}): Result => ({
  date: { year: 2000, month: 1, day: 9 },
  rank,
  special: false,
  wins,
  losses: (isSalaried(rank) ? 15 : 7) - wins - (more.absences ?? 0),
  absences: 0,
  extra: "",
  champion: false,
  playoff: false,
  ...more,
});
const candidate = (id: number, one: Result): Candidate => ({ id, results: [one], danger: false, returning: false });

/** Invented results for everyone on the old list, with some absences. The id is the old place. */
function invented(seed: number): Candidate[] {
  const chance = luck(seed, "invented results", 0);
  return RANKS.map((rank, id) => {
    const bouts = isSalaried(rank) ? 15 : 7;
    const absences = chance.chance(0.05) ? 1 + chance.below(bouts) : 0;
    let wins = 0;
    for (let i = absences; i < bouts; i++) wins += chance.below(2);
    return candidate(id, result(rank, wins, { absences }));
  });
}
const next = (candidates: Candidate[], newcomers: number[] = [], seed = 1): NewList =>
  makeList(candidates, newcomers, luck(seed, "ranking", 1), settings);
const ranksOf = (list: NewList) => new Map(list.places.map((place) => [place.id, place.rank]));
/** The list after one wrestler's result is replaced by another. */
const withResult = (candidates: Candidate[], id: number, one: Result) =>
  candidates.map((old) => (old.id === id ? { ...old, results: [one] } : old));
const idOf = (title: number, number: number, side = 0) =>
  RANKS.findIndex((rank) => compareRanks(rank, { title, number, side }) === 0);

test("the divisions have their sizes", () => {
  for (const seed of SEEDS) {
    const chance = luck(seed, "leaving", 0);
    const staying = invented(seed).filter(() => !chance.chance(0.02));
    const newcomers = Array.from({ length: 600 - staying.length + seed }, (_, i) => 1000 + i);
    const { places } = next(staying, newcomers, seed);

    const ids = places.map((place) => place.id);
    assert.deepEqual(ids.toSorted((a, b) => a - b), [...staying.map((one) => one.id), ...newcomers].toSorted((a, b) => a - b));
    assert.deepEqual(ids.slice(-newcomers.length), newcomers, "newcomers join at the bottom, in order");
    assert.ok(places.every((place) => !place.special));

    const sizes = [0, 0, 0, 0, 0, 0];
    for (const { rank } of places) sizes[division(rank)]++;
    assert.deepEqual(sizes.slice(0, 4), [42, 28, 120, 160]);
    assert.ok(sizes[5] >= 40 && sizes[5] <= 60, `${sizes[5]} in jonokuchi`);

    const titles = Array.from({ length: 10 }, (_, title) => places.filter((place) => place.rank.title === title));
    assert.ok(titles[TITLE.sekiwake].length >= 2 && titles[TITLE.komusubi].length >= 2);
    let odd = 0;
    for (const group of titles) {
      group.forEach(({ rank }, i) => {
        // A single one left over in a title stands on the side that evens the list.
        const alone = i === group.length - 1 && i % 2 === 0 && rank.title < TITLE.maegashira;
        const side = alone ? odd++ % 2 : i % 2;
        assert.deepEqual(rank, { ...rank, number: Math.floor(i / 2) + 1, side }, rankText(rank));
      });
    }
    places.slice(1).forEach((place, i) => assert.ok(compareRanks(places[i].rank, place.rank) < 0));
  }
});

test("a perfect record earns a salary only from makushita 15 or higher", () => {
  for (const seed of SEEDS) {
    for (const [number, isEnough] of [[15, true], [16, false], [30, false], [55, false]] as const) {
      const rank: Rank = { title: TITLE.makushita, number, side: 0 };
      const id = idOf(rank.title, number);
      const list = next(withResult(invented(seed), id, result(rank, 7, { champion: true })), [], seed);
      const now = ranksOf(list).get(id)!;
      assert.equal(isSalaried(now), isEnough, `from makushita ${number} to ${rankText(now)}`);
      if (!isEnough) assert.ok(now.number <= 10 && now.title === TITLE.makushita, rankText(now));
    }
  }
});

test("a winning record near the top of makushita takes the salary of someone who lost badly", () => {
  const even = RANKS.map((rank, id) => candidate(id, result(rank, isSalaried(rank) ? 7 + (id % 2) : 3)));
  const earnsSalary = (number: number, wins: number, lostBy: number) => {
    const loser = idOf(TITLE.juryo, 12);
    const winner = idOf(TITLE.makushita, number);
    const all = withResult(withResult(even, loser, result(RANKS[loser], lostBy)), winner, result(RANKS[winner], wins));
    const ranks = ranksOf(next(all));
    assert.equal(isSalaried(ranks.get(winner)!), !isSalaried(ranks.get(loser)!), "one takes the place of the other");
    return isSalaried(ranks.get(winner)!);
  };
  assert.ok(earnsSalary(3, 4, 5), "4 wins from makushita 3");
  assert.ok(earnsSalary(5, 5, 5), "5 wins from makushita 5");
  assert.ok(!earnsSalary(8, 4, 5), "4 wins from makushita 8 are not enough");
  assert.ok(!earnsSalary(3, 4, 7), "a narrow losing record keeps the salary");
});

test("nobody jumps over a whole division", () => {
  // In 23 real lists from 2023 to 2026, nobody did, whatever the record.
  const everyone = invented(1);
  for (const [title, number] of [[TITLE.jonokuchi, 1], [TITLE.jonokuchi, 20], [TITLE.jonidan, 1], [TITLE.jonidan, 60]]) {
    const id = idOf(title, number);
    const { places } = next(withResult(everyone, id, result(RANKS[id], 7, { champion: true, playoff: true })));
    const rank = places.find((place) => place.id === id)!.rank;
    assert.equal(rank.title, title - 1, `${rankText(RANKS[id])} to ${rankText(rank)}`);
  }
});

test("a list that shrinks still lifts nobody from the lowest division to a salary", () => {
  for (let seed = 1; seed <= 60; seed++) {
    // Jonidan is empty, and many leave, so the next list ends higher up.
    const chance = luck(seed, "leaving", 0);
    const old = invented(seed).filter(({ id }) => RANKS[id].title !== TITLE.jonidan && !chance.chance(0.3));
    const { places } = next(old, Array.from({ length: 10 }, (_, i) => 1000 + i), seed);
    for (const { id, rank } of places) {
      if (RANKS[id]?.title !== TITLE.jonokuchi) continue;
      assert.ok(!isSalaried(rank), `seed ${seed}: ${rankText(RANKS[id])} to ${rankText(rank)}`);
    }
  }
});

test("a small world keeps its lowest division", () => {
  for (const count of [420, 480, 510, 560]) {
    const { places } = next(invented(1).slice(0, count - 10), Array.from({ length: 10 }, (_, i) => 1000 + i));
    const sizes = [0, 0, 0, 0, 0, 0];
    for (const { rank } of places) sizes[division(rank)]++;
    assert.equal(sizes[4] + sizes[5], count - 350);
    assert.ok(sizes[5] >= (count - 350) / 7, `${sizes[5]} of ${count} in jonokuchi`);
  }
});

test("a single yokozuna in the east has a single ozeki in the west", () => {
  const without = [idOf(TITLE.yokozuna, 1, 1), idOf(TITLE.ozeki, 1, 1), idOf(TITLE.ozeki, 2)];
  const { places } = next(invented(1).filter(({ id }) => !without.includes(id)));
  assert.deepEqual(places.slice(0, 2).map(({ rank }) => rankText(rank)), ["yokozuna 1 east", "ozeki 1 west"]);
});

test("a small list fills the divisions from the top", () => {
  const { places } = next(invented(1).slice(0, 80), [900, 901]);
  assert.equal(places.length, 82);
  assert.equal(places.filter((place) => division(place.rank) === 0).length, 42);
  assert.deepEqual(places[81], { id: 901, rank: { title: TITLE.makushita, number: 6, side: 1 }, special: false });
});

test("an absence counts as a loss and stays an absence", () => {
  const candidates = invented(3);
  for (const [title, number, wins, absences] of [
    [TITLE.maegashira, 5, 5, 7],
    [TITLE.maegashira, 2, 8, 7],
    [TITLE.juryo, 6, 6, 4],
    [TITLE.makushita, 20, 3, 2],
    [TITLE.sekiwake, 1, 7, 8],
    [TITLE.sandanme, 30, 0, 7],
  ]) {
    const id = idOf(title, number);
    const away = result(RANKS[id], wins, { absences });
    const list = next(withResult(candidates, id, away));
    assert.deepEqual(list, next(withResult(candidates, id, result(RANKS[id], wins))));
    assert.deepEqual([away.wins, away.losses, away.absences], [wins, (title <= TITLE.juryo ? 15 : 7) - wins - absences, absences]);
  }
  // Five wins, three losses and seven absences is a losing record.
  assert.equal(isWinning(result(RANKS[idOf(TITLE.maegashira, 5)], 5, { absences: 7 })), false);
});

test("a winning record never lowers a rank, and a losing one never raises it", () => {
  for (const seed of SEEDS) {
    const chance = luck(seed, "leaving", 0);
    const some = invented(seed);
    for (const candidates of [some, some.filter(() => !chance.chance(0.02))]) {
      const ranks = ranksOf(next(candidates, [1000, 1001, 1002], seed));
      // Below the last winner, those who are left must move up into the places of those who retired.
      const lastWinner = Math.max(...candidates.filter((one) => isWinning(one.results[0])).map((one) => one.id));
      for (const { id, results } of candidates) {
        const [old, now] = [RANKS[id], ranks.get(id)];
        assert.ok(now);
        const say = `${rankText(old)} with ${results[0].wins} wins became ${rankText(now)}`;
        // Wrestlers who keep a title stand in order of their wins, so only a change of title counts.
        const change = old.title < TITLE.maegashira ? now.title - old.title : compareRanks(now, old);
        if (isWinning(results[0])) assert.ok(change <= 0, say);
        else if (id < lastWinner - 30) assert.ok(change >= 0, say);
      }
    }
  }
});

test("close calls follow the table when both have winning records", () => {
  const { maegashira, juryo } = TITLE;
  // The higher one has 8 wins and the lower one 9, from half a rank to three ranks below.
  const chances = (title: number, number: number, below: number, first: number) =>
    [0, 1, 2, 3, 4].map((further) => {
      const at = 2 * (first - 1) + further;
      const lower: Rank = { title: below, number: Math.floor(at / 2) + 1, side: at % 2 };
      const last = { title: maegashira, number: 17, side: 1 }; // shows where juryo begins
      const some = [[{ title, number, side: 0 }, 8], [last, 8], [lower, 9]] as const;
      const [a, , b] = standings(some.map(([rank, wins], id) => candidate(id, result(rank, wins))), settings);
      return chanceToPass(a, b, settings);
    });
  assert.deepEqual(chances(maegashira, 7, maegashira, 8), [0.93, 0.87, 0.69, 0.02, 0.01]);
  assert.deepEqual(chances(juryo, 3, juryo, 4), [0.93, 0.87, 0.69, 0.02, 0.01]);
  assert.deepEqual(chances(maegashira, 5, maegashira, 6), [0.44, 0.18, 0.15, 0, 0]);
  assert.deepEqual(chances(maegashira, 17, juryo, 1), [0, 0, 0, 0, 0]);
});

test("wrestlers with the same record keep their order", () => {
  for (let seed = 0; seed < 100; seed++) {
    const candidates = invented(seed);
    const at = new Map(next(candidates, [], seed).places.map((place, i) => [place.id, i]));
    const before = new Map<string, number>();
    for (const { id, results: [one] } of candidates.filter(({ id }) => RANKS[id].title >= TITLE.maegashira)) {
      if (one.absences) continue;
      const record = `${division(one.rank)}/${one.wins}`;
      const now = at.get(id) ?? -1;
      assert.ok(now > (before.get(record) ?? -1), `${rankText(one.rank)} with ${one.wins} wins`);
      before.set(record, now);
    }
  }
});

test("the winner of a playoff keeps their place among equal records", () => {
  const candidates = invented(5);
  for (const [a, b, wins] of [
    [idOf(TITLE.ozeki, 1, 1), idOf(TITLE.ozeki, 1), 13],
    [idOf(TITLE.sekiwake, 1, 1), idOf(TITLE.sekiwake, 1), 9],
    [idOf(TITLE.maegashira, 14), idOf(TITLE.maegashira, 3), 13],
    [idOf(TITLE.juryo, 12), idOf(TITLE.juryo, 2), 13],
    [idOf(TITLE.sandanme, 70), idOf(TITLE.sandanme, 5), 7],
  ]) {
    const both = withResult(candidates, b, result(RANKS[b], wins, { playoff: true }));
    const ranks = ranksOf(next(withResult(both, a, result(RANKS[a], wins, { playoff: true, champion: true }))));
    const [first, second] = [ranks.get(b), ranks.get(a)];
    assert.ok(first && second && compareRanks(first, second) < 0, rankText(RANKS[a]));
  }
});

test("an eighth bout helps a little when won, and never hurts", () => {
  const candidates = invented(6);
  let [normal, eighth] = [0, 0];
  for (const number of [12, 25, 40]) {
    const id = idOf(TITLE.makushita, number);
    for (const wins of [2, 3, 4, 5]) {
      const place = (one: Result) => next(withResult(candidates, id, one)).places.findIndex((place) => place.id === id);
      const usual = place(result(RANKS[id], wins));
      const won = place(result(RANKS[id], wins, { extra: "won" }));
      const more = place(result(RANKS[id], wins + 1));
      assert.equal(place(result(RANKS[id], wins, { extra: "lost" })), usual);
      assert.ok(won <= usual && won >= more);
      normal += usual - more;
      eighth += usual - won;
    }
  }
  assert.ok(eighth > 0.25 * normal && eighth < 0.5 * normal, `${eighth} of ${normal}`);
});

test("a special entrant is ranked from the level where they started", () => {
  const candidates = invented(7);
  const level = idOf(TITLE.makushita, 60);
  const special = candidate(5000, result(RANKS[level], 5, { special: true }));
  const list = next([...candidates.slice(0, level + 1), special, ...candidates.slice(level + 1)]);
  const like = next(withResult(candidates, level, result(RANKS[level], 5)));
  const [now, then] = [ranksOf(list).get(5000), ranksOf(like).get(level)];
  assert.ok(now && then && now.title === TITLE.makushita && Math.abs(now.number - then.number) <= 1);
  assert.equal(list.places.filter((place) => place.rank.title === TITLE.makushita).length, 120);
});

test("the same luck gives the same list, and other luck settles close calls differently", () => {
  const candidates = invented(8);
  assert.deepEqual(next(candidates, [], 4), next(candidates, [], 4));
  const lists = new Set(SEEDS.map((seed) => JSON.stringify(next(candidates, [], seed).places)));
  assert.ok(lists.size > 1);
});
