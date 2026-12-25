// Plans the lower four divisions for one window of days: who goes up to juryo, who meets whom, on
// which day, and who fights an eighth bout (rules 2, 3, 7 and 8 of ticket #27).

import { DAYS as LAST_DAY } from "../world/calendar.ts";
import type { Luck } from "../world/luck.ts";
import type { Settings } from "../world/settings.ts";
import { division, TITLE } from "../world/types.ts";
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
}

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

/** The wrestlers given are those who are fit. It marks the visits, eighth bouts and rests it hands out. */
export function planWindow(
  days: readonly number[],
  salaried: readonly Fighter[],
  lower: readonly LowerFighter[],
  tuning: Settings["opponents"],
  luck: Luck,
): Plan {
  const juryo = salaried.filter((one) => division(one.rank) === 1);
  const isShort = salaried.length % 2 === 1;
  const isLast = days.at(-1) === LAST_DAY;
  const pool = new Set(lower.filter((one) => !one.ahead));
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
    const able = visitorsFor(juryo, pool);
    if (day >= TESTS_START && luck.chance(tuning.tests[day - TESTS_START])) {
      const ready = able.filter((one) => one.rank.number <= CALLED_UP && one.wins >= one.losses);
      if (ready.length >= 2 && juryo.filter((one) => one.wins < one.losses).length >= 2) {
        for (const one of ready.slice(0, 2)) call(day, one);
      }
    }
    if (!isShort) continue;
    const free = able.filter((one) => pool.has(one));
    if (free.length === 0) throw new Error(`Nobody can fill the gap in juryo on day ${day}`);
    // On the last day, an even number below juryo means that whoever fills in has a bout already.
    // It becomes an eighth one, for the wrestler near the top with the fewest wins.
    if (day === LAST_DAY && pool.size % 2 === 0) {
      const near = free.filter((one) => !one.eighth).slice(0, 2 * CALLED_UP);
      filler = near.sort((a, b) => a.wins - b.wins || a.place - b.place).at(0);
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

/** Those who can go up to juryo, best choice first: near the top, with the fewest visits so far. */
function visitorsFor(juryo: readonly Fighter[], pool: ReadonlySet<LowerFighter>): LowerFighter[] {
  const far = (one: LowerFighter) => Number(one.rank.number > CALLED_UP);
  return [...pool]
    .filter(({ rank }) => rank.title === TITLE.makushita)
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
  const able = [...pool].filter((one) => one !== alone && !one.eighth && !one.ahead && mayMeet(one, alone));
  if (able.length === 0) throw new Error("Nobody can fight twice");
  const gap = (one: LowerFighter) => Math.abs(one.wins - alone.wins);
  const far = (one: LowerFighter) => Math.abs(one.place - alone.place);
  able.sort((a, b) => b.rank.title - a.rank.title || gap(a) - gap(b) || far(a) - far(b));
  return able[0];
}
