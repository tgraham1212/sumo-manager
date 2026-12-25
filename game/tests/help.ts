// Small things that several tests need.
import { readFileSync } from "node:fs";
import { readSettings, type Settings } from "../src/world/settings.ts";

const file = readFileSync("game/settings.json", "utf8");

/** A fresh copy of the settings, which a test may change. */
export const settings = (): Settings => readSettings(file);

export const mean = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / values.length;
