import assert from "node:assert/strict";
import { test } from "node:test";
import { runYears } from "./help.ts";

test("ten years take thirty seconds at most", () => {
  const start = performance.now();
  runYears(1, 10);
  const seconds = (performance.now() - start) / 1000;
  assert.ok(seconds <= 30, `${seconds} s`);
});
