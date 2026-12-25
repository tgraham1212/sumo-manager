// Who passes whom. Close calls in the top two divisions are settled by a table of chances (Calc 5).

import { isSalaried, TITLE, type Rank } from "../world/types.ts";
import type { Luck } from "../world/luck.ts";
import type { Settings } from "../world/settings.ts";
import type { Passes } from "./fill.ts";
import { isTied, type Standing } from "./points.ts";

/**
 * The chance that the lower of two wrestlers passes the higher one.
 *
 * The table has a column for each half rank, from 4 ranks closer together than two ranks for each
 * extra win, to 4 ranks further apart. It has three rows where both have a winning record, three
 * where both have a losing one, and three where only the lower one has a winning one. Of each three,
 * the second is for the highest maegashira against someone below them, and the third for the top
 * division against someone from juryo. These are harder to pass.
 */
export function chanceToPass(
  upper: Standing,
  lower: Standing,
  settings: Settings["ranking"],
): number {
  const inTable = isSalaried(lower.old);
  if (!inTable && lower.score >= upper.score) return 0;
  if (isTied(upper, lower)) return lower.champion ? 1 : 0;
  if (!inTable) return 1;
  if (lower.wins <= upper.wins) return 0;

  const highest = ({ title, number }: Rank) =>
    title < TITLE.maegashira || (title === TITLE.maegashira && number <= settings.graceRanks);
  const records = upper.winning ? 0 : lower.winning ? 2 : 1;
  let part = highest(upper.old) && !highest(lower.old) ? 1 : 0;
  if (upper.old.title <= TITLE.maegashira && lower.old.title === TITLE.juryo) part = 2;

  const row = settings.closeCalls[3 * records + part];
  const middle = (row.length - 1) / 2;
  const further = lower.place - upper.place - settings.placesPerWin * (lower.wins - upper.wins);
  return row[Math.max(0, Math.min(Math.round(middle + further), row.length - 1))];
}

/** Settles each pair once. Without luck, the likelier side wins. */
export function closeCalls(settings: Settings["ranking"], luck?: Luck): Passes {
  const settled = new Map<string, boolean>();
  return (upper, lower) => {
    const chance = chanceToPass(upper, lower, settings);
    if (!luck || chance === 0 || chance === 1) return chance > 0.5;
    const pair = `${upper.id}/${lower.id}`;
    const passes = settled.get(pair) ?? luck.chance(chance);
    settled.set(pair, passes);
    return passes;
  };
}
