// Settles a tie for a division's title (Opponents.4).

import type { Luck } from "../world/luck.ts";
import type { Playoff } from "../world/types.ts";

/** Holds a bout and returns the winner's id. Day 16 means a playoff. */
export type Fight = (east: number, west: number, day: number) => number;

const PLAYOFF_DAY = 16;

/**
 * The tied pair off, with one sitting out if the number is odd, until 1 or 3 are left. Whoever
 * cannot fight loses by default. If neither can, the one named first among the tied goes on.
 */
export function holdPlayoff(
  division: number,
  tied: readonly number[],
  fight: Fight,
  luck: Luck,
  canFight: (id: number) => boolean = () => true,
): Playoff {
  const bouts: Playoff["bouts"] = [];
  const winnerOf = (east: number, west: number): number => {
    const able = [east, west].filter(canFight);
    const higher = tied.indexOf(east) < tied.indexOf(west) ? east : west;
    const winner = able.length === 2 ? fight(east, west, PLAYOFF_DAY) : (able[0] ?? higher);
    bouts.push({ east, west, winner, byDefault: able.length < 2 });
    return winner;
  };
  let left = luck.shuffled(tied);
  while (left.length > 1) {
    if (left.length === 3) {
      left = [lastOfThree(left, winnerOf)];
      continue;
    }
    const through = left.slice(left.length - (left.length % 2));
    for (let i = 0; i + 1 < left.length; i += 2) through.push(winnerOf(left[i], left[i + 1]));
    left = luck.shuffled(through);
  }
  return { division, tied: [...tied], bouts, champion: left[0] };
}

/** The winner stays on against the one who waited, until someone wins two in a row. */
function lastOfThree(three: readonly number[], winnerOf: (a: number, b: number) => number): number {
  let [stays, other, waits] = three;
  for (let before = -1; ; ) {
    const winner = winnerOf(stays, other);
    if (winner === before) return winner;
    [stays, other, waits] = [winner, waits, winner === stays ? other : stays];
    before = winner;
  }
}
