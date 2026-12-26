// Plans the lower four divisions for one window of days: who goes up to juryo, who meets whom, on
// which day, and who fights an eighth bout (rules 2, 3, 7 and 8 of ticket #27).

import { DAYS as LAST_DAY } from "../world/calendar.ts";
import type { Luck } from "../world/luck.ts";
import type { Settings } from "../world/settings.ts";
import { division, isAway, isSalaried, TITLE, type Spell } from "../world/types.ts";
import { mayMeet, type Fighter } from "./fighter.ts";
import { lowerCard } from "./lower.ts";
import { TESTS_START } from "./top.ts";

/** In the lower four divisions everyone fights once in each window. An odd number changes that for one. */
export const WINDOWS = [[1, 2], [3, 4], [5, 6], [7, 8], [9, 10], [11, 12], [13, 14, 15]] as const;

/** Makushita wrestlers down to this number are called up to juryo. */
const CALLED_UP = 5;

export interface LowerFighter extends Fighter {
  visits: number; // bouts in juryo so far
  eighth: boolean; // has fought, or will fight, an eighth bout
  ahead: boolean; // has fought the bout of the next window already, and rests in it
  away: Spell | null; // the latest spell of absence
  owes: boolean; // has dropped out, and loses the next bout on the card by default
}

/**
 * Whether someone is on the card for a day, as far as is known by now. The card for the next bout
 * is out before anyone knows that a wrestler has dropped out.
 */
export const isOnCard = ({ rank, away, owes }: LowerFighter, day: number): boolean =>
  !away || !isAway(away, day) || (owes && (!isSalaried(rank) || day === away.from + 1));

export interface PlannedBout {
  day: number;
  pair: [LowerFighter, LowerFighter];
  extraFor?: LowerFighter | undefined;
}
/** A makushita wrestler who fights in juryo, either as this window's bout or as an eighth. */
export interface Visit {
  day: number;
  one: LowerFighter;
  eighth: boolean;
}
export interface Plan {
  bouts: PlannedBout[];
  visitors: Visit[];
}

/** Given everyone, it leaves out the absent. It marks the visits, eighth bouts and rests it hands out. */
export function planWindow(
  days: readonly number[],
  salaried: readonly LowerFighter[],
  lower: readonly LowerFighter[],
  tuning: Settings["opponents"],
  luck: Luck,
): Plan {
  const isLast = days.at(-1) === LAST_DAY;
  const pool = new Set(lower.filter((one) => !one.ahead && isOnCard(one, days[0])));
  for (const one of lower) one.ahead = false;
  const visitors: Visit[] = [];
  const call = (day: number, one: LowerFighter, eighth = false) => {
    one.visits++;
    visitors.push({ day, one, eighth });
    if (eighth) one.eighth = true;
    else pool.delete(one);
  };

  let filler: LowerFighter | undefined;
  for (const day of days) {
    const present = salaried.filter((one) => isOnCard(one, day));
    const juryo = present.filter((one) => division(one.rank) === 1);
    const able = visitorsFor(juryo, pool);
    if (day >= TESTS_START && luck.chance(tuning.tests[day - TESTS_START])) {
      const ready = able.filter((one) => one.rank.number <= CALLED_UP && one.wins >= one.losses);
      if (ready.length >= 2 && juryo.filter((one) => one.wins < one.losses).length >= 2) {
        for (const one of ready.slice(0, 2)) call(day, one);
      }
    }
    if (present.length % 2 === 0) continue;
    const free = able.filter((one) => pool.has(one));
    if (free.length === 0) throw new Error(`Nobody can fill the gap in juryo on day ${day}`);
    // On the last day, an even number below juryo means that whoever fills in has a bout already.
    // It becomes an eighth one, for the wrestler near the top with the fewest wins.
    if (day === LAST_DAY && pool.size % 2 === 0) {
      filler = eighthFor(free);
    }
    if (filler) call(day, filler, true);
    else call(day, free[0]);
  }

  const { pairs, alone } = lowerCard([...pool]);
  const bouts: PlannedBout[] = pairs.map((pair, index) => ({
    day: pickDay(days, pair, index, tuning.lastDay, luck),
    pair,
  }));
  const early = (bout: PlannedBout) => {
    if (bout.day === days.at(-1)) bout.day--;
  };
  for (const bout of bouts) if (filler && bout.pair.includes(filler)) early(bout);
  // Someone left alone meets a wrestler who fights twice. In the last window that is an eighth bout.
  // Before it, the second bout is the next window's, so it counts like any other.
  for (const one of alone) {
    const other = secondFor(one, pool);
    const usual = bouts.find(({ pair }) => pair.includes(other))!;
    early(usual);
    bouts.push({ day: usual.day + 1, pair: [other, one], extraFor: isLast ? other : undefined });
    if (isLast) other.eighth = true;
    else other.ahead = true;
  }
  return { bouts, visitors };
}

