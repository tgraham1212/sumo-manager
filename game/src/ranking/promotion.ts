// The chances of becoming ozeki or yokozuna (Calc 3 and 4).

import { division, TITLE, type Result } from "../world/types.ts";
import type { Settings } from "../world/settings.ts";

/** More wins than losses, where an absence counts as a loss. */
export const isWinning = (result: Result): boolean =>
  result.wins > result.losses + result.absences;

const winsIn = (run: readonly Result[]) => run.reduce((sum, result) => sum + result.wins, 0);
const titlesIn = (run: readonly Result[]) =>
  run.filter((result) => result.champion && division(result.rank) === 0).length;
const isHigh = (result: Result) =>
  result.rank.title === TITLE.sekiwake || result.rank.title === TITLE.komusubi;

/** The chance that these results, with the latest last, make someone ozeki. */
export function ozekiChance(
  results: readonly Result[],
  ozekiInPlace: number,
  settings: Settings["ranking"],
): number {
  const run = results.slice(-3);
  const last = run[2];
  if (!last || !isHigh(last) || !isWinning(last)) return 0;
  // Tournaments as ozeki, and those before a drop, do not count.
  if (run.some((result) => result.rank.title <= TITLE.ozeki)) return 0;

  const { ozekiFrom, ozekiOdds, ozekiLowerFrom, ozekiLowerOdds } = settings;
  const column = Math.max(0, Math.min(ozekiInPlace - 2, 2)); // up to 2 ozeki, 3, or more
  if (run.every(isHigh)) return fromTable(winsIn(run) - ozekiFrom, ozekiOdds.map((row) => row[column]));
  const lower = winsIn(run) - ozekiLowerFrom;
  if (lower < ozekiLowerOdds.length && titlesIn(run) === 0) return 0;
  return fromTable(lower, ozekiLowerOdds.map((row) => row[column]));
}

/** The chance that these results, with the latest last, make an ozeki yokozuna. */
export function yokozunaChance(
  results: readonly Result[],
  yokozunaInPlace: number,
  settings: Settings["ranking"],
): number {
  const run = results.slice(-2);
  if (run.length < 2 || run.some((result) => result.rank.title !== TITLE.ozeki)) return 0;
  const titles = titlesIn(run);
  if (titles !== 1) return titles === 2 ? 1 : 0;
  const { yokozunaFrom, yokozunaOdds, yokozunaOddsWhenNone } = settings;
  return fromTable(winsIn(run) - yokozunaFrom, yokozunaInPlace ? yokozunaOdds : yokozunaOddsWhenNone);
}

/** A row of a table: never before the first row, and always after the last. */
const fromTable = (row: number, odds: readonly number[]) => (row < 0 ? 0 : (odds[row] ?? 1));
