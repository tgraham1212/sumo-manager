// The facts of an earlier version of the game. The report shows how far each has moved since, so
// that nobody has to remember what a change to the settings did. It holds only simulated numbers.

import type { FactRow, Measured } from "./facts.ts";

export interface Version {
  name: string; // what this version was, such as "Absences, before tuning"
  seeds: number[]; // of the worlds it was measured in
  years: number; // that each of them ran, the start-up years included
  facts: Record<string, Measured[]>; // by the name of the fact
}

const DIGITS = 6; // enough for any change that the report shows

/** What to remember of a report. Facts without a number are left out. */
export function versionOf(rows: readonly FactRow[], about: Omit<Version, "facts">): Version {
  const known = rows.filter(({ measured }) => measured.length > 0 && measured.every(({ average }) => Number.isFinite(average)));
  const short = (value: number): number => Number(value.toPrecision(DIGITS));
  const facts = known.map(({ name, measured }): [string, Measured[]] =>
    [name, measured.map(({ average, margin }) => ({ average: short(average), margin: short(margin) }))]);
  return { ...about, facts: Object.fromEntries(facts) };
}
