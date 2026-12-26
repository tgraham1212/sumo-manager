// How often wrestlers are hurt (Calc 16), and how long it keeps them out and weakens them (Calc 17).
// The kinds of injury and the body areas of ticket #31 come later, and change only this folder.

import type { Strength } from "../bouts/odds.ts";
import type { DateOnly } from "../world/calendar.ts";
import type { Luck } from "../world/luck.ts";
import { exp } from "../world/maths.ts";
import type { Settings } from "../world/settings.ts";
import type { Wrestler } from "../world/state.ts";
import { isSalaried, type Rank, TITLE } from "../world/types.ts";

type Rules = Settings["injuries"];

export interface Injury {
  date: DateOnly;
  day: number; // of the tournament, or 0 if it happened before one
  opponent: number; // in the bout after which it happened, or NOBODY
  misses: number; // whole tournaments still to miss
}
export const NOBODY = -1;

/** A hidden proneness to injury, for life. It is 1 on average, and a few have far more. */
export function bornProneness(luck: Luck, { pronenessSpread: spread }: Rules): number {
  return exp(spread * luck.normal() - (spread * spread) / 2);
}

/** The chance that a bout just fought hurts someone. */
export const chanceAfterBout = (proneness: number, won: boolean, { afterWin, afterLoss }: Rules): number =>
  Math.min(1, proneness * (won ? afterWin : afterLoss));

/** The chance to be hurt between two tournaments, badly enough to miss the next. */
export const chanceBefore = (proneness: number, rank: Rank, { before }: Rules): number =>
  Math.min(1, proneness * before[isSalaried(rank) ? 0 : 1]);

/** The day from which someone just hurt fights again in the same tournament, or null. */
export function backOn(day: number, rank: Rank, luck: Luck, settings: Rules): number | null {
  const { returns, returnsBy, daysOut: [shortest, longest] } = settings;
  if (rank.title <= TITLE.ozeki || day > returnsBy || !luck.chance(returns)) return null;
  return day + 1 + shortest + luck.below(longest - shortest + 1);
}

export const LONG = [3, 6]; // tournaments

/** How many whole tournaments someone hurt misses after this one. */
export function nextMissed(luck: Luck, { missed }: Rules): number {
  const count = luck.weighted(missed);
  return count < LONG[0] ? count : LONG[0] + luck.below(LONG[1] - LONG[0] + 1);
}

/** How well a wrestler fights now. After an absence they are weaker for a while. */
export const strengthOf = ({ level, form, soreness }: Pick<Wrestler, "level" | "form" | "soreness">): Strength => ({
  level: level - soreness,
  form,
});

const GONE = 0.1; // points of level, too few to matter

/** The weakness left after a full tournament. */
export function healed(soreness: number, { sorenessKept }: Rules): number {
  const left = soreness * sorenessKept;
  return left < GONE ? 0 : left;
}
