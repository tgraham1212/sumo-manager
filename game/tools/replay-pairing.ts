// Replays real tournaments and counts how many of the real opponents our rules find (Opponents.3).
//
// Run: node game/tools/replay-pairing.ts FOLDER
// The folder holds one file for each tournament. It stays outside this repository, so this prints
// only totals. The judges are told who really fought and the real results so far, without luck.
// For days 1 to 9, and again for days 10 to 15, they pair every day themselves. A real opponent
// counts as found on any of those days, because judges can bring the same bouts in another order.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Fighter } from "../src/opponents/fighter.ts";
import { lowerCard } from "../src/opponents/lower.ts";
import { knownDay, RECORDS_COUNT, topCard } from "../src/opponents/top.ts";
import { readSettings } from "../src/world/settings.ts";
import { compareRanks, division, isSalaried, type Rank } from "../src/world/types.ts";

interface RealWrestler {
  id: number;
  stable: string;
  rank: [number, number, number];
  bouts: { day: number; against: number; won: boolean }[];
}
interface Wrestler {
  id: number;
  stable: number;
  rank: Rank;
  place: number;
  bouts: RealWrestler["bouts"];
}
interface Tournament {
  year: number;
  wrestlers: Map<number, Wrestler>;
}

const PARTS = [
  { name: "day 1 of the top two divisions, exactly right", mark: 85 },
  { name: "opponents in the top two divisions, days 1 to 9", mark: 75 },
  { name: "opponents in the top two divisions, days 10 to 15", mark: 55 },
  { name: "bouts in the lower four divisions", mark: 93 },
  { name: "the same in the top two divisions, on the exact day", mark: undefined },
] as const;

class Count {
  found = 0;
  all = 0;
  add(real: ReadonlySet<string>, ours: ReadonlySet<string>): void {
    this.all += real.size;
    for (const pair of real) if (ours.has(pair)) this.found++;
  }
  get share(): number {
    return (100 * this.found) / this.all;
  }
}

const tuning = readSettings(
  readFileSync(new URL("../settings.json", import.meta.url), "utf8"),
).opponents;
const pairOf = (a: number, b: number): string => `${Math.min(a, b)}-${Math.max(a, b)}`;

function read(path: string): Tournament {
  const file = JSON.parse(readFileSync(path, "utf8")) as { id: string; wrestlers: RealWrestler[] };
  const stables = [...new Set(file.wrestlers.map(({ stable }) => stable))];
  const wrestlers = file.wrestlers
    .map(({ id, stable, rank: [title, number, side], bouts }) => ({
      id,
      stable: stables.indexOf(stable),
      rank: { title, number, side },
      place: 0,
      bouts,
    }))
    .sort((a, b) => compareRanks(a.rank, b.rank));
  wrestlers.forEach((one, place) => (one.place = place));
  return {
    year: Number(file.id.slice(0, 4)),
    wrestlers: new Map(wrestlers.map((one) => [one.id, one])),
  };
}

/** What the judges know of a wrestler after a day, if these are the opponents so far. */
function fighter(one: Wrestler, after: number, met: ReadonlySet<number>): Fighter {
  const past = one.bouts.filter(({ day }) => day <= after);
  const wins = past.filter(({ won }) => won).length;
  const { id, stable, rank, place } = one;
  return { id, stable, rank, place, wins, losses: past.length - wins, met };
}

const metBefore = (one: Wrestler, day: number): Set<number> =>
  new Set(one.bouts.filter((bout) => bout.day < day).map(({ against }) => against));

/** The real pairs of some days, for the top two divisions or for the lower four. */
function realPairs({ wrestlers }: Tournament, from: number, to: number, top: boolean): Set<string> {
  const pairs = new Set<string>();
  for (const one of wrestlers.values()) {
    for (const { day, against } of one.bouts) {
      const other = wrestlers.get(against);
      if (day < from || day > to || !other) continue;
      const salaried = isSalaried(one.rank) || isSalaried(other.rank);
      if (salaried === top) pairs.add(pairOf(one.id, against));
    }
  }
  return pairs;
}

