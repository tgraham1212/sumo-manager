// The diary: every turn in a wrestler's career, with what caused it. Entries are never removed.

import type { Reason } from "../careers/leaving.ts";
import type { Signing } from "../careers/offers.ts";
import { ageAt, type DateOnly } from "../world/calendar.ts";
import type { Wrestler } from "../world/state.ts";
import { compareRanks, division, isSalaried, type Rank, type Result, TITLE } from "../world/types.ts";

export type Turn =
  | "joined"
  | "new division" // the first time in it
  | "salary won"
  | "salary lost"
  | "new top rank" // the first time at komusubi, sekiwake, ozeki or yokozuna, or a new run to ozeki
  | "title"
  | "danger"
  | "saved" // an ozeki in danger who kept the rank
  | "dropped"
  | "restored"
  | "comment"
  | "absent" // for part of a tournament or all of it
  | "retired";

export type Cause =
  | { why: "record"; wins: number; losses: number; absences: number; rank: Rank }
  | { why: "run"; wins: number; tournaments: number; titles: number }
  | { why: "playoff"; tied: number }
  | { why: "danger" }
  | { why: "injury"; date: DateOnly; day: number; opponent: number } // see Injury
  | { why: "withdrew"; day: number; wins: number; losses: number } // by choice, after this day
  | { why: "offers"; stable: number; offers: number; reason: Signing["reason"] }
  | { why: "amateur result"; event: string; best: number }
  | { why: "voice"; who: string }
  | { why: "pressure"; steps: number }
  | { why: "leaving"; reason: Reason; tournaments: number }
  | { why: "really happened" } // joining, for a real wrestler
  | { why: "not in the record" }; // a real absence, whose reason the results do not show

export interface Entry {
  date: DateOnly;
  age: number;
  turn: Turn;
  rank: Rank | null; // the new rank, or the rank of a title
  causes: Cause[];
}

/** Writes one entry. */
export function write(
  who: Wrestler,
  date: DateOnly,
  turn: Turn,
  rank: Rank | null,
  causes: Cause[],
): void {
  who.diary.push({ date, age: ageAt(who.birth, date), turn, rank, causes });
}

/** This tournament's record, as a cause. */
export const byRecord = ({ wins, losses, absences, rank }: Result): Cause => ({
  why: "record",
  wins,
  losses,
  absences,
  rank,
});

/** The last few tournaments together, as a cause. */
export function byRun(results: readonly Result[], tournaments: number): Cause {
  const run = results.slice(-tournaments);
  return {
    why: "run",
    wins: run.reduce((sum, { wins }) => sum + wins, 0),
    tournaments: run.length,
    titles: run.filter(({ champion, rank }) => champion && division(rank) === 0).length,
  };
}

/** Writes the turns that a new place on the ranking list brings. */
export function writeMove(who: Wrestler, date: DateOnly, now: Rank): void {
  const result = who.results.at(-1);
  const causes = result ? [byRecord(result)] : [];
  const before = who.results.map(({ rank }) => rank);
  const old = before.at(-1) ?? null;
  if (!result || !old) return; // a first place on the list belongs to joining
  if (isSalaried(now) !== isSalaried(old)) {
    write(who, date, isSalaried(now) ? "salary won" : "salary lost", now, causes);
  }
  const highest = before.reduce((best, rank) => (compareRanks(rank, best) < 0 ? rank : best));
  if (division(now) < division(highest)) write(who, date, "new division", now, causes);
  // An ozeki who lost the rank and earns it again from the start gets a new entry.
  const isBack = now.title === TITLE.ozeki && old.title > now.title && who.diary.at(-1)?.turn !== "restored";
  if ((now.title < TITLE.maegashira && now.title < highest.title) || isBack) {
    const run = now.title === TITLE.ozeki ? 3 : now.title === TITLE.yokozuna ? 2 : 0;
    write(who, date, "new top rank", now, run ? [byRun(who.results, run), ...causes] : causes);
  }
}
