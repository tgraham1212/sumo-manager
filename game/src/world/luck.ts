// Luck. Each system draws from a source of its own, which starts afresh each tournament.
// An extra draw in one system therefore never changes another, or a later tournament (World.3).

import { log, sqrt } from "./maths.ts";

export interface Luck {
  /** A number from 0 up to, but not including, 1. */
  next(): number;
  /** A number from the bell curve with average 0 and spread 1 (Calc 12). */
  normal(): number;
  /** A whole number from 0 up to, but not including, the limit. */
  below(limit: number): number;
  /** True with the given chance, from 0 to 1. It always uses one draw. */
  chance(chance: number): boolean;
  /** The place of one of the weights, picked in proportion to them. */
  weighted(weights: readonly number[]): number;
  /** The same things in a random order. */
  shuffled<T>(things: readonly T[]): T[];
}

/** The luck of one system in one tournament of the world with this seed. */
export function luck(seed: number, system: string, tournament: number): Luck {
  if (!Number.isSafeInteger(seed) || seed < 0) throw new Error(`A seed is a whole number: ${seed}`);
  // The four numbers of the generator's state, mixed from every part of the name.
  const name = `${seed}/${system}/${tournament}`;
  let a = mixed(name, 0x9e3779b9);
  let b = mixed(name, 0x243f6a88);
  let c = mixed(name, 0xb7e15162);
  let counter = 1;

  // The "sfc32" generator by Chris Doty-Humphrey, which is in the public domain.
  function whole(): number {
    const sum = (((a + b) | 0) + counter) | 0;
    counter = (counter + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (((c << 21) | (c >>> 11)) + sum) | 0;
    return sum >>> 0;
  }
  for (let i = 0; i < 12; i++) whole();

  const next = () => whole() / 4294967296;
  const below = (limit: number) => Math.floor(next() * limit);
  return {
    next,
    below,
    normal: () => bell((whole() + 0.5) / 4294967296),
    chance: (chance) => next() < chance,
    weighted(weights) {
      const total = weights.reduce((sum, weight) => sum + weight, 0);
      if (!(total > 0)) throw new Error("There is nothing to pick from");
      let left = next() * total;
      let last = 0;
      for (let i = 0; i < weights.length; i++) {
        if (weights[i] <= 0) continue;
        last = i;
        left -= weights[i];
        if (left < 0) return i;
      }
      return last;
    },
    shuffled(things) {
      const result = [...things];
      for (let i = result.length - 1; i > 0; i--) {
        const j = below(i + 1);
        [result[i], result[j]] = [result[j], result[i]];
      }
      return result;
    },
  };
}

/** One whole number from some text. Every letter changes all of its bits. */
export function mixed(text: string, start: number): number {
  let hash = start | 0;
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
    hash ^= hash >>> 15;
  }
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return hash ^ (hash >>> 16);
}

/** The point of the bell curve that a share of all values lies below (Calc 12). */
function bell(share: number): number {
  // Peter Acklam's approximation, right to about one part in a billion.
  const low = 0.02425;
  if (share > 1 - low) return -bell(1 - share);
  if (share < low) {
    const q = sqrt(-2 * log(share));
    return (
      (((((-7.784894002430293e-3 * q - 3.223964580411365e-1) * q - 2.400758277161838) * q -
        2.549732539343734) * q + 4.374664141464968) * q + 2.938163982698783) /
      ((((7.784695709041462e-3 * q + 3.224671290700398e-1) * q + 2.445134137142996) * q +
        3.754408661907416) * q + 1)
    );
  }
  const q = share - 0.5;
  const r = q * q;
  return (
    ((((((-3.969683028665376e1 * r + 2.209460984245205e2) * r - 2.759285104469687e2) * r +
      1.38357751867269e2) * r - 3.066479806614716e1) * r + 2.506628277459239) * q) /
    (((((-5.447609879822406e1 * r + 1.615858368580409e2) * r - 1.556989798598866e2) * r +
      6.680131188771972e1) * r - 1.328068155288572e1) * r + 1)
  );
}