/**
 * The cards below for the last three days are out before day 13. A drop-out on that day changes how
 * many are left in the top two divisions for day 15, so a visitor for an eighth bout is sent home,
 * or one more is called up.
 */
export function evenLastDay({ bouts, visitors }: Plan, salaried: readonly LowerFighter[]): void {
  const present = salaried.filter((one) => isOnCard(one, LAST_DAY));
  const today = visitors.filter(({ day }) => day === LAST_DAY);
  if ((present.length + today.length) % 2 === 0) return;
  const extra = today.find(({ eighth }) => eighth);
  if (extra) {
    visitors.splice(visitors.indexOf(extra), 1);
    return;
  }
  const done = bouts.filter(({ day }) => day < LAST_DAY).flatMap(({ pair }) => pair);
  const juryo = present.filter((one) => division(one.rank) === 1);
  const one = eighthFor(visitorsFor(juryo, new Set(done.filter((each) => isOnCard(each, LAST_DAY)))));
  if (!one) throw new Error("Nobody can fill the gap in juryo on the last day");
  one.visits++;
  one.eighth = true;
  visitors.push({ day: LAST_DAY, one, eighth: true });
}

/** Who fights an eighth bout in juryo: one of those near the top, with the fewest wins. */
const eighthFor = (able: readonly LowerFighter[]): LowerFighter | undefined =>
  able
    .filter((one) => !one.eighth)
    .slice(0, 2 * CALLED_UP)
    .sort((a, b) => a.wins - b.wins || a.place - b.place)[0];

/** Those who can go up to juryo, best choice first: near the top, with the fewest visits so far. */
function visitorsFor(juryo: readonly Fighter[], pool: ReadonlySet<LowerFighter>): LowerFighter[] {
  const far = (one: LowerFighter) => Number(one.rank.number > CALLED_UP);
  return [...pool]
    .filter(({ rank, owes }) => rank.title === TITLE.makushita && !owes)
    .filter((one) => juryo.some((other) => mayMeet(one, other)))
    .sort((a, b) => far(a) - far(b) || a.visits - b.visits || a.place - b.place);
}

/** The day of a bout. Real ones follow the record only in the last window. */
function pickDay(
  days: readonly number[],
  [one]: readonly LowerFighter[],
  index: number,
  lastDay: number,
  luck: Luck,
): number {
  if (days[0] === 1) return days[index % 2];
  const either = days[luck.below(2)];
  if (days.length === 2) return either;
  if (one.wins === 0 || one.losses === 0) return days[0];
  return one.wins !== one.losses && luck.chance(lastDay) ? days[2] : either;
}

/** Who fights twice, to meet someone left alone: the nearest, from the lowest division. */
function secondFor(alone: LowerFighter, pool: ReadonlySet<LowerFighter>): LowerFighter {
  const able = [...pool].filter((one) => one !== alone && !one.owes && !one.eighth && !one.ahead && mayMeet(one, alone));
  if (able.length === 0) throw new Error("Nobody can fight twice");
  const gap = (one: LowerFighter) => Math.abs(one.wins - alone.wins);
  const far = (one: LowerFighter) => Math.abs(one.place - alone.place);
  able.sort((a, b) => b.rank.title - a.rank.title || gap(a) - gap(b) || far(a) - far(b));
  return able[0];
}