const idsIn = (pairs: ReadonlySet<string>): number[] =>
  [...new Set([...pairs].flatMap((pair) => pair.split("-").map(Number)))];

/** Our own card for each of some days in a row, from the real position on the first of them. */
function ourCards(tournament: Tournament, from: number, to: number): Set<string>[] {
  const met = new Map<number, Set<number>>();
  return Array.from({ length: to - from + 1 }, (_, i) => {
    const day = from + i;
    const present = idsIn(realPairs(tournament, day, day, true)).map((id) => {
      const one = tournament.wrestlers.get(id)!;
      if (!met.has(id)) met.set(id, metBefore(one, from));
      return fighter(one, knownDay(day, division(one.rank)), met.get(id)!);
    });
    const card = topCard(day, present, tuning);
    for (const [a, b] of card) {
      met.get(a.id)!.add(b.id);
      met.get(b.id)!.add(a.id);
    }
    return new Set(card.map(([a, b]) => pairOf(a.id, b.id)));
  });
}

function replay(tournament: Tournament, counts: readonly Count[]): void {
  const together = (sets: Set<string>[]) => new Set(sets.flatMap((set) => [...set]));
  const last = RECORDS_COUNT - 1;
  const [first, ...others] = ourCards(tournament, 1, last);
  counts[0].add(realPairs(tournament, 1, 1, true), first);
  counts[1].add(realPairs(tournament, 1, last, true), together([first, ...others]));
  const late = ourCards(tournament, RECORDS_COUNT, 15);
  counts[2].add(realPairs(tournament, RECORDS_COUNT, 15, true), together(late));
  for (const [from, to] of [[1, 2], [3, 4], [5, 6], [7, 8], [9, 10], [11, 12], [13, 15]]) {
    const real = realPairs(tournament, from, to, false);
    const present = idsIn(real).map((id) => {
      const one = tournament.wrestlers.get(id)!;
      return fighter(one, from - 1, metBefore(one, from));
    });
    counts[3].add(real, new Set(lowerCard(present).pairs.map(([a, b]) => pairOf(a.id, b.id))));
  }
  for (let day = 1; day <= 15; day++) {
    counts[4].add(realPairs(tournament, day, day, true), ourCards(tournament, day, day)[0]);
  }
}

const folder = process.argv[2];
if (!folder) throw new Error("Give the folder with the real tournaments");
const tournaments = readdirSync(folder)
  .filter((name) => /^202[3-6]\d\d\.json$/.test(name))
  .map((name) => read(join(folder, name)));
if (tournaments.length === 0) throw new Error("The folder holds no tournaments of 2023 to 2026");

const halves = [2023, 2025].map((year) => {
  const counts = PARTS.map(() => new Count());
  const some = tournaments.filter((one) => one.year === year || one.year === year + 1);
  for (const one of some) replay(one, counts);
  return { name: `${year} and ${year + 1}`, counts };
});
console.log(`${tournaments.length} tournaments. The settings were chosen mainly on 2023 and 2024.`);
PARTS.forEach(({ name, mark }, part) => {
  const total = new Count();
  for (const { counts } of halves) {
    total.found += counts[part].found;
    total.all += counts[part].all;
  }
  const passed = mark === undefined || total.share >= mark;
  if (!passed) process.exitCode = 1;
  const verdict = mark === undefined ? "    " : passed ? "PASS" : "FAIL";
  const each = halves.map((half) => `${half.name}: ${half.counts[part].share.toFixed(1)}%`);
  const goal = mark === undefined ? "no mark" : `mark ${mark}%`;
  console.log(`${verdict} ${name}: ${total.share.toFixed(1)}% (${goal}; ${each.join(", ")})`);
});
