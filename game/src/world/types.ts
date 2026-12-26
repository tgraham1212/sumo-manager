// The people, lists and results that the systems hand to each other.

import type { Birth, DateOnly } from "./calendar.ts";

/** Ranks from the highest to the lowest. The last six are divisions, the first four are not. */
export const TITLE = {
  yokozuna: 0,
  ozeki: 1,
  sekiwake: 2,
  komusubi: 3,
  maegashira: 4,
  juryo: 5,
  makushita: 6,
  sandanme: 7,
  jonidan: 8,
  jonokuchi: 9,
} as const;
export const TITLE_NAMES = Object.keys(TITLE);

/** The six divisions: 0 is the top one, which holds the first five titles. */
export const DIVISIONS = 6;
export const DIVISION_NAMES = [
  "the top division",
  "juryo",
  "makushita",
  "sandanme",
  "jonidan",
  "jonokuchi",
];

export interface Rank {
  title: number; // one of TITLE
  number: number; // from 1
  side: number; // 0 east, which is the higher, or 1 west
}

export const division = (rank: Rank): number => Math.max(0, rank.title - TITLE.maegashira);
export const isSalaried = (rank: Rank): boolean => rank.title <= TITLE.juryo;
/** Below zero if the first rank is higher. */
export const compareRanks = (a: Rank, b: Rank): number =>
  a.title - b.title || a.number - b.number || a.side - b.side;
export const rankText = (rank: Rank): string =>
  `${TITLE_NAMES[rank.title]} ${rank.number} ${rank.side ? "west" : "east"}`;

/** One place on a ranking list. */
export interface Place {
  id: number; // the wrestler
  rank: Rank;
  special: boolean; // an extra place for a special entrant, level with this rank
}

/** One wrestler's result in one tournament. An absence is not a loss here (Ranking.7). */
export interface Result {
  date: DateOnly; // the first day of the tournament
  rank: Rank;
  special: boolean;
  wins: number;
  losses: number;
  absences: number;
  extra: "" | "won" | "lost"; // an eighth bout in the lower divisions, outside the 3 numbers above
  champion: boolean; // of the division
  playoff: boolean; // took part in a playoff for the division's title
}

export interface Bout {
  day: number; // 1 to 15
  east: number;
  west: number;
  winner: number; // or NOBODY_WON
  extraFor: number; // the wrestler for whom this is an eighth bout, or -1
  byDefault: boolean; // nobody fought, because the loser had dropped out
}

/** The winner of a bout for which both had dropped out. */
export const NOBODY_WON = -1;

/** Days on which someone cannot fight: those after `from`, and before `back`. */
export interface Spell {
  id: number;
  from: number; // the day of the last bout before it, or 0 if they missed the start
  back: number; // the first day on which they are fit again
}
export const isAway = ({ from, back }: Spell, day: number): boolean => from < day && day < back;

export interface Playoff {
  division: number;
  tied: number[];
  bouts: { east: number; west: number; winner: number; byDefault: boolean }[];
  champion: number;
}

export type { Birth, DateOnly };
