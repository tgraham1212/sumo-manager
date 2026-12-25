// What place each record deserves on the next list (Calc 5).
//
// Places are counted from the first maegashira place, which is 0, down through every division.
// Two places make one rank: east and west.

import { onLine } from "../world/maths.ts";
import { division, isSalaried, TITLE, type Rank } from "../world/types.ts";
import type { Settings } from "../world/settings.ts";
import { last, type Candidate } from "./list.ts";
import { isWinning } from "./promotion.ts";

/** A wrestler on the way to the next list. */
export interface Standing {
  id: number;
  old: Rank;
  place: number;
  wins: number;
  winning: boolean;
  champion: boolean;
  record: number; // the same for everyone with these wins in this division, except its champion
  score: number; // the place that this record deserves: the lowest number comes first
}

/** The standing of everyone, in the same order. */
export function standings(some: readonly Candidate[], settings: Settings["ranking"]): Standing[] {
  const startOf = starts(some.map((one) => last(one).rank), settings.sizes);
  const all = some.map((one): Standing => {
    const result = last(one);
    const { rank, champion } = result;
    const place =
      rank.title < TITLE.maegashira
        ? 2 * (rank.title - TITLE.maegashira) + rank.side
        : startOf[division(rank)] + inTitle(rank);
    // An eighth bout that is won helps a little. One that is lost changes nothing.
    const wins = result.wins + (result.extra === "won" && result.wins < 7 ? settings.extraWin : 0);
    const gain = isSalaried(rank)
      ? settings.placesPerWin * (wins - 7.5)
      : lowerGain(wins, place - startOf[2], settings);
    return {
      id: one.id,
      old: rank,
      place,
      wins,
      winning: isWinning(result),
      champion,
      record: 100 * division(rank) + wins + (champion ? 0.5 : 0),
      score: place - gain,
    };
  });
  // A champion stands above everyone who was tied with them.
  for (const one of all.filter(({ champion }) => champion)) {
    const tied = all.filter((other) => isTied(one, other));
    one.score = Math.min(...tied.map(({ score }) => score)) - 0.5;
  }
  return all;
}

/** Whether two wrestlers have the same wins in the same division. */
export const isTied = (a: Standing, b: Standing): boolean =>
  a.wins === b.wins && division(a.old) === division(b.old);

const inTitle = (rank: Rank) => 2 * (rank.number - 1) + rank.side;

/** The place where maegashira and each lower division began on the old list. */
function starts(old: readonly Rank[], sizes: readonly number[]): number[] {
  // The number of maegashira and of jonidan changes, so the lowest one of each shows it.
  const length = (title: number) =>
    old.reduce((most, rank) => (rank.title === title ? Math.max(most, inTitle(rank) + 1) : most), 0);
  let start = 0;
  return [0, length(TITLE.maegashira), ...sizes.slice(1), length(TITLE.jonidan)].map(
    (size) => (start += size),
  );
}

/** The places gained by some wins in the lower divisions, from a place counted from the first of makushita. */
function lowerGain(wins: number, place: number, settings: Settings["ranking"]): number {
  const ranks = (count: number) => onLine(settings.lowerPlaces, settings.lowerMoves[count], place);
  const whole = Math.floor(wins);
  const part = wins - whole;
  return 2 * (part ? ranks(whole) * (1 - part) + ranks(whole + 1) * part : ranks(whole));
}
