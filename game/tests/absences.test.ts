import assert from "node:assert/strict";
import { test } from "node:test";
import { chanceToSitOut, chanceToWithdraw } from "../src/injuries/withdraw.ts";
import {
  type Entrant,
  type Fitness,
  holdTournament,
  NOT_THIS_TIME,
  type Outcome,
} from "../src/opponents/tournament.ts";
import { WINDOWS } from "../src/opponents/window.ts";
import { luck } from "../src/world/luck.ts";
import { type Bout, division, isSalaried, NOBODY_WON, type Spell, TITLE } from "../src/world/types.ts";
import { countAbsences } from "./absence-counts.ts";
import { entrants, settings } from "./help.ts";

const { opponents } = settings();
const SIZES = [42, 28, 120, 178, 204, 50];

/** Out after this many bouts, or from the start if that is 0, and fit again on the day `back`. */
interface Hurt {
  id: number;
  bouts: number;
  back?: number;
}
const byHand = (hurt: readonly Hurt[]): Fitness => ({
  firstDay: (id) => {
    const found = hurt.find((one) => one.id === id && one.bouts === 0);
    return found ? (found.back ?? NOT_THIS_TIME) : 1;
  },
  dropsOut: ({ id, wins, losses }) => {
    const found = hurt.find((one) => one.id === id && one.bouts > 0 && one.bouts === wins + losses);
    return found ? (found.back ?? NOT_THIS_TIME) : null;
  },
});

/** Plays a tournament in which the higher of the two wins 60% of the time. */
function play(list: readonly Entrant[], seed: number, fitness: Fitness, always: readonly number[] = []): Outcome {
  const place = new Map(list.map(({ id }, index) => [id, index]));
  const random = luck(seed, "test bouts", 0);
  const fight = (east: number, west: number) => {
    const eastWins = random.chance(place.get(east)! < place.get(west)! ? 0.6 : 0.4);
    if (always.includes(east) !== always.includes(west)) return always.includes(east) ? east : west;
    return eastWins ? east : west;
  };
  return holdTournament(list, fight, luck(seed, "opponents", 0), opponents, fitness);
}

const boutsOf = ({ bouts }: Outcome, id: number): Bout[] =>
  bouts.filter(({ east, west }) => east === id || west === id);
const recordOf = ({ tallies }: Outcome, id: number): string => {
  const { wins, losses, absences } = tallies.get(id)!;
  return `${wins + losses} bouts, ${absences} absences`;
};
const isAway = (spells: readonly Spell[], id: number, day: number): boolean =>
  spells.some((spell) => spell.id === id && spell.from < day && day < spell.back);

/** Fails unless everyone who is fit has an opponent, and nobody else does but for one default loss. */
function checkCards(list: readonly Entrant[], outcome: Outcome, say: string): void {
  const stable = new Map(list.map((one) => [one.id, one.stable]));
  const salaried = new Set(list.filter(({ rank }) => isSalaried(rank)).map(({ id }) => id));
  const pairs = new Set<string>();
  const days = new Map(list.map(({ id }) => [id, new Set<number>()]));
  const defaults = new Map<number, number>();
  for (const { day, east, west, winner, extraFor, byDefault } of outcome.bouts) {
    assert.notEqual(stable.get(east), stable.get(west), `${say}: stablemates`);
    const pair = [east, west].sort((a, b) => a - b).join();
    assert.ok(!pairs.has(pair), `${say}: ${pair} meet twice`);
    pairs.add(pair);
    for (const id of [east, west]) {
      assert.ok(!days.get(id)!.has(day), `${say}: ${id} fights twice on day ${day}`);
      days.get(id)!.add(day);
      const away = isAway(outcome.spells, id, day);
      if (!byDefault) assert.ok(!away, `${say}: ${id} is absent and fights on day ${day}`);
      else if (id === winner) assert.ok(!away, `${say}: ${id} is absent and wins on day ${day}`);
      else assert.ok(away, `${say}: ${id} is fit and loses by default on day ${day}`);
      // Nobody already hurt is called up. An eighth bout may have been on the card before.
      const isCalledUp = !salaried.has(id) && salaried.has(id === east ? west : east);
      if (away && isCalledUp) assert.equal(extraFor, id, `${say}: ${id} is hurt and called up on day ${day}`);
      if (byDefault && id !== winner) defaults.set(id, (defaults.get(id) ?? 0) + 1);
    }
  }
  for (const { id, rank } of list) {
    const own = outcome.spells.filter((spell) => spell.id === id);
    if (isSalaried(rank)) {
      for (let day = 1; day <= 15; day++) {
        const isIdle = !days.get(id)!.has(day);
        assert.ok(!isIdle || isAway(own, id, day), `${say}: ${id} is fit and waits on day ${day}`);
      }
      assert.equal(defaults.get(id) ?? 0, own.filter(({ from }) => from > 0 && from < 15).length, `${say}: ${id}`);
    } else {
      const missed = WINDOWS.filter((window) => window.some((day) => isAway(own, id, day))).length;
      assert.ok(outcome.tallies.get(id)!.absences <= missed, `${say}: ${id} is fit and has too few bouts`);
      assert.ok((defaults.get(id) ?? 0) <= own.filter(({ from }) => from > 0).length, `${say}: ${id}`);
    }
  }
}

