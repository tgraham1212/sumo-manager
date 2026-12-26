// What the judges look at when they pair wrestlers.

import type { Rank } from "../world/types.ts";

/** What the judges know about a wrestler when they make the card. */
export interface Fighter {
  id: number;
  stable: number;
  rank: Rank;
  place: number; // on the ranking list, from 0
  wins: number;
  losses: number;
  met: ReadonlySet<number>; // everyone fought so far in this tournament
}

/** Stablemates never meet, and no pair meets twice (Opponents.1). */
export const mayMeet = (a: Fighter, b: Fighter): boolean =>
  a.stable !== b.stable && !a.met.has(b.id);
