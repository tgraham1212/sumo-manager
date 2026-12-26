import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { readStart, type RealWrestler, toRank } from "../src/start/file.ts";
import { compareForecast } from "../src/start/forecast.ts";
import { realWorld } from "../src/start/real.ts";
import { compareRanks, isSalaried } from "../src/world/types.ts";
import { playTournament } from "../src/world/world.ts";
import { buildStart, type Lists } from "../tools/build-start.ts";
import { forecast } from "../tools/forecast.ts";
import { settings } from "./help.ts";
import { invented, withFolder, writeLists } from "./invented.ts";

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
    // Two years on, most are still there. The same worlds, run here, give the same answer.
    assert.ok(all!.wrestlers > 450 && all!.stayed > 0.6 * all!.wrestlers && all!.stayed < all!.wrestlers);
    assert.equal(salaried!.wrestlers, 70);
    const file = readStart(readFileSync(start, "utf8"));
    const ends = [1, 2].map((seed) => {
      const world = realWorld(seed, file, settings());
      while (world.tournament < 11) playTournament(world); // January 2025 to September 2026
      return file.wrestlers.map((_, id) => placeOf(world.list, id));
    });
    const later = [...past.lists.tournaments.get(202611)!.list].sort((a, b) => compareRanks(toRank(a.rank), toRank(b.rank)));
    // A ring name is free again after its bearer has left, so a name alone does not say who it is.
    const idOf = ({ name, born, joined }: RealWrestler) =>
      past.lists.people.find((one) => one.name === name && one.born === born && one.joined === joined)!.id;
    const real = file.wrestlers.map((who) => placeOf(later, idOf(who)));
    const isPaid = (place: number) => isSalaried(toRank(file.wrestlers[place]!.rank));
    const { estimate } = settings();
    assert.deepEqual([all, salaried], [compareForecast(real, ends, () => true, estimate), compareForecast(real, ends, isPaid, estimate)]);
    assert.match(told, new RegExp(`so ${((100 * all!.game) / all!.nobodyMoves).toFixed(1).replace(".", "\\.")}% of it`));
  });
});

const placeOf = (list: readonly { id: number }[], id: number): number | null => {
  const place = list.findIndex((one) => one.id === id);
  return place < 0 ? null : place;
};

test("a forecast refuses people it cannot match", async () => {
  const ask = async (lists: Lists, change: (people: Lists["people"]) => Lists["people"]) => {
    await withFolder(lists, async (folder) => {
      const start = buildStart(folder, "2025-01", () => {});
      writeLists(folder, { ...lists, people: change(lists.people) });
      const list = join(folder, "202611.json");
      await assert.rejects(forecast({ start, list, worlds: 1, seed: 1 }, () => {}), (error: Error) => {
        assert.match(error.message, /^[1-9]\d* people .* people\.json/);
        return lists.people.every(({ name }) => !error.message.includes(name));
      });
    });
  };
  // Someone took a new ring name after the start file was built, or is missing altogether.
  const last = past.lists.tournaments.get(202611)!.list[5]!.id;
  await ask(past.lists, (people) => people.map((one) => (one.id === last ? { ...one, name: "Anewname" } : one)));
  await ask(past.lists, (people) => people.filter(({ id }) => id !== last));
});

test("a forecast needs a later list", async () => {
  await withFolder(past.lists, async (folder) => {
    const start = buildStart(folder, "2025-01", () => {});
    const from = (list: string) => forecast({ start, list: join(folder, list), worlds: 1, seed: 1 }, () => {});
    await assert.rejects(from("202411.json"), /2024-11 is not after 2025-01/);
    await assert.rejects(from("people.json"), /not the name of a saved list/);
    for (const worlds of [0, 1.5, NaN]) {
      await assert.rejects(forecast({ start, list: join(folder, "202611.json"), worlds, seed: 1 }, () => {}), /at least 1 world/);
    }
    await assert.rejects(forecast({ start, list: join(folder, "202611.json"), worlds: 1, seed: NaN }, () => {}), /seed/);
  });
});