test("dropping out costs one bout by default", () => {
  const list = entrants(SIZES, 1);
  const { id } = list[20]!; // a maegashira, hurt on day 5
  const outcome = play(list, 1, byHand([{ id, bouts: 5 }]));
  const own = boutsOf(outcome, id);
  assert.deepEqual(own.map(({ day }) => day), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(own.map(({ byDefault }) => byDefault), [false, false, false, false, false, true]);
  assert.notEqual(own[5]!.winner, id);
  assert.equal(recordOf(outcome, id), "6 bouts, 9 absences");
  assert.equal(outcome.bouts.filter(({ byDefault }) => byDefault).length, 1);
  assert.deepEqual(outcome.spells, [{ id, from: 5, back: NOT_THIS_TIME }]);
});

test("below the salary line it is the next of seven bouts", () => {
  const list = entrants(SIZES, 1);
  for (const place of [71, 150, 260, 400, 600]) {
    const { id } = list[place]!;
    const outcome = play(list, 1, byHand([{ id, bouts: 3 }]));
    const own = boutsOf(outcome, id);
    assert.deepEqual(own.map(({ byDefault }) => byDefault), [false, false, false, true], `place ${place}`);
    assert.notEqual(own[3]!.winner, id);
    assert.equal(recordOf(outcome, id), "4 bouts, 3 absences");
  }
});

test("withdrawing before the first cards costs no bout", () => {
  const list = entrants(SIZES, 1);
  const [high, low] = [list[4]!.id, list[300]!.id];
  const outcome = play(list, 1, byHand([{ id: high, bouts: 0 }, { id: low, bouts: 0 }]));
  assert.equal(recordOf(outcome, high), "0 bouts, 15 absences");
  assert.equal(recordOf(outcome, low), "0 bouts, 7 absences");
  assert.ok(outcome.bouts.every(({ byDefault }) => !byDefault));
  checkCards(list, outcome, "two out");
});

test("someone who is fit again is back on the card", () => {
  const list = entrants(SIZES, 1);
  const [high, late, low] = [list[20]!.id, list[31]!.id, list[300]!.id];
  const hurt = [
    { id: high, bouts: 4, back: 8 },
    { id: late, bouts: 0, back: 4 },
    { id: low, bouts: 2, back: 9 },
  ];
  const outcome = play(list, 1, byHand(hurt));
  assert.deepEqual(boutsOf(outcome, high).map(({ day }) => day), [1, 2, 3, 4, 5, 8, 9, 10, 11, 12, 13, 14, 15]);
  assert.equal(recordOf(outcome, high), "13 bouts, 2 absences");
  assert.equal(recordOf(outcome, late), "12 bouts, 3 absences");
  // Two bouts, one lost by default on day 5 or 6, none on days 7 and 8, and then the last three.
  assert.equal(recordOf(outcome, low), "6 bouts, 1 absences");
  checkCards(list, outcome, "three come back");
});

test("nobody waits for an opponent who is absent", () => {
  // Far more drop-outs than in real sumo, from every division, with some who return.
  let [spells, eighths] = [0, 0];
  for (const sizes of [SIZES, [42, 28, 121, 178, 204, 49], [41, 28, 118, 160, 170, 41], [42, 27, 117, 150, 171, 39]]) {
    for (let seed = 1; seed <= 12; seed++) {
      const list = entrants(sizes, seed);
      const random = luck(seed, "test health", 0);
      const outcome = play(list, seed, {
        firstDay: () => (random.chance(0.06) ? 2 + random.below(20) : 1),
        dropsOut: ({ day }) => (random.chance(0.025) ? day + 1 + random.below(15) : null),
      });
      checkCards(list, outcome, `${sizes}, seed ${seed}`);
      spells += outcome.spells.length;
      eighths += outcome.bouts.filter(({ extraFor }) => extraFor >= 0).length;
    }
  }
  assert.ok(spells > 3000 && eighths > 0, `${spells} spells, ${eighths} eighth bouts`);
});

test("a drop-out on any day leaves an opponent for everyone", () => {
  for (const sizes of [SIZES, [41, 28, 120, 160, 170, 42]]) {
    const list = entrants(sizes, 2);
    for (const place of [0, 30, 60]) {
      for (let bouts = 1; bouts <= 15; bouts++) {
        const { id } = list[place]!;
        const outcome = play(list, 2, byHand([{ id, bouts }]));
        const say = `${sizes}: place ${place} hurt on day ${bouts}`;
        checkCards(list, outcome, say);
        assert.equal(recordOf(outcome, id), `${Math.min(15, bouts + 1)} bouts, ${Math.max(0, 14 - bouts)} absences`, say);
        // The cards for days 13 to 15 below are out by day 13, so only an eighth bout can help on day 15.
        const visits = outcome.bouts.filter(({ day, extraFor }) => day === 15 && extraFor >= 0);
        const above = visits.filter(({ east }) => isSalaried(list.find((one) => one.id === east)!.rank));
        if (bouts === 13) assert.equal(above.length, sizes[0]! % 2 === 0 ? 1 : 0, say);
      }
    }
  }
});

test("two who drop out on the same day and should have met both lose", () => {
  const list = entrants(SIZES, 3);
  const top = new Set(list.slice(0, 42).map(({ id }) => id));
  const { east, west } = play(list, 3, byHand([])).bouts.find(({ day, east, west }) => day === 6 && top.has(east) && top.has(west))!;
  const hurt = [east, west].map((id) => ({ id, bouts: 5 }));
  const outcome = play(list, 3, byHand(hurt));
  const bout = outcome.bouts.find((one) => one.east === east && one.west === west)!;
  assert.equal(bout.byDefault, true);
  assert.equal(bout.winner, NOBODY_WON);
  for (const { id, bouts } of hurt) {
    assert.equal(outcome.tallies.get(id)!.wins + outcome.tallies.get(id)!.losses, bouts + 1);
  }
  checkCards(list, outcome, "both out");
});

test("someone tied who cannot fight loses the playoff by default", () => {
  // Two of the third division win every bout, and the better one is hurt in the last of them.
  const list = entrants(SIZES, 4);
  const [one, two] = list.filter(({ rank }) => division(rank) === 2) as [Entrant, Entrant];
  two.stable = one.stable; // so that they cannot meet before the playoff
  const always = [one.id, two.id];
  const outcome = play(list, 4, byHand([{ id: one.id, bouts: 7 }]), always);
  const playoff = outcome.playoffs.find(({ division }) => division === 2)!;
  assert.deepEqual([...playoff.tied].sort(), [...always].sort());
  assert.equal(playoff.champion, two.id);
  assert.deepEqual(playoff.bouts.map(({ byDefault }) => byDefault), [true]);
  assert.equal(recordOf(outcome, one.id), "7 bouts, 0 absences");
  // If neither can fight, the higher on the list is the champion.
  const neither = play(list, 4, byHand(always.map((id) => ({ id, bouts: 7 }))), always);
  assert.equal(neither.playoffs.find(({ division }) => division === 2)!.champion, one.id);
});

// From here on in whole worlds, where wrestlers are hurt and withdraw by themselves.
const { withdrawing } = settings();
const counts = await countAbsences();
const between = (name: string, low: number, high: number) => {
  const share = counts.share(name);
  assert.ok(share >= low && share <= high, `${name}: ${share} of ${counts.of(name)}, not ${low} to ${high}`);
};
const standing = (title: number, wins: number, losses: number, danger = false) =>
  ({ rank: { title, number: 1, side: 0 }, danger, won: false, wins, losses });

test("a yokozuna misses days as often as real ones", () => {
  assert.ok(counts.of("yokozuna") > 1000);
  between("yokozuna", 0.2, 0.4);
  assert.ok(counts.share("yokozuna") > 2 * counts.share("top division"), "more often than others");
});

test("a losing yokozuna withdraws", () => {
  assert.ok(counts.of("losing yokozuna") > 20, `${counts.of("losing yokozuna")}`);
  between("losing yokozuna", 0.5, 1);
  const chance = (wins: number, losses: number) => chanceToWithdraw(standing(TITLE.yokozuna, wins, losses), withdrawing);
  assert.equal(chance(9, 1), 0, "one loss is not enough");
  assert.equal(chance(0, 1), 0, "not even on the first day");
  assert.ok(chance(2, 3) > chance(7, 4) && chance(7, 4) > 0);
  assert.equal(chance(6, 7), 1, "nobody waits for the eighth loss");
  assert.equal(chanceToWithdraw({ ...standing(TITLE.yokozuna, 3, 4), won: true }, withdrawing), 0, "and not after a win");
});

test("an ozeki in danger fights on", () => {
  const chance = (wins: number, losses: number, danger: boolean) =>
    chanceToWithdraw(standing(TITLE.ozeki, wins, losses, danger), withdrawing);
  for (let losses = 0; losses < 8; losses++) assert.equal(chance(5, losses, true), 0, `${losses} losses`);
  assert.ok(chance(5, 8, true) > 0, "until a winning record is out of reach");
  assert.ok(counts.of("ozeki in danger quits too soon") > 10, "some withdraw after that");
  between("ozeki in danger quits too soon", 0, 0);
});

test("an ozeki who is safe often withdraws", () => {
  assert.ok(counts.of("losing ozeki") > 200, `${counts.of("losing ozeki")}`);
  between("losing ozeki", 0.5, 0.75);
});

test("nobody else withdraws by choice", () => {
  for (const title of [TITLE.sekiwake, TITLE.maegashira, TITLE.juryo, TITLE.jonidan]) {
    assert.equal(chanceToWithdraw(standing(title, 0, 8), withdrawing), 0);
    assert.equal(chanceToSitOut({ title, number: 1, side: 0 }, withdrawing), 0);
  }
  assert.ok(chanceToSitOut({ title: TITLE.yokozuna, number: 1, side: 0 }, withdrawing) > 0);
});
