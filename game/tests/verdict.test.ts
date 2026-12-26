import assert from "node:assert/strict";
import { test } from "node:test";
import { type Answer, judge } from "../src/realism/verdict.ts";

const narrow = { low: 40, high: 60 };
const wide = { low: 20, high: 80 };

/** Five worlds with this average and exactly this margin. */
const worlds = (average: number, margin: number): number[] =>
  [-1, -1, 0, 1, 1].map((step) => average + (step * margin * Math.sqrt(5)) / 2);

test("the margin decides between the four answers", () => {
  const cases: [average: number, margin: number, answer: Answer][] = [
    [50, 5, "pass"],
    [50, 29, "pass"], // the whole margin is inside the wide range
    [41, 5, "pass"], // a margin may cross the narrow range
    [39, 5, "warning"],
    [61, 5, "warning"],
    [70, 9, "warning"],
    [70, 11, "not enough evidence"], // the average is inside, but the margin crosses the edge
    [30, 11, "not enough evidence"],
    [50, 31, "not enough evidence"], // it crosses both edges
    [85, 6, "not enough evidence"], // the average is outside, but the margin reaches inside
    [15, 6, "not enough evidence"],
    [85, 4, "fail"],
    [15, 4, "fail"],
  ];
  for (const [average, margin, answer] of cases) {
    const result = judge(worlds(average, margin), narrow, wide);
    assert.equal(result.answer, answer, `${average} with a margin of ${margin}`);
    assert.ok(Math.abs(result.average - average) < 1e-9);
    assert.ok(Math.abs(result.margin - margin) < 1e-9);
  }
});

test("a number exactly on a limit is inside it", () => {
  const same = (value: number) => judge([value, value, value, value, value], narrow, wide).answer;
  assert.deepEqual([20, 40, 60, 80].map(same), ["warning", "pass", "pass", "warning"]);
  assert.deepEqual([19.99, 80.01].map(same), ["fail", "fail"]);
});

test("the margin is twice the standard error", () => {
  // The spread of these values is the square root of 32/7, and there are eight of them.
  const { average, margin } = judge([2, 4, 4, 4, 5, 5, 7, 9], narrow, wide);
  assert.equal(average, 5);
  assert.ok(Math.abs(margin - 2 * Math.sqrt(32 / 7 / 8)) < 1e-12);
});

test("too few values are never enough evidence", () => {
  for (const values of [[], [50], [50, 50], [50, 50, 50, 50], [500, 500, 500, 500]]) {
    assert.equal(judge(values, narrow, wide).answer, "not enough evidence");
  }
});

test("a value that is not a number is refused", () => {
  assert.throws(() => judge([50, 50, 50, 50, NaN], narrow, wide), /not a number/);
});
