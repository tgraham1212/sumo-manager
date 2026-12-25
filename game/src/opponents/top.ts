// Makes one day's card for the top two divisions, by giving every possible pair a cost and
// choosing the pairs with the lowest total (rules 4 to 8 of ticket #27).

import type { Luck } from "../world/luck.ts";
import type { Settings } from "../world/settings.ts";
import { sqrt } from "../world/maths.ts";
import { division, TITLE } from "../world/types.ts";
import { mayMeet, type Fighter } from "./fighter.ts";
import { pairUp } from "./matching.ts";

type Tuning = Settings["opponents"];

/** From this day, results count as well as rank. */
export const RECORDS_COUNT = 10;
/** From this day, makushita wrestlers can be tested against juryo wrestlers who are losing. */
export const TESTS_START = 13;
/** From this day, someone from lower down who is close to the lead meets the highest ranks. */
const CHASE_STARTS = 12;
/** Far more than any other cost, so that divisions meet only when they must. */
const CROSSING = 1000;
const LAST_DAY = 15;

/** The last day whose results the judges know when they make a day's card. */
export const knownDay = (day: number, level: number): number =>
  Math.max(0, day - (day < (level === 0 ? 14 : 12) && day > 2 ? 2 : 1));

/** What the cost of a pair depends on, besides the two wrestlers. */
interface Today {
  day: number;
  lead: number; // the most wins in the top division
  toMeet: Map<Fighter, number>; // how many yokozuna and ozeki each of them still has to meet
  tuning: Tuning;
}

/** Pairs everyone in the list, which needs an even number. Without luck it takes the best card. */
export function topCard(
  day: number,
  present: readonly Fighter[],
  tuning: Tuning,
  luck?: Luck,
): [Fighter, Fighter][] {
  const order = [...present].sort((a, b) => a.place - b.place);
  const pairs = day === 1 ? openingPairs(order) : [];
  const set = new Set(pairs.flat());
  const rest = order.filter((one) => !set.has(one));
  const highest = rest.filter(isHighest);
  const today: Today = {
    day,
    lead: Math.max(...rest.filter((one) => division(one.rank) === 0).map((one) => one.wins)),
    toMeet: new Map(
      highest.map((one) => [one, highest.filter((x) => x !== one && mayMeet(one, x)).length]),
    ),
    tuning,
  };
  const spread = day < RECORDS_COUNT ? tuning.chance.early : tuning.chance.late;
  const partner = pairUp(rest.length, (a, b) => {
    const [high, low] = [rest[a], rest[b]];
    // Two visitors from makushita are here for juryo wrestlers, not for each other.
    if (!mayMeet(high, low) || division(high.rank) > 1) return Infinity;
    return pairCost(today, high, low, b - a) + (luck ? spread * luck.normal() : 0);
  });
  partner.forEach((b, a) => {
    if (b > a) pairs.push([rest[a], rest[b]]);
  });
  return pairs;
}

const isHighest = ({ rank }: Fighter): boolean => rank.title <= TITLE.ozeki;

/**
 * Day 1 of the top ranks is nearly fixed. Each yokozuna, or the highest ozeki if there is none,
 * meets a komusubi, the lowest first. The others take the highest maegashira in order.
 */
function openingPairs(order: readonly Fighter[]): [Fighter, Fighter][] {
  const above = order.filter(({ rank }) => rank.title < TITLE.maegashira);
  const yokozuna = above.filter(({ rank }) => rank.title === TITLE.yokozuna);
  const leaders = yokozuna.length > 0 ? yokozuna : above.slice(0, 1);
  const komusubi = above.filter(({ rank }) => rank.title === TITLE.komusubi).reverse();
  const maegashira = order.filter(({ rank }) => rank.title === TITLE.maegashira);
  const pairs: [Fighter, Fighter][] = [];
  const taken = new Set<Fighter>();
  const meet = (one: Fighter, others: readonly Fighter[]) => {
    const other = others.find((each) => each !== one && !taken.has(each) && mayMeet(one, each));
    if (!other || taken.has(one)) return;
    pairs.push([one, other]);
    taken.add(one).add(other);
  };
  for (const one of leaders) meet(one, komusubi);
  for (const one of above) meet(one, maegashira);
  return pairs;
}

/** How little the judges want a pair today. The first is the higher on the ranking list. */
function pairCost(today: Today, high: Fighter, low: Fighter, places: number): number {
  const { day, tuning } = today;
  const level = division(high.rank);
  const levels = division(low.rank) - level;
  if (levels > 0) return crossingCost(today, high, low, levels, places);

  const gap = Math.abs(high.wins - low.wins);
  const record = day < RECORDS_COUNT ? 0 : tuning.winWeight[level][day - RECORDS_COUNT] * gap;
  if (high.rank.title < TITLE.maegashira) return highCost(today, high, low, places, record);

  const even = day === LAST_DAY && [high, low].every((one) => one.wins === 7 && one.losses === 7);
  const near = day < RECORDS_COUNT ? tuning.near.early : tuning.near.late;
  return (places * places) / near + record - (even ? tuning.sevenAll[level] : 0);
}

/** A bout of a yokozuna, ozeki, sekiwake or komusubi, each of which has its usual day. */
function highCost(
  { day, lead, toMeet, tuning }: Today,
  high: Fighter,
  low: Fighter,
  places: number,
  record: number,
): number {
  const column = low.rank.title < TITLE.maegashira ? low.rank.title : 3 + low.rank.number;
  const due: number | undefined = tuning.dueDays[high.rank.title][column - high.rank.title];
  if (due !== undefined) {
    const early = due - day;
    const wait = early > 0 ? tuning.due.early * early * sqrt(early) : tuning.due.late * early;
    const left = Math.max(toMeet.get(high) ?? 0, toMeet.get(low) ?? 0);
    const now = isHighest(low) && left > LAST_DAY - day;
    const both = low.rank.title === TITLE.yokozuna ? 2 : 1; // two yokozuna always meet
    return tuning.due.base + wait + record - (now ? both * tuning.due.lastChance : 0);
  }
  // Not a usual bout, unless someone from lower down is close to the lead near the end.
  const chases = isHighest(high) && day >= CHASE_STARTS;
  const chase = (chases && tuning.contender[day < 14 ? 0 : 1][lead - low.wins]) || 0;
  return tuning.notDue.base + tuning.notDue.place * places + record - chase;
}

/** A bout between divisions, which mostly happens only to fix an odd number. */
function crossingCost(
  { day, tuning: { crossing } }: Today,
  high: Fighter,
  low: Fighter,
  levels: number,
  places: number,
): number {
  // Near the end, a visitor who is winning meets someone who is losing.
  const records = high.wins - high.losses - low.wins + low.losses;
  const test = day < RECORDS_COUNT ? 0 : crossing.win * records;
  return CROSSING * levels * levels + crossing.place * places + test;
}
