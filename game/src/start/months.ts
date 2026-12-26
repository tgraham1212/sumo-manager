// Months as whole numbers, such as 202701, which is how real results are filed.

import { type DateOnly, TOURNAMENTS_A_YEAR, tournamentDates } from "../world/calendar.ts";

export type Month = number;

export const yearOf = (month: Month): number => Math.floor(month / 100);

/** A month as 2027-01. */
export const monthText = (month: Month): string => `${month}`.replace(/(..)$/, "-$1");

/** Months since the year 0, for counting. */
export const countOf = (month: Month): number => 12 * yearOf(month) + (month % 100) - 1;

export const isMonth = (month: Month): boolean =>
  yearOf(month) >= 1900 && yearOf(month) < 2200 && month % 100 >= 1 && month % 100 <= 12;

/** Whether a tournament belongs in this month: the first of the year and each second one after it. */
export const isTournamentMonth = (month: Month): boolean => isMonth(month) && month % 2 === 1;

/** The months of the tournaments from one month up to, and without, another. */
export function tournamentsFrom(month: Month, end: Month): Month[] {
  const months: Month[] = [];
  for (let next = month; next < end; next += next % 100 === 2 * TOURNAMENTS_A_YEAR - 1 ? 90 : 2) months.push(next);
  return months;
}

/** The 15 days of the tournament of a month. */
export const daysOf = (month: Month): DateOnly[] => tournamentDates(yearOf(month))[((month % 100) - 1) / 2];
