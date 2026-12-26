import assert from "node:assert/strict";
import { test } from "node:test";
import { BROKEN, hasMoved } from "../src/realism/broken.ts";
import { factValues, type RunNotes } from "../src/realism/facts.ts";
import { runWorlds } from "../tools/worker.ts";

const WORLDS = 8;

/** Eight worlds from this seed on. They are short, to keep the test quick. */
async function worlds(from: number, years: number, broken?: string): Promise<RunNotes[]> {
  const seeds = Array.from({ length: WORLDS }, (_, i) => from + i);
  const results = await runWorlds(seeds.map((seed) => ({ seed, years, ...(broken ? { broken } : {}) })));
  return results.map((result) => {
    if (result instanceof Error) throw result;
    return result;
  });
}

/** One fact over the first years of some worlds. The report leaves out 40 years, but these are too short. */
const early = (runs: readonly RunNotes[], fact: string, years: number): number[] =>
  factValues(fact, runs.map((run) => ({ ...run, notes: run.notes.slice(0, 6 * years) })), 0);

test("each broken world is told from the working one", async () => {
  assert.deepEqual(BROKEN.map(({ name }) => name), [
    "no growth", "no luck in bouts", "no retirement", "no promotion to yokozuna", "twice the recruits", "no absences",
  ]);
  const longest = Math.max(...BROKEN.map(({ years }) => years));
  const working = await worlds(1, longest);
  const again = await worlds(101, longest);
  for (const { name, fact, moves, years } of BROKEN) {
    const usual = early(working, fact, years);
    const broken = early(await worlds(1, years, name), fact, years);
    assert.ok(hasMoved(moves, usual, broken), `${name}: "${fact}" goes ${moves}: ${usual} to ${broken}`);
    // In these two, what is switched off never happens at all.
    if (name === "no promotion to yokozuna" || name === "no absences") assert.ok(broken.every((value) => value === 0), name);
    // The working world must not look broken when only its luck changes.
    const other = early(again, fact, years);
    assert.ok(!hasMoved(moves, usual, other), `the working world looks like "${name}": ${usual} to ${other}`);
  }
});

test("a move counts only beyond both margins, and only the expected way", () => {
  const low = [9, 9, 10, 11, 11]; // 10, with a margin of 0.9
  const by = (step: number) => low.map((value) => value + step);
  assert.ok(hasMoved("up", low, by(1.9)));
  assert.ok(!hasMoved("up", low, by(1.7)));
  assert.ok(!hasMoved("up", low, by(-1.9)));
  assert.ok(hasMoved("down", low, by(-1.9)));
  assert.ok(!hasMoved("up", [1, 2, 3], [100, 200, 300])); // too few worlds to tell
});
