import assert from "node:assert/strict";
import { test } from "node:test";
import { exp, log, sqrt } from "../src/world/maths.ts";

const near = (found: number, known: number) =>
  assert.ok(Math.abs(found - known) <= 1e-12 * Math.max(1, Math.abs(known)), `${found}, not ${known}`);

test("our maths agrees with known values to 12 digits", () => {
  // Known values from published tables, not from the computer's own maths.
  near(exp(1), 2.718281828459045);
  near(exp(-1), 0.36787944117144233);
  near(exp(10), 22026.465794806718);
  near(log(2), 0.6931471805599453);
  near(log(10), 2.302585092994046);
  near(log(0.01), -4.605170185988092);
  near(sqrt(2), 1.4142135623730951);
  near(sqrt(1e-6), 1e-3);
});

test("our maths agrees with the computer's own over a wide range", () => {
  for (let x = -30; x <= 30; x += 0.37) near(exp(x) / Math.exp(x), 1);
  for (let x = 1e-9; x < 1e9; x *= 1.7) {
    near(log(x), Math.log(x));
    near(sqrt(x) / Math.sqrt(x), 1);
  }
});

test("the edges are safe", () => {
  assert.equal(exp(0), 1);
  assert.equal(log(1), 0);
  assert.equal(sqrt(0), 0);
  assert.equal(exp(-1000), 0);
  assert.throws(() => exp(1000), /too large/);
  assert.throws(() => log(0), /above 0/);
  assert.throws(() => sqrt(-1), /below 0/);
  assert.throws(() => exp(NaN));
});
