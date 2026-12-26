// Says who can fight in one tournament, and remembers why the others could not. The tournament asks
// it and never knows the reasons.

import { type Entrant, type Fitness, NOT_THIS_TIME } from "../opponents/tournament.ts";
import type { Cause } from "../stories/diary.ts";
import type { DateOnly } from "../world/calendar.ts";
import type { Luck } from "../world/luck.ts";
import type { World } from "../world/state.ts";
import { isSalaried } from "../world/types.ts";
import { backOn, chanceAfterBout, chanceBefore, type Injury, nextMissed, NOBODY } from "./hurt.ts";
import { chanceToSitOut, chanceToWithdraw } from "./withdraw.ts";

const LOWER_BOUTS = 7;

export interface Health {
  fitness: Fitness;
  /** Why someone was absent, in the order it happened. */
  reasons: ReadonlyMap<number, Cause[]>;
  /** Those hurt now who do not come back in this tournament. For some it is the end (Calc 7). */
  stopped: ReadonlySet<number>;
}

/** The days are the dates of the tournament. */
export function healthIn(
  world: World,
  entrants: readonly Entrant[],
  days: readonly DateOnly[],
  chance: (system: string) => Luck,
): Health {
  const { injuries, withdrawing } = world.settings;
  const harm = chance("injuries");
  const choice = chance("withdrawing");
  const ranks = new Map(entrants.map(({ id, rank }) => [id, rank]));
  const reasons = new Map<number, Cause[]>();
  const stopped = new Set<number>();

  const because = (id: number, cause: Cause) => reasons.set(id, [...(reasons.get(id) ?? []), cause]);
  const hurt = (id: number, day: number, opponent: number): Injury => {
    const injury = { date: days[Math.max(0, day - 1)], day, opponent, misses: 0 };
    world.wrestlers[id].injury = injury;
    world.wrestlers[id].soreness = injuries.soreness;
    because(id, byInjury(injury));
    return injury;
  };

  const fitness: Fitness = {
    firstDay(id) {
      const who = world.wrestlers[id];
      const rank = ranks.get(id)!;
      if (who.injury && who.injury.misses > 0) {
        who.injury.misses--;
        because(id, byInjury(who.injury));
        return NOT_THIS_TIME;
      }
      who.injury = null;
      if (harm.chance(chanceBefore(who.proneness, rank, injuries))) {
        hurt(id, 0, NOBODY).misses = nextMissed(harm, injuries);
        stopped.add(id);
        return NOT_THIS_TIME;
      }
      if (choice.chance(chanceToSitOut(rank, withdrawing))) {
        because(id, { why: "withdrew", day: 0, wins: 0, losses: 0 });
        return NOT_THIS_TIME;
      }
      return 1;
    },
    dropsOut({ id, opponent, day, won, wins, losses }) {
      const { danger, proneness } = world.wrestlers[id];
      const rank = ranks.get(id)!;
      const isOver = wins + losses === (isSalaried(rank) ? days.length : LOWER_BOUTS);
      if (harm.chance(chanceAfterBout(proneness, won, injuries))) {
        const injury = hurt(id, day, opponent);
        const back = backOn(day, rank, harm, injuries);
        if (back !== null) return back;
        injury.misses = nextMissed(harm, injuries);
        if (!isOver || injury.misses > 0) stopped.add(id);
        return NOT_THIS_TIME;
      }
      if (isOver || !choice.chance(chanceToWithdraw({ rank, danger, won, wins, losses }, withdrawing))) return null;
      because(id, { why: "withdrew", day, wins, losses });
      return NOT_THIS_TIME;
    },
  };
  return { fitness, reasons, stopped };
}

const byInjury = ({ date, day, opponent }: Injury): Cause => ({ why: "injury", date, day, opponent });
