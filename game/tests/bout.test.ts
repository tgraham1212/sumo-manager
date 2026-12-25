import assert from "node:assert/strict";
import { test } from "node:test";
import { chanceToWin, nextForm } from "../src/bouts/odds.ts";
import { luck } from "../src/world/luck.ts";
import { settings } from "./help.ts";

const odds = settings().bouts;
const chance = (one: number, other: number, form = 0, otherForm = 0) =>
  chanceToWin({ level: one, form }, { level: other, form: otherForm }, odds);

test("twenty points win 73 percent at every level", () => {
  const source = luck(1, "test", 0);
  for (const low of [1, 40, 160, 230]) {
    let won = 0;
    for (let i = 0; i < 20_000; i++) won += Number(source.chance(chance(low + 20, low)));
    assert.ok(won / 20_000 >= 0.72 && won / 20_000 <= 0.74, `${low}: ${won / 20_000}`);
  }
  assert.equal(chance(100, 100), 0.5);
  assert.ok(Math.abs(chance(130, 100) + chance(100, 130) - 1) < 1e-12);
});

test("form moves a bout by seven points at most", () => {
  for (const worst of [-odds.formLimit, -50]) {
    assert.ok(chance(100, 100, worst) >= 0.43, `${chance(100, 100, worst)}`);
    assert.ok(chance(100, 100, worst) < 0.44);
    assert.ok(chance(100, 100, -worst) <= 0.57);
  }
});

test("an opponent in good form is harder to beat", () => {
  assert.ok(chance(100, 100, 0, 3) < 0.5 && chance(100, 100, 0, -3) > 0.5);
  assert.ok(Math.abs(chance(100, 100, 2, 2) - 0.5) < 1e-12);
});

test("form drifts around zero and stays within its limit", () => {
  const source = luck(2, "test", 0);
  for (const steadiness of [-1, 0, 1]) {
    const seen: number[] = [];
    for (let form = 0, i = 0; i < 40_000; i++) {
      seen.push((form = nextForm(form, steadiness, source, odds)));
    }
    const mean = seen.reduce((sum, value) => sum + value, 0) / seen.length;
    const spread = Math.sqrt(seen.reduce((sum, value) => sum + value * value, 0) / seen.length);
    assert.ok(Math.abs(mean) < 0.15, `mean ${mean}`);
    assert.ok(seen.every((form) => Math.abs(form) <= odds.formLimit));
    if (steadiness === 0) assert.ok(spread > 2.4 && spread < 3.2, `spread ${spread}`);
  }
});

test("a steady wrestler's form moves less", () => {
  const spread = (steadiness: number) => {
    const source = luck(3, "test", 0);
    let form = 0;
    let sum = 0;
    for (let i = 0; i < 20_000; i++) {
      form = nextForm(form, steadiness, source, odds);
      sum += form * form;
    }
    return sum;
  };
  assert.ok(spread(1) < spread(0) && spread(0) < spread(-1));
});
