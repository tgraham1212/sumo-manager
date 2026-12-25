// How a wrestler's level grows and fades (Calc 6).

import { TOURNAMENTS_A_YEAR } from "../world/calendar.ts";
import type { Luck } from "../world/luck.ts";
import { onLine, sqrt, within } from "../world/maths.ts";
import type { Settings } from "../world/settings.ts";
import { HIGHEST_LEVEL, LOWEST_LEVEL, type Wrestler } from "../world/state.ts";

/** What growth looks at. Timing is in years: a wrestler with 3 grows and fades 3 years late. */
export type Grower = Pick<Wrestler, "timing" | "speed" | "route">;

/** Points a year that a wrestler of this age gains or loses, before training and luck. */
export function growthRate(
  who: Grower,
  age: number,
  yearsInSumo: number,
  settings: Settings["growth"],
): number {
  const curve = onLine(settings.ages, settings.points, age - who.timing);
  // Those who come late, from a university or abroad, catch up in their first years.
  const left = within(0, 1 - (yearsInSumo - 1) / settings.catchUpYears, 1);
  return (curve > 0 ? curve * who.speed : curve) + settings.catchUp[who.route] * left;
}

/** A wrestler's level after the weeks until the next tournament. */
export function nextLevel(
  who: Grower & Pick<Wrestler, "level">,
  age: number,
  yearsInSumo: number,
  training: number,
  luck: Luck,
  settings: Settings["growth"],
): number {
  const spread = onLine(settings.luckAges, settings.luckPoints, age);
  const change =
    (growthRate(who, age, yearsInSumo, settings) + training) / TOURNAMENTS_A_YEAR +
    (spread * luck.normal()) / sqrt(TOURNAMENTS_A_YEAR);
  return within(LOWEST_LEVEL, who.level + change, HIGHEST_LEVEL);
}

/** The hidden timing and speed a person is born with. A few run very early or late. */
export function bornGrowth(luck: Luck, settings: Settings["growth"]): Pick<Wrestler, "timing" | "speed"> {
  const isRare = luck.chance(settings.rareTiming);
  return {
    timing: settings.timingSpread * (isRare ? settings.rareTimingTimes : 1) * luck.normal(),
    speed: Math.max(0.5, 1 + settings.speedSpread * luck.normal()),
  };
}

/** A stable's training, in points a year. It drifts, and is 0 on average. */
export function nextTraining(training: number, luck: Luck, settings: Settings["growth"]): number {
  const kept = settings.trainingKept;
  return kept * training + settings.trainingSpread * sqrt(1 - kept * kept) * luck.normal();
}
