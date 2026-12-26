// Pairs the lower four divisions for one window of days (rule 1 of ticket #27).

import { mayMeet, type Fighter } from "./fighter.ts";
import { pairUp } from "./matching.ts";

/**
 * Wrestlers with the same number of wins meet, neighbours by rank first. Someone left over joins
 * the next group, at their own place by rank. One stays alone if the number is odd.
 */
export function lowerCard<One extends Fighter>(present: readonly One[]): {
  pairs: [One, One][];
  alone: One[];
} {
  const order = [...present].sort((a, b) => b.wins - a.wins || a.place - b.place);
  const partner = new Array<number>(order.length).fill(ALONE);
  let over: number[] = [];
  for (let start = 0; start < order.length; ) {
    let end = start;
    while (end < order.length && order[end].wins === order[start].wins) end++;
    const group = [...over, ...Array.from({ length: end - start }, (_, i) => start + i)];
    group.sort((a, b) => order[a].place - order[b].place);
    over = [];
    while (group.length > 0) {
      const one = group.shift()!;
      const at = group.findIndex((other) => mayMeet(order[one], order[other]));
      if (at < 0) {
        over.push(one);
        continue;
      }
      const [other] = group.splice(at, 1);
      partner[one] = other;
      partner[other] = one;
    }
    start = end;
  }
  if (over.length > 1) repair(order, partner, over);
  return {
    pairs: partner.flatMap((b, a): [One, One][] => (b > a ? [[order[a], order[b]]] : [])),
    alone: order.filter((_, a) => partner[a] === ALONE),
  };
}

const ALONE = -1;

/**
 * The simple rule can leave some without an opponent at the very end. This pairs them again with
 * the last on the card, and with as many of those before them as it takes. It keeps the pairs it
 * can, and makes the new ones as near as it can.
 */
function repair(order: readonly Fighter[], partner: number[], over: readonly number[]): void {
  for (let size = 16; ; size *= 4) {
    const some = new Set(over);
    for (let a = Math.max(0, order.length - size); a < order.length; a++) {
      some.add(a);
      if (partner[a] !== ALONE) some.add(partner[a]);
    }
    const again = [...some].sort((a, b) => a - b);
    if (again.length % 2 === 1) again.push(ALONE); // whoever gets this one has no opponent
    try {
      const pairs = pairUp(again.length, (i, j) => {
        const [a, b] = [again[i], again[j]];
        if (b === ALONE || partner[a] === b) return 0;
        if (!mayMeet(order[a], order[b])) return Infinity;
        return 1 + Math.abs(order[a].place - order[b].place);
      });
      pairs.forEach((j, i) => {
        if (again[i] !== ALONE) partner[again[i]] = again[j];
      });
      return;
    } catch (error) {
      if (some.size === order.length) throw error;
    }
  }
}
