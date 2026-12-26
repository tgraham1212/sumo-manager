// Small things that several tests need.
import { readFileSync } from "node:fs";
import type { Entrant } from "../src/opponents/tournament.ts";
import { guard } from "../src/realism/guard.ts";
import { luck } from "../src/world/luck.ts";
import { readSettings, type Settings } from "../src/world/settings.ts";
import { newWorld } from "../src/world/start.ts";
import type { World } from "../src/world/state.ts";
import { type Rank, TITLE } from "../src/world/types.ts";
import { type Played, playTournament } from "../src/world/world.ts";

const file = readFileSync("game/settings.json", "utf8");

/** A fresh copy of the settings, which a test may change. */
export const settings = (): Settings => readSettings(file);

/** Runs a world for some years, checking each tournament, and shows it to whoever wants to look. */
export function runYears(
  seed: number,
  years: number,
  rules: Settings = settings(),
  look: (world: World) => void = () => {},
): { world: World; played: Played[] } {
  const world = newWorld(seed, rules);
  const played: Played[] = [];
  for (let i = 0; i < 6 * years; i++) {
    const last = playTournament(world);
    guard(world, last);
    look(world);
    played.push(last);
  }
  return { world, played };
}

export const mean = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

/** A ranking list with this many wrestlers in each division, in stables of uneven size. */
export function entrants(sizes: readonly number[], seed: number): Entrant[] {
  const random = luck(seed, "test list", 0);
  const above = [1, 2, 2, 2]; // the yokozuna to the komusubi
  const list: Entrant[] = [];
  const add = (rank: Rank) => {
    const stable = Math.min(random.below(45), random.below(45));
    list.push({ id: 5000 - 7 * list.length, stable, rank, special: false });
  };
  sizes.forEach((size, level) => {
    let left = size;
    if (level === 0) {
      above.forEach((count, title) => {
        for (let i = 0; i < count; i++, left--) add({ title, number: 1, side: i });
      });
    }
    for (let i = 0; i < left; i++) {
      add({ title: TITLE.maegashira + level, number: 1 + Math.floor(i / 2), side: i % 2 });
    }
  });
  return list;
}
