// Generated worlds that have run long enough to settle. Everything hidden is known in them, so they
// show how well the game reads hidden numbers from results. Each runs in a thread of its own.
//
//   node game/tests/settled.ts 16
//
// prints the usual level of each place in that many worlds, for estimate.levels in the settings.
import { isMainThread, parentPort, workerData } from "node:worker_threads";
import type { StartFile } from "../src/start/file.ts";
import type { Wrestler } from "../src/world/state.ts";
import { inThreads } from "../tools/threads.ts";
import { settings } from "./help.ts";
import { fileOf, invented } from "./invented.ts";

const YEARS = 60;
const SETTLED_AFTER = 40; // years
const START = 2027;

export interface Settled {
  file: StartFile; // the world as a real start would see it
  truth: Pick<Wrestler, "name" | "level" | "best" | "proneness">[]; // of each wrestler in the file
  places: Place[]; // each place on the ranking list, from the top
}

/** The levels at one place, at each tournament since the world settled. */
interface Place {
  sum: number;
  count: number;
}

function settle(seed: number): Settled {
  const places: Place[] = [];
  const past = invented(seed, START - YEARS, YEARS, ({ tournament, list, wrestlers }) => {
    if (tournament <= 6 * SETTLED_AFTER) return;
    list.filter(({ id }) => !wrestlers[id]!.left).forEach(({ id }, index) => {
      const place = (places[index] ??= { sum: 0, count: 0 });
      place.sum += wrestlers[id]!.level;
      place.count++;
    });
  });
  const file = fileOf(past);
  const active = new Map(past.world.wrestlers.filter(({ left }) => !left).map((who) => [who.name, who]));
  const truth = file.wrestlers.map(({ name }) => {
    const { level, best, proneness } = active.get(name)!;
    return { name, level, best, proneness };
  });
  return { file, truth, places };
}

/** Runs one world for each seed. */
export const settledWorlds = (seeds: readonly number[]): Promise<Settled[]> =>
  inThreads<number, Settled>(import.meta.url, seeds);

/** The average level of the places from one up to, and without, another. */
export function levelOf(worlds: readonly Settled[], from: number, end: number): number {
  const some = worlds.flatMap(({ places }) => places.slice(from, end));
  return some.reduce((all, { sum }) => all + sum, 0) / some.reduce((all, { count }) => all + count, 0);
}

/** The usual level at each point of the scale: the average of the places around it. */
export const scaleOf = (worlds: readonly Settled[]): number[] =>
  settings().estimate.places.map((place) => {
    const around = Math.floor(place / 20);
    return Math.round(levelOf(worlds, place - around, place + around + 1));
  });

if (!isMainThread) {
  parentPort!.postMessage(settle(workerData as number));
} else if (process.argv[1]?.endsWith("settled.ts")) {
  const count = Number(process.argv[2] ?? 16);
  const worlds = await settledWorlds(Array.from({ length: count }, (_, i) => 301 + i));
  console.log(JSON.stringify(settings().estimate.places));
  console.log(JSON.stringify(scaleOf(worlds)));
}
