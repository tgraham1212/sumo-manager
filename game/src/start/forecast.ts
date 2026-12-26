// How far a forecast is from what really happened (Calc 21). The game starts many worlds from the
// same real list, and the forecast for each wrestler is the middle of the places they reach.

import type { Settings } from "../world/settings.ts";
import { usualLevel } from "./estimate.ts";

/** A place on a ranking list, counted from 0 at the top, or null for someone not on it. */
export type PlaceOrNot = number | null;

/** The misses are averages in points of level, over those who are really still on the list. */
export interface Miss {
  wrestlers: number; // compared
  stayed: number; // of them, still on the real list
  leftReally: number; // the share no longer on it
  leftInGame: number;
  nobodyMoves: number; // the miss if everyone keeps their place
  game: number; // the miss of the middle place of all worlds
  oneWorld: number; // the usual miss of a single world
}

/**
 * Compares where the wrestlers of the first list really ended with where they ended in each world.
 * Their number on the first list is their place in each of these lists, and `isWanted` picks some.
 */
export function compareForecast(
  real: readonly PlaceOrNot[],
  worlds: readonly (readonly PlaceOrNot[])[],
  isWanted: (start: number) => boolean,
  scale: Settings["estimate"],
): Miss {
  const wanted = real.map((_, start) => start).filter(isWanted);
  const staying = wanted.flatMap((start) => (real[start] === null ? [] : [{ start, end: real[start] }]));
  const miss = (place: number, end: number) => Math.abs(usualLevel(place, scale) - usualLevel(end, scale));
  const left = (places: readonly PlaceOrNot[]) => mean(wanted.map((start) => (places[start] === null ? 1 : 0)));
  return {
    wrestlers: wanted.length,
    stayed: staying.length,
    leftReally: left(real),
    leftInGame: mean(worlds.map(left)),
    nobodyMoves: mean(staying.map(({ start, end }) => miss(start, end))),
    game: mean(staying.map(({ start, end }) => miss(middle(worlds.flatMap((places) => places[start] ?? [])) ?? start, end))),
    oneWorld: mean(
      worlds.map((places) => mean(staying.flatMap(({ start, end }) => (places[start] === null ? [] : [miss(places[start], end)])))),
    ),
  };
}

/** The middle one of some places, or halfway between the middle two. It is null if there are none. */
function middle(places: readonly number[]): number | null {
  if (places.length === 0) return null;
  const sorted = [...places].sort((a, b) => a - b);
  const half = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
}

const mean = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
