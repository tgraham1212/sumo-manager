// Runs worlds and compares them with real sumo:
//
//   node game/tools/run.ts --seed 1 --worlds 8 --years 140
//
// It prints the facts and saves everything in test-results/world/. It ends with an error if a world
// stops, or if the worlds drift (Realism.3).
//
// Each fact is compared with the last recorded version, in game/last-version.json. To record a new
// one, add --record and what it is:
//
//   node game/tools/run.ts --worlds 8 --years 140 --record "Absences, before tuning"

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { drift, type FactRow, factRows, mostTitles, RECORD, START_UP_YEARS } from "../src/realism/facts.ts";
import { reportPage } from "../src/realism/page.ts";
import { type Version, versionOf } from "../src/realism/version.ts";
import { type Finished, runWorlds } from "./worker.ts";

const MOST_DRIFT = 3; // points, from Realism.3
const ENOUGH_WORLDS = 8;

const { values } = parseArgs({
  options: {
    seed: { type: "string", default: "1" },
    worlds: { type: "string", default: "8" },
    years: { type: "string", default: "140" },
    record: { type: "string" },
  },
});
const [firstSeed, worlds, years] = [values.seed, values.worlds, values.years].map((text) => {
  const value = Number(text);
  if (!Number.isInteger(value) || value < 1) throw new Error(`"${text}" is not a whole number above 0`);
  return value;
});

if (values.record !== undefined && (!values.record || worlds < ENOUGH_WORLDS || years < START_UP_YEARS + 100)) {
  throw new Error(`A version needs a name, ${ENOUGH_WORLDS} worlds and ${START_UP_YEARS + 100} years`);
}

const started = performance.now();
const seeds = Array.from({ length: worlds }, (_, i) => firstSeed + i);
const results = await runWorlds(
  seeds.map((seed) => ({ seed, years, careersAfter: START_UP_YEARS })),
  (line) => console.log(line),
);
const seconds = (performance.now() - started) / 1000;

const faults = results.filter((result) => result instanceof Error);
const runs = results.filter((result): result is Finished => !(result instanceof Error));
const versionFile = new URL("../last-version.json", import.meta.url);
const last: Version | null = existsSync(versionFile) ? JSON.parse(readFileSync(versionFile, "utf8")) : null;
const rows = factRows(runs, START_UP_YEARS, last);
const most = mostTitles(runs, START_UP_YEARS);
const drifts = runs.flatMap(({ seed, notes }) => {
  const change = drift(notes, START_UP_YEARS);
  return change === null ? [] : [{ seed, change }];
});
const averageDrift = drifts.length > 0 ? mean(drifts.map(({ change }) => change)) : null;
const counted = runs.flatMap(({ notes }) => notes.slice(START_UP_YEARS * 6));
const wrestlers = counted.length > 0 ? mean(counted.map((note) => note.wrestlers)) : 0;

printFacts(rows);
if (last) console.log(`\nChanges are since "${last.name}". A star marks those larger than luck explains.`);
console.log(`\nWorlds: ${runs.length} of ${years} years, in ${seconds.toFixed(0)} s`);
if (averageDrift === null) {
  console.log(`Drift of the top division: not enough years (it needs ${START_UP_YEARS + 100})`);
} else {
  console.log(`Drift of the top division: ${signed(averageDrift)} points on average (at most ${MOST_DRIFT} allowed)`);
  console.log(`  each world: ${drifts.map(({ seed, change }) => `${signed(change)} (${seed})`).join(", ")}`);
}
if (counted.length > 0) console.log(`Wrestlers: ${wrestlers.toFixed(0)} on average`);
if (most.length > 0) {
  console.log(`Most championships of one wrestler in each 50 years: ${mean(most).toFixed(0)} on average (the real record is ${RECORD})`);
  console.log(`  each: ${most.join(", ")}`);
}

const folder = new URL("../../test-results/world/", import.meta.url);
const save = (name: string, text: string) => writeFileSync(new URL(name, folder), text);
mkdirSync(folder, { recursive: true });
save("notes.json", JSON.stringify(runs.map(({ seed, notes, yokozuna }) => ({ seed, notes, yokozuna }))));
save("results.json", JSON.stringify({ seeds, years, seconds, rows, drifts, averageDrift, wrestlers }, null, 2));
save(
  "report.html",
  reportPage({
    rows,
    last,
    careers: runs[0]?.careers ?? [],
    about: {
      seeds: runs.map(({ seed }) => seed),
      years,
      startUpYears: START_UP_YEARS,
      drift: averageDrift,
      wrestlers,
      mostTitles: most,
    },
  }),
);
console.log("Saved in test-results/world/");

for (const { message } of faults) console.error(`Stopped: ${message}`);
const hasDrifted = averageDrift !== null && drifts.length >= ENOUGH_WORLDS && Math.abs(averageDrift) > MOST_DRIFT;
if (hasDrifted) console.error(`The worlds drift by more than ${MOST_DRIFT} points`);
process.exitCode = faults.length > 0 || hasDrifted ? 1 : 0;

if (values.record !== undefined) {
  if (process.exitCode) {
    console.error("The version was not recorded, because these worlds are not fit to compare with");
  } else {
    const version = versionOf(rows, { name: values.record, seeds, years });
    writeFileSync(versionFile, `${JSON.stringify(version, null, 2)}\n`);
    console.log(`Recorded "${values.record}" in game/last-version.json`);
  }
}

function mean(some: readonly number[]): number {
  return some.reduce((sum, value) => sum + value, 0) / some.length;
}

function signed(value: number): string {
  return `${value > 0 ? "+" : ""}${value.toFixed(1)}`;
}

function printFacts(facts: readonly FactRow[]): void {
  const lines = [
    ["Fact", "Use", "Today", "Warning outside", "Failure outside", "Simulated", "Margin", "Change", "Answer"],
    ...facts.map((row) => [
      row.name, row.use ?? "", row.today, row.narrow, row.wide, row.simulated, row.margin,
      row.isClear ? `${row.change} *` : row.change, row.answer,
    ]),
  ];
  const widths = lines[0].map((_, column) => Math.max(...lines.map((line) => line[column].length)));
  for (const line of lines) {
    console.log(line.map((text, column) => text.padEnd(widths[column])).join("  ").trimEnd());
  }
}
