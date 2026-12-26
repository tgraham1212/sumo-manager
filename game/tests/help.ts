// Small things that several tests need.
import { readFileSync } from "node:fs";
import { guard } from "../src/realism/guard.ts";
import { readSettings, type Settings } from "../src/world/settings.ts";
import { newWorld } from "../src/world/start.ts";
import type { World } from "../src/world/state.ts";
import { type Played, playTournament } from "../src/world/world.ts";

const file = readFileSync("game/settings.json", "utf8");

/** A fresh copy of the settings, which a test may change. */
export const settings = (): Settings => readSettings(file);

/** Runs a world for some years, checking each tournament. */
export function runYears(
  seed: number,
  years: number,
  rules: Settings = settings(),
): { world: World; played: Played[] } {
  const world = newWorld(seed, rules);
  const played: Played[] = [];
  for (let i = 0; i < 6 * years; i++) {
    const last = playTournament(world);
    guard(world, last);
    played.push(last);
  }
  return { world, played };
}

export const mean = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / values.length;
