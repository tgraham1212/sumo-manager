import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { compareForecast } from "../src/start/forecast.ts";
import { buildStart } from "../tools/build-start.ts";
import { forecast } from "../tools/forecast.ts";
import { settings } from "./help.ts";
import { invented, withFolder } from "./invented.ts";

test("the miss of a forecast is worked out by hand", () => {
  // On this scale each place is one point of level.
  const scale = { ...settings().estimate, places: [0, 100], levels: [100, 0] };
  const real = [10, null, 2, 40]; // the second one has left
  const worlds = [
    [0, 5, 20, null],
    [20, null, 10, null],
    [6, 7, null, null],
  ];
  // Middle places: 6, then 15 between 10 and 20. Nobody saw the fourth one stay, who keeps place 3.
  const all = compareForecast(real, worlds, () => true, scale);
  assert.equal(all.wrestlers, 4);
  assert.equal(all.stayed, 3);
  assert.equal(all.game, (4 + 13 + 37) / 3);
  assert.equal(all.nobodyMoves, (10 + 0 + 37) / 3);
  assert.equal(all.oneWorld, ((10 + 18) / 2 + (10 + 8) / 2 + 4) / 3);
  assert.equal(all.leftReally, 1 / 4);
  assert.ok(Math.abs(all.leftInGame - (1 / 4 + 2 / 4 + 2 / 4) / 3) < 1e-12);

  const first = compareForecast(real, worlds, (place) => place < 2, scale);
  assert.deepEqual([first.wrestlers, first.stayed, first.game, first.nobodyMoves], [2, 1, 4, 10]);
});

const past = invented(3);

test("a forecast prints totals and no names", async () => {
  await withFolder(past.lists, async (folder) => {
    const start = buildStart(folder, "2025-01", () => {});
    const lines: string[] = [];
    const [all, salaried] = await forecast({ start, list: join(folder, "202611.json"), worlds: 2, seed: 1 }, (line) => lines.push(line));
    const told = lines.join("\n");
    for (const { name, stable } of past.lists.people) {
      assert.ok(!told.includes(name) && !told.includes(stable), "a name was printed");
    }
    assert.match(told, /2025-01 to 2026-11, 2 worlds/);
    assert.match(told, /Sumo-API, https:\/\/www\.sumo-api\.com/);
    // Two years on, most are still there, and someone has moved.
    assert.ok(all!.wrestlers > 450 && all!.stayed > 0.6 * all!.wrestlers && all!.stayed < all!.wrestlers);
    assert.equal(salaried!.wrestlers, 70);
    for (const { game, nobodyMoves } of [all!, salaried!]) assert.ok(game > 2 && game < 25 && nobodyMoves > 2 && nobodyMoves < 25);
  });
});

test("a forecast needs a later list", async () => {
  await withFolder(past.lists, async (folder) => {
    const start = buildStart(folder, "2025-01", () => {});
    const from = (list: string) => forecast({ start, list: join(folder, list), worlds: 1, seed: 1 }, () => {});
    await assert.rejects(from("202411.json"), /2024-11 is not after 2025-01/);
    await assert.rejects(from("people.json"), /not the name of a saved list/);
  });
});
