// Holds one tournament: 15 days of bouts, then a playoff for each title that is tied.

import { DAYS as LAST_DAY } from "../world/calendar.ts";
import type { Luck } from "../world/luck.ts";
import type { Settings } from "../world/settings.ts";
import { DIVISIONS, division, isSalaried, NOBODY_WON } from "../world/types.ts";
import type { Bout, Playoff, Rank, Spell } from "../world/types.ts";
import type { Fighter } from "./fighter.ts";
import { holdPlayoff, type Fight } from "./playoff.ts";
import { knownDay, topCard } from "./top.ts";
import { evenLastDay, isOnCard, planWindow, WINDOWS, type LowerFighter } from "./window.ts";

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
  /** Every spell of absence, in the order they began. */
  spells: Spell[];
}

/** What a wrestler did in a bout, and their record with it. */
export interface Fought {
  id: number;
  opponent: number;
  day: number;
  won: boolean;
  wins: number;
  losses: number;
}

/** Who can fight. A tournament only asks, and never knows why someone cannot. */
export interface Fitness {
  /** The first day on which they can fight: 1, or later for someone who misses the start. */
  firstDay(id: number): number;
  /**
   * Asked for both wrestlers after each bout that was fought, with their records so far. If they
   * drop out now, it gives the day from which they can fight again, and otherwise null.
   */
  dropsOut(bout: Fought): number | null;
}

/** The day on which someone is fit again who misses the rest of the tournament. */
export const NOT_THIS_TIME = LAST_DAY + 1;

export const EVERYONE_FIT: Fitness = { firstDay: () => 1, dropsOut: () => null };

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
  fitness: Fitness = EVERYONE_FIT,
): Outcome {
  const everyone = entrants.map(({ id, stable, rank }, place): Contestant => ({
    id, stable, rank, place, wins: 0, losses: 0, met: new Set(), visits: 0, eighth: false, ahead: false,
    away: null, owes: false, after: [{ wins: 0, losses: 0 }], extra: "",
  }));
  const byId = new Map(everyone.map((one) => [one.id, one]));
  const salaried = everyone.filter(({ rank }) => isSalaried(rank));
  const lower = everyone.filter(({ rank }) => !isSalaried(rank));
  const bouts: Bout[] = [];
  const playoffs: Playoff[] = [];
  const champions = new Set<number>();
  const spells: Spell[] = [];

  const leave = (one: Contestant, from: number, back: number) => {
    one.away = { id: one.id, from, back };
    one.owes = from > 0;
    spells.push(one.away);
  };
  for (const one of everyone) {
    const first = fitness.firstDay(one.id);
    if (first > 1) leave(one, 0, first);
  }

  const hold = (day: number, east: Contestant, west: Contestant, extraFor?: Fighter) => {
    const able = [east, west].filter(({ owes }) => !owes);
    const byDefault = able.length < 2;
    const winner = byDefault ? (able[0]?.id ?? NOBODY_WON) : fight(east.id, west.id, day);
    bouts.push({ day, east: east.id, west: west.id, winner, extraFor: extraFor?.id ?? -1, byDefault });
    east.met.add(west.id);
    west.met.add(east.id);
    for (const one of [east, west]) {
      const won = one.id === winner;
      if (one === extraFor) one.extra = won ? "won" : "lost";
      else if (won) one.wins++;
      else one.losses++;
      if (one.owes) {
        one.owes = false;
        one.away!.back = Math.max(one.away!.back, day + 1); // nobody is back before that bout
      }
      if (byDefault) continue;
      const { id, wins, losses } = one;
      const opponent = one === east ? west.id : east.id;
      const back = fitness.dropsOut({ id, opponent, day, won, wins, losses });
      if (back !== null) leave(one, day, back);
    }
  };
  // The playoffs are on the evening of the last day.
  const canFight = (id: number) => (byId.get(id)!.away?.back ?? 0) <= LAST_DAY;
  const settle = (level: number) => {
    const own = everyone.filter(({ rank }) => division(rank) === level);
    const most = Math.max(...own.map(({ wins }) => wins));
    const tied = own.filter(({ wins }) => wins === most).map(({ id }) => id);
    if (tied.length > 1) playoffs.push(holdPlayoff(level, tied, fight, luck, canFight));
    if (tied.length > 0) champions.add(tied.length > 1 ? playoffs.at(-1)!.champion : tied[0]);
  };

  for (const days of WINDOWS) {
    const plan = planWindow(days, salaried, lower, settings, luck);
    for (const day of days) {
      if (day === LAST_DAY) evenLastDay(plan, salaried);
      const visitors = plan.visitors.filter((visit) => visit.day === day);
      const above = salaried.filter((one) => isOnCard(one, day));
      const present = [...above, ...visitors.map(({ one }) => byId.get(one.id)!)];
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
  return { bouts, playoffs, tallies: new Map(tallies), spells };
}

/** A wrestler as the judges know them when they make a card, maybe before the last results. */
const asKnown = (one: Contestant, day: number): Fighter => ({
  ...one,
  ...one.after[knownDay(day, division(one.rank))],
});
