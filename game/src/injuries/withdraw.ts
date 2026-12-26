// When a yokozuna or an ozeki withdraws by choice (Calc 18). They are not hurt, or not badly.

import type { Settings } from "../world/settings.ts";
import { type Rank, TITLE } from "../world/types.ts";

type Rules = Settings["withdrawing"];

const LOSING = 8; // losses that make a losing record of 15 days

/** What the choice looks at, after a bout. */
export interface Standing {
  rank: Rank;
  danger: boolean; // an ozeki whose next losing record costs the rank
  won: boolean; // the last bout
  wins: number;
  losses: number;
}

/** The chance to sit out a whole tournament. Only a yokozuna can do so and keep the rank. */
export const chanceToSitOut = ({ title }: Rank, { yokozunaStart }: Rules): number =>
  title === TITLE.yokozuna ? yokozunaStart : 0;

/** The chance to withdraw after a bout. Nobody does after a win. */
export function chanceToWithdraw(who: Standing, settings: Rules): number {
  if (who.won) return 0;
  if (who.rank.title === TITLE.yokozuna) return yokozunaChance(who, settings);
  if (who.rank.title === TITLE.ozeki) return ozekiChance(who, settings);
  return 0;
}

/** A yokozuna cannot lose the rank and is expected to contend, so one who cannot goes. */
function yokozunaChance({ wins, losses }: Standing, settings: Rules): number {
  if (losses >= LOSING - 1) return settings.yokozunaLost;
  if (losses >= 2 && losses >= wins) return settings.yokozunaBehind;
  return losses >= settings.yokozunaLosses ? settings.yokozunaLosing : 0;
}

/** An ozeki in danger fights on until a winning record is out of reach. A safe one goes sooner. */
function ozekiChance({ danger, wins, losses }: Standing, settings: Rules): number {
  if (losses >= LOSING) return settings.ozekiLost;
  return !danger && losses > wins && losses >= settings.ozekiLosses ? settings.ozekiBehind : 0;
}
