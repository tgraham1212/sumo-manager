// Holds one tournament: 15 days of bouts, then a playoff for each title that is tied.

import { DAYS as LAST_DAY } from "../world/calendar.ts";
import type { Luck } from "../world/luck.ts";
import type { Settings } from "../world/settings.ts";
import { DIVISIONS, division, isSalaried } from "../world/types.ts";
import type { Bout, Playoff, Rank } from "../world/types.ts";
import type { Fighter } from "./fighter.ts";
import { holdPlayoff, type Fight } from "./playoff.ts";
import { knownDay, topCard } from "./top.ts";
import { planWindow, WINDOWS, type LowerFighter } from "./window.ts";

export type { Fight };

export interface Entrant {
  id: number;
  stable: number;
  rank: Rank;
  special: boolean;
}
export interface Tally {
  wins: number;
  losses: number;
  absences: number;
  extra: "" | "won" | "lost";
  champion: boolean;
  playoff: boolean;
}
export interface Outcome {
  bouts: Bout[];
  playoffs: Playoff[];
  tallies: Map<number, Tally>;
}

interface Contestant extends LowerFighter {
  met: Set<number>;
  after: { wins: number; losses: number }[]; // the record after each day
  extra: Tally["extra"];
}

/** The entrants are everyone who takes part, in the order of the ranking list. */
export function holdTournament(
  entrants: readonly Entrant[],
  fight: Fight,
  luck: Luck,
  settings: Settings["opponents"],
): Outcome {
  const everyone = entrants.map(({ id, stable, rank }, place): Contestant => ({
    id, stable, rank, place, wins: 0, losses: 0, met: new Set(), visits: 0, eighth: false, ahead: false,
    after: [{ wins: 0, losses: 0 }], extra: "",
  }));
  const byId = new Map(everyone.map((one) => [one.id, one]));
  const salaried = everyone.filter(({ rank }) => isSalaried(rank));
  const lower = everyone.filter(({ rank }) => !isSalaried(rank));
  const bouts: Bout[] = [];
  const playoffs: Playoff[] = [];
  const champions = new Set<number>();

  const hold = (day: number, east: Contestant, west: Contestant, extraFor?: Fighter) => {
    const winner = fight(east.id, west.id, day);
    bouts.push({ day, east: east.id, west: west.id, winner, extraFor: extraFor?.id ?? -1 });
    east.met.add(west.id);
    west.met.add(east.id);
    for (const one of [east, west]) {
      const won = one.id === winner;
      if (one === extraFor) one.extra = won ? "won" : "lost";
      else if (won) one.wins++;
      else one.losses++;
    }
  };
  const settle = (level: number) => {
    const own = everyone.filter(({ rank }) => division(rank) === level);
    const most = Math.max(...own.map(({ wins }) => wins));
    const tied = own.filter(({ wins }) => wins === most).map(({ id }) => id);
    if (tied.length > 1) playoffs.push(holdPlayoff(level, tied, fight, luck));
    if (tied.length > 0) champions.add(tied.length > 1 ? playoffs.at(-1)!.champion : tied[0]);
  };

  for (const days of WINDOWS) {
    const plan = planWindow(days, salaried, lower, settings, luck);
    for (const day of days) {
      const visitors = plan.visitors.filter((visit) => visit.day === day);
      const present = [...salaried, ...visitors.map(({ one }) => byId.get(one.id)!)];
      const card = topCard(day, present.map((one) => asKnown(one, day)), settings, luck);
      const today = [
        ...plan.bouts.filter((bout) => bout.day === day),
        ...card.map((pair) => ({
          pair,
          extraFor: visitors.find(({ one, eighth }) => eighth && one.id === pair[1].id)?.one,
        })),
      ].map(({ pair, extraFor }) => {
        const [east, west] = pair.map(({ id }) => byId.get(id)!).sort((a, b) => a.place - b.place);
        return { east, west, extraFor };
      });
      // From the lowest to the highest. Bouts of the top division alone come last, so that the
      // playoffs of the other divisions can be held just before them.
      today.sort((a, b) => b.east.place - a.east.place);
      const onlyTop = today.filter(({ west }) => division(west.rank) === 0);
      const others = today.filter(({ west }) => division(west.rank) > 0);
      for (const { east, west, extraFor } of others) hold(day, east, west, extraFor);
      if (day === LAST_DAY) for (let level = DIVISIONS - 1; level > 0; level--) settle(level);
      for (const { east, west, extraFor } of onlyTop) hold(day, east, west, extraFor);
      if (day === LAST_DAY) settle(0);
      for (const one of everyone) one.after[day] = { wins: one.wins, losses: one.losses };
    }
  }

  const inPlayoff = new Set(playoffs.flatMap(({ tied }) => tied));
  const tallies = everyone.map(({ id, rank, wins, losses, extra }): [number, Tally] => [
    id,
    {
      wins,
      losses,
      absences: (isSalaried(rank) ? LAST_DAY : WINDOWS.length) - wins - losses,
      extra,
      champion: champions.has(id),
      playoff: inPlayoff.has(id),
    },
  ]);
  return { bouts, playoffs, tallies: new Map(tallies) };
}

/** A wrestler as the judges know them when they make a card, maybe before the last results. */
const asKnown = (one: Contestant, day: number): Fighter => ({
  ...one,
  ...one.after[knownDay(day, division(one.rank))],
});
