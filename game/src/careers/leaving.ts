// Why and when wrestlers leave sumo (Calc 7), and the pressure on a yokozuna to retire (Calc 8).

import type { Luck } from "../world/luck.ts";
import { exp, log, onLine } from "../world/maths.ts";
import type { Settings } from "../world/settings.ts";
import type { Wrestler } from "../world/state.ts";
import { division, isSalaried, type Rank, type Result, TITLE } from "../world/types.ts";

type Rules = Settings["leaving"];

export type Reason =
  | "pressure"
  | "never settled in"
  | "lost the salary"
  | "age"
  | "far below their best"
  | "another path";

/** What the decision to leave looks at. */
export interface Thinking extends Pick<Wrestler, "will" | "pressure" | "lostSalary" | "best" | "level" | "route"> {
  age: number;
  tournaments: number; // since joining
  rank: Rank; // on the list just made
}

const TOURNAMENTS_A_YEAR = 6;
const CONTENDING = 10; // wins expected of a yokozuna

/** Why a wrestler leaves after this tournament, or null if they go on. It uses one draw. */
export function decideToLeave(who: Thinking, luck: Luck, settings: Rules): Reason | null {
  const { chance, reason } = chanceToLeave(who, settings);
  return luck.chance(chance) ? reason : null;
}

/** The chance to leave after this tournament, and what weighs most. */
export function chanceToLeave(who: Thinking, settings: Rules): { chance: number; reason: Reason } {
  const will = exp(-settings.willWeight * who.will);
  if (who.lostSalary === 1) {
    const atOnce = onLine(settings.salaryAges, settings.salaryAtOnce, who.age);
    return { chance: Math.min(1, will * atOnce), reason: "lost the salary" };
  }
  const { yearly, reason } = usualChance(who, settings);
  const usual = eachTournament(Math.min(0.95, will * yearly));
  if (who.rank.title !== TITLE.yokozuna) return { chance: usual, reason };

  // A yokozuna grows old like anyone else, and the pressure comes on top.
  const pressure = Math.min(1, will * pressureChance(who.pressure, settings));
  return { chance: 1 - (1 - usual) * (1 - pressure), reason: pressure > usual ? "pressure" : reason };
}

/** The chance in a year for someone with an average will, and what weighs most. */
function usualChance(who: Thinking, settings: Rules): { yearly: number; reason: Reason } {
  const fall = who.best - who.level;
  const usual =
    onLine(settings.ages, settings.byDivision[Math.min(4, division(who.rank))], who.age) *
    onLine(settings.falls, settings.fallTimes, fall);
  const isNew = who.tournaments <= TOURNAMENTS_A_YEAR;
  const options: { yearly: number; reason: Reason }[] = [
    { yearly: usual, reason: who.age >= 32 ? "age" : fall >= 20 ? "far below their best" : "another path" },
    { yearly: isNew ? settings.firstYear[who.route] : 0, reason: "never settled in" },
    {
      yearly: who.lostSalary > 1 && who.lostSalary <= TOURNAMENTS_A_YEAR
        ? onLine(settings.salaryAges, settings.salaryLater, who.age)
        : 0,
      reason: "lost the salary",
    },
  ];
  return options.reduce((most, next) => (next.yearly > most.yearly ? next : most));
}

/** The chance after each tournament that adds up to this chance in a year. */
const eachTournament = (yearly: number): number =>
  1 - exp(log(1 - yearly) / TOURNAMENTS_A_YEAR);

/** Steps of pressure on a yokozuna after a tournament. Fewer than ten wins always adds one. */
export function nextPressure(
  pressure: number,
  result: Pick<Result, "wins" | "champion">,
  settings: Rules,
): number {
  if (result.champion) return 0;
  if (result.wins < CONTENDING) return Math.floor(pressure) + 1;
  return Math.max(0, pressure - settings.pressureEased);
}

/** The chance that an average yokozuna gives in to the pressure. It has no upper limit but 1. */
export function pressureChance(pressure: number, settings: Rules): number {
  const { pressureSteps, pressureMore } = settings;
  if (pressure < 1) return 0;
  const last = pressureSteps.length;
  const more = Math.max(0, pressure - last) * pressureMore;
  return Math.min(1, pressureSteps[Math.min(last, Math.floor(pressure)) - 1] + more);
}

/** Tournaments since a salary was lost: 1 for the list that took it, 0 if none is missing. */
export function nextLostSalary(before: number, old: Rank | null, now: Rank): number {
  if (isSalaried(now)) return 0;
  if (old && isSalaried(old)) return 1;
  return before > 0 ? before + 1 : 0;
}
