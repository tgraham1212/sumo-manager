// Compares what the simulated worlds do with a range from real sumo (Calc 10). The four answers were
// agreed in ticket #25, rule 18.

import { sqrt } from "../world/maths.ts";

export type Answer = "pass" | "warning" | "fail" | "not enough evidence" | "not simulated yet";

export interface Range {
  low: number;
  high: number;
}

export interface Verdict {
  average: number;
  margin: number; // how far luck alone may have moved the average, either way
  answer: Answer;
}

/** With fewer values than this, the margin itself is mostly luck. */
const FEWEST = 5;

/**
 * Judges one fact.
 * @param values one for each world, or for each ten-year stretch of a single world
 * @param narrow where the real average probably lies: outside is a warning
 * @param wide outside is a failure, but only if the whole margin is
 */
export function judge(values: readonly number[], narrow: Range, wide: Range): Verdict {
  if (!values.every(Number.isFinite)) throw new Error(`A value is not a number: ${values.join(", ")}`);
  const average = sum(values) / values.length;
  if (values.length < FEWEST) return { average, margin: Infinity, answer: "not enough evidence" };
  const margin = 2 * standardError(values, average);
  return { average, margin, answer: answerFor(average, margin, narrow, wide) };
}

function answerFor(average: number, margin: number, narrow: Range, wide: Range): Answer {
  const [lowest, highest] = [average - margin, average + margin];
  if (highest < wide.low || lowest > wide.high) return "fail";
  if (lowest < wide.low || highest > wide.high) return "not enough evidence";
  return average < narrow.low || average > narrow.high ? "warning" : "pass";
}

/** How much the average would move by luck if everything were simulated again. */
function standardError(values: readonly number[], average: number): number {
  const spread = sum(values.map((value) => (value - average) * (value - average)));
  return sqrt(spread / (values.length - 1) / values.length);
}

const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);
