// The other hidden numbers of real wrestlers that their record says something about: the best level so
// far, how easily they are hurt, whether they still are, and what an injury still costs them (Calc 20).
// Everything else hidden is drawn as for anyone.

import { healed, LONG, nextMissed } from "../injuries/hurt.ts";
import type { Luck } from "../world/luck.ts";
import { exp, onLine, sqrt, within } from "../world/maths.ts";
import type { Settings } from "../world/settings.ts";
import { HIGHEST_LEVEL } from "../world/state.ts";
import { compareRanks, isSalaried, type Rank, type Result, TITLE } from "../world/types.ts";
import { usualLevel } from "./estimate.ts";

type Rules = Settings["injuries"];

/** The best level so far, from the best rank ever held and the level now. */
export function bestLevel(level: number, ranks: readonly Rank[], { estimate, ranking }: Settings): number {
  const best = [...ranks].sort(compareRanks)[0];
  const below = usualLevel(usualPlace(best, ranking), estimate) - level;
  return within(level, level + onLine(estimate.belowBest, estimate.bestAbove, below), HIGHEST_LEVEL);
}

/** The place of a rank on a ranking list of the usual size, counted from 0 at the top. */
function usualPlace({ title, number, side }: Rank, { sizes, usualJonidan }: Settings["ranking"]): number {
  const place = 2 * (number - 1) + side;
  if (title <= TITLE.maegashira) return 2 * title + place; // two of each rank above
  return [...sizes, usualJonidan].slice(0, title - TITLE.maegashira).reduce((sum, size) => sum + size, place);
}

/**
 * A proneness to injury that fits the record. The number of absences is compared with the number
 * expected of someone average, and the fewer results there are, the closer the draw stays to anyone's.
 */
export function pronenessFrom(results: readonly Result[], luck: Luck, settings: Rules): number {
  const { afterLoss, afterWin, before, pronenessSpread } = settings;
  let expected = 0;
  let absences = 0;
  results.forEach((result, index) => {
    const { rank, wins, losses } = result;
    if (rank.title <= TITLE.ozeki) return; // they also withdraw by choice (Calc 18)
    expected += before[isSalaried(rank) ? 0 : 1] + wins * afterWin + losses * afterLoss;
    const goesOn = isWhole(result) && (results[index - 1]?.absences ?? 0) > 0; // the same injury
    if (result.absences > 0 && !goesOn) absences++;
  });
  // The likeliest value of its logarithm, and how sure that is.
  const certainty = 1 / (pronenessSpread * pronenessSpread);
  const usual = (-pronenessSpread * pronenessSpread) / 2; // the average is 1 (Calc 16)
  let likeliest = usual;
  for (let i = 0; i < 20; i++) {
    const [pull, sure] = [absences - expected * exp(likeliest), certainty + expected * exp(likeliest)];
    likeliest += (pull - certainty * (likeliest - usual)) / sure;
  }
  return exp(likeliest + luck.normal() / sqrt(certainty + expected * exp(likeliest)));
}

const isWhole = ({ wins, losses, absences }: Result): boolean => absences > 0 && wins + losses === 0;

/**
 * How many whole tournaments someone still misses who was absent at the end of the last one: what is
 * left of an absence that has lasted this long (Calc 17). For everyone else it is 0.
 */
export function stillHurt(results: readonly Result[], isBack: boolean, luck: Luck, settings: Rules): number {
  if (isBack || (results.at(-1)?.absences ?? 0) === 0) return 0;
  let whole = 0;
  while (whole < results.length && isWhole(results[results.length - 1 - whole])) whole++;
  // Someone hurt before a tournament misses that one first, and then those that the rule counts.
  const startedWhole = (results.at(-1 - whole)?.absences ?? 0) === 0;
  const missed = startedWhole ? whole - 1 : whole;
  const [shortest, longest] = LONG;
  if (missed >= shortest) return missed >= longest ? 0 : luck.below(longest - missed + 1);
  const possible = settings.missed.map((weight, count) => (count < missed ? 0 : weight));
  return nextMissed(luck, { ...settings, missed: possible }) - missed;
}

/** The weakness that the absences on the record have left (Calc 17). */
export const sorenessAfter = (results: readonly Result[], settings: Rules): number =>
  results.reduce((soreness, { absences }) => (absences > 0 ? settings.soreness : healed(soreness, settings)), 0);
