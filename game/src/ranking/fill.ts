// Fills the places of the next list from the top, one after another.

import type { Settings } from "../world/settings.ts";
import { compareRanks, isSalaried, TITLE, type Rank } from "../world/types.ts";
import type { Standing } from "./points.ts";

/** Whether the lower of two wrestlers passes the higher one. */
export type Passes = (upper: Standing, lower: Standing) => boolean;

/** Whoever comes first among those who may, from standings in the order of the old list. */
export function first<T extends Standing>(
  some: readonly T[],
  passes: Passes,
  may: (one: T) => boolean,
): T | undefined {
  // Those with the same record keep their order, so only the first of each record can win.
  const seen = new Set<number>();
  let best: T | undefined;
  for (const one of some) {
    if (seen.has(one.record) || !may(one)) continue;
    seen.add(one.record);
    if (!best || passes(best, one)) best = one;
  }
  return best;
}

/** A wrestler who waits for a rank, and the first and last of the open ranks that suit the record. */
interface Waiting extends Standing {
  from: number;
  until: number;
}

/**
 * Gives each rank to one of the standings, which are in the order of the old list.
 * A winning record never lowers a rank. A losing one never raises it while anyone else is left.
 * Nobody from below the top division goes above one maegashira rank, nobody from below one makushita
 * rank wins a salary, and nobody jumps over a whole division, unless nobody else is left.
 */
export function fill(
  ranks: readonly Rank[],
  some: readonly Standing[],
  passes: Passes,
  { highestNewMaegashira, lowestNewJuryo }: Settings["ranking"],
): Standing[] {
  const ceiling = ranks.findIndex((rank) => rank.number >= highestNewMaegashira);
  const unpaid = Math.max(0, ranks.findIndex((rank) => !isSalaried(rank)));
  /** The first rank with this title or a lower one, or the end of the list if there is none. */
  const firstOf = (title: number) => {
    const at = ranks.findIndex((rank) => rank.title >= title);
    return at < 0 ? ranks.length : at;
  };
  const highest = ({ title, number }: Rank): number => {
    if (title <= TITLE.maegashira) return 0;
    if (title >= TITLE.jonidan) return firstOf(title - 1);
    return title <= TITLE.juryo || (title === TITLE.makushita && number <= lowestNewJuryo) ? ceiling : unpaid;
  };
  let same = 0; // the first of these ranks that is not above the old one
  const waiting = some.map((one): Waiting => {
    while (same < ranks.length && compareRanks(ranks[same], one.old) < 0) same++;
    if (!one.winning) return { ...one, from: same, until: Infinity };
    const from = highest(one.old);
    const isOpen = same < ranks.length && compareRanks(ranks[same], one.old) === 0;
    return { ...one, from, until: isOpen ? same : same - 1 };
  });
  const winners = waiting.filter((one) => one.winning);
  // Only the front one of each record can be next. The others queue behind.
  const queues = new Map<number, Waiting[]>();
  const fronts: Waiting[] = [];
  for (const one of waiting) {
    const queue = queues.get(one.record);
    if (queue) queue.push(one);
    else fronts.push(one);
    if (!queue) queues.set(one.record, []);
  }

  return ranks.map((_, at) => {
    const urgent = urgentRank(winners, at);
    const best =
      first(fronts, passes, (one) => (urgent < 0 ? one.from <= at : one.until <= urgent)) ??
      first(fronts, passes, () => true);
    if (!best) throw new Error("There are more ranks than wrestlers");
    const behind = queues.get(best.record)?.shift();
    fronts.splice(fronts.indexOf(best), 1, ...(behind ? [behind] : []));
    fronts.sort((a, b) => a.place - b.place);
    if (best.winning) winners.splice(winners.indexOf(best), 1);
    return best;
  });
}

/** A rank that so many winners need, that one of them must be placed now. Below zero if there is none. */
function urgentRank(winners: readonly Waiting[], at: number): number {
  const index = winners.findIndex(({ until }, before) => before >= until - at);
  return index < 0 ? -1 : winners[index].until;
}
