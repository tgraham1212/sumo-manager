// Makes a new wrestler. Both kinds of start and the recruits use this, so a new trait or
// record is added in one place.

import { bornProneness } from "../injuries/hurt.ts";
import type { DateOnly } from "../world/calendar.ts";
import type { Luck } from "../world/luck.ts";
import { within } from "../world/maths.ts";
import type { Settings } from "../world/settings.ts";
import type { PastResult, Wrestler } from "../world/state.ts";
import { bornGrowth } from "./growth.ts";

/** What is known about someone before their hidden traits are drawn. */
export interface Newcomer {
  id: number;
  name: string;
  real: boolean;
  born: number; // the month, counted from the year 0
  route: number;
  past: PastResult[];
  joined: DateOnly;
  stable: number; // -1 until they have one
  level: number;
}

export function newWrestler(who: Newcomer, luck: Luck, { bouts, growth, injuries }: Settings): Wrestler {
  const { id, name, real, born, route, past, joined, stable, level } = who;
  return {
    id,
    name,
    real,
    birth: { year: Math.floor(born / 12), month: 1 + (born % 12) },
    route,
    past,
    joined,
    left: null,
    stable,
    level,
    best: level,
    ...bornGrowth(luck, growth),
    form: within(-bouts.formLimit, bouts.formSpread * luck.normal(), bouts.formLimit),
    steadiness: within(-2, luck.normal(), 2),
    will: within(-2, luck.normal(), 2),
    proneness: bornProneness(luck, injuries),
    injury: null,
    soreness: 0,
    danger: false,
    returning: false,
    pressure: 0,
    lostSalary: 0,
    results: [],
    diary: [],
  };
}
