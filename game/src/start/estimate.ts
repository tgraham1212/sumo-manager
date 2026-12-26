// The hidden level of real wrestlers, read from their bouts of the last two years (Calc 19). It uses
// the game's own rules for odds, form and growth, so a real wrestler and a generated one with the
// same results are equally strong. The answer is a level and how unsure it is.

import { chanceToWin } from "../bouts/odds.ts";
import { growthRate } from "../careers/growth.ts";
import { ABROAD } from "../careers/recruits.ts";
import { TOURNAMENTS_A_YEAR } from "../world/calendar.ts";
import { onLine, sqrt } from "../world/maths.ts";
import type { Settings } from "../world/settings.ts";
import { compareRanks } from "../world/types.ts";
import { type RealPerson, type RealResult, type StartFile, toRank } from "./file.ts";
import { countOf, type Month, tournamentsFrom } from "./months.ts";

export interface Estimate {
  level: number;
  spread: number; // about two in three true levels are no further away than this
}

/** What is believed about one person. The variance is the spread times itself. */
interface Belief {
  level: number;
  variance: number;
}

/** The usual level at a place on the ranking list, counted from 0 at the top. */
export const usualLevel = (place: number, { places, levels }: Settings["estimate"]): number => onLine(places, levels, place);

/** An estimate for each wrestler on the list, in the order of the file. */
export function estimateLevels(file: StartFile, settings: Settings): Estimate[] {
  const people: RealPerson[] = [...file.wrestlers, ...file.others];
  const beliefs: (Belief | undefined)[] = people.map(() => undefined);
  file.bouts.forEach(({ month, won }, index) => {
    listOf(month, people).forEach((person, place) => (beliefs[person] ??= firstBelief(people[person], place, month, file, settings)));
    learn(beliefs, won, settings.bouts);
    for (const passed of tournamentsFrom(month, file.bouts[index + 1]?.month ?? file.month)) {
      beliefs.forEach((belief, person) => belief && grow(belief, people[person], passed, settings));
    }
  });
  return file.wrestlers.map((who, place) => {
    const { level, variance } = beliefs[place] ?? firstBelief(who, place, file.month, file, settings);
    return { level, spread: sqrt(variance) };
  });
}

/**
 * What to think of someone on the first list that is read. A newcomer's first place says next to
 * nothing, so they count as a recruit of the game who came the same way (Calc 9) and has trained since.
 */
function firstBelief(who: RealPerson, place: number, month: Month, { notHeld }: StartFile, settings: Settings): Belief {
  const { estimate, recruits } = settings;
  const passed = tournamentsFrom(who.joined, month);
  const isNew = passed.filter((one) => !notHeld.includes(one)).length === 1;
  if (!isNew) return { level: usualLevel(place, estimate), variance: estimate.firstSpread * estimate.firstSpread };
  const route = routeOf(who, recruits);
  const belief = { level: recruits.levels[route], variance: recruits.levelSpreads[route] * recruits.levelSpreads[route] };
  for (const one of passed) grow(belief, who, one, settings);
  return belief;
}

/** Everyone on the ranking list of a month, from the top. */
function listOf(month: Month, people: readonly RealPerson[]): number[] {
  const list = people.flatMap(({ results }, person) => {
    const result = results.findLast((one) => one.month === month);
    return result ? [{ person, result }] : [];
  });
  return list.sort((a, b) => order(a.result, b.result)).map(({ person }) => person);
}

const order = (a: RealResult, b: RealResult): number =>
  compareRanks(toRank(a.rank), toRank(b.rank)) || Number(a.special ?? false) - Number(b.special ?? false);

const STEP = 0.7; // everyone moves at once, so a whole step would go too far
const CLOSE = 0.001; // points of level

/** Moves everyone who fought in a tournament to the levels that explain its bouts best. */
function learn(beliefs: (Belief | undefined)[], won: StartFile["bouts"][0]["won"], odds: Settings["bouts"]): void {
  // Someone's strength in one tournament is their level and their form, and only bouts show it.
  const formVariance = odds.formSpread * odds.formSpread;
  const strengths = beliefs.map((belief) => belief?.level ?? 0);
  const known = beliefs.map(() => 0); // how much the bouts say about each one
  for (let largest = Infinity; largest > CLOSE; ) {
    const pull = beliefs.map(() => 0);
    known.fill(0);
    for (const [, winner, loser] of won) {
      const chance = chanceToWin({ level: strengths[winner], form: 0 }, { level: strengths[loser], form: 0 }, odds);
      pull[winner] += odds.pointWeight * (1 - chance);
      pull[loser] -= odds.pointWeight * (1 - chance);
      const said = odds.pointWeight * odds.pointWeight * chance * (1 - chance);
      known[winner] += said;
      known[loser] += said;
    }
    largest = 0;
    beliefs.forEach((belief, person) => {
      if (!belief) return;
      const held = 1 / (belief.variance + formVariance);
      const step = (STEP * (pull[person] - held * (strengths[person] - belief.level))) / (known[person] + held);
      strengths[person] += step;
      largest = Math.max(largest, Math.abs(step));
    });
  }
  beliefs.forEach((belief, person) => {
    if (!belief) return;
    // The surprise is shared between level and form, in proportion to how unsure each was.
    const before = belief.variance + formVariance;
    const share = belief.variance / before;
    belief.level += share * (strengths[person] - belief.level);
    belief.variance -= share * share * (before - 1 / (1 / before + known[person]));
  });
}

/** The usual growth after the tournament of a month, until the next one, and the luck in it (Calc 6). */
function grow(belief: Belief, who: RealPerson, month: Month, { growth, recruits }: Settings): void {
  const age = (countOf(month) - countOf(who.born)) / 12;
  const years = (countOf(month) - countOf(who.joined)) / 12;
  const usual = { timing: 0, speed: 1, route: routeOf(who, recruits) };
  const luck = onLine(growth.luckAges, growth.luckPoints, age);
  belief.level += growthRate(usual, age, years, growth) / TOURNAMENTS_A_YEAR;
  belief.variance += (luck * luck) / TOURNAMENTS_A_YEAR;
}

/** The way into sumo that is usual at this age. The results do not say which school someone came from. */
export function routeOf(who: RealPerson & { abroad?: boolean }, { ages }: Settings["recruits"]): number {
  if (who.abroad) return ABROAD;
  const age = (countOf(who.joined) - countOf(who.born)) / 12;
  const distances = ages.slice(0, ABROAD).map((usual) => Math.abs(age - usual));
  return distances.indexOf(Math.min(...distances));
}
