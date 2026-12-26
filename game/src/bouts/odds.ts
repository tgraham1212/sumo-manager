// Who wins a bout. In this version only two levels, the form of the day and luck decide.

import { exp, sqrt, within } from "../world/maths.ts";
import type { Luck } from "../world/luck.ts";
import type { Settings } from "../world/settings.ts";

type Odds = Settings["bouts"];

/** A fighter's strength: how good they are, and how much better or worse they are for now. */
export interface Strength {
  level: number;
  form: number;
}

/** The chance that the first wrestler beats the second (Calc 1). */
export function chanceToWin(one: Strength, other: Strength, settings: Odds): number {
  const gap = one.level + limited(one, settings) - other.level - limited(other, settings);
  return 1 / (1 + exp(-settings.pointWeight * gap));
}

/** Form for the next tournament. It drifts back towards 0, and wanders by luck (Calc 2). */
export function nextForm(form: number, steadiness: number, luck: Luck, settings: Odds): number {
  const spread = settings.formSpread * (1 - settings.steadinessWeight * steadiness);
  const kept = settings.formKept;
  const drifted = kept * form + spread * sqrt(1 - kept * kept) * luck.normal();
  return within(-settings.formLimit, drifted, settings.formLimit);
}

const limited = ({ form }: Strength, { formLimit }: Odds): number =>
  within(-formLimit, form, formLimit);
