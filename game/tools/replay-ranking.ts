// Ranks the results of real tournaments and compares each list with the real one that followed.
//
//   node game/tools/replay-ranking.ts FOLDER
//
// The folder holds one JSON file for each tournament, named by year and month, such as 202301.json.
// It is not in this repository. Only totals are printed.
//
// Luck is off: the likelier side of each close call wins. Real promotions to ozeki and yokozuna are
// given. Drops and returns are left to the rules. Wrestlers missing from the next real list are left out.
//
// Neither half of the years is a test on unseen lists: the table of close calls was counted from 2015
// to 2026, and the moves in the lower divisions from 2023 to 2026.

import { readdirSync, readFileSync } from "node:fs";
import { makeList, type Candidate } from "../src/ranking/list.ts";
import { isWinning } from "../src/ranking/promotion.ts";
import { luck } from "../src/world/luck.ts";
import { readSettings, type Settings } from "../src/world/settings.ts";
import { compareRanks, division, isSalaried, TITLE, type Rank, type Result } from "../src/world/types.ts";

interface Row {
  id: number;
  rank: [title: number, number: number, side: number];
  special: boolean;
  wins: number;
  losses: number;
  absences: number;
  bouts: { day: number; won: boolean }[];
  champion: boolean;
}
export interface Tournament {
  id: string; // the year and month
  rows: Row[];
}

const GROUPS = [
  "yokozuna and ozeki",
  "sekiwake and komusubi",
  "top two divisions",
  "makushita",
  "sandanme",
  "jonidan",
  "jonokuchi",
] as const;
type Group = (typeof GROUPS)[number];
interface Total {
  places: number;
  exact: number;
  near: number; // within one rank
  division: number; // in the right division
}
export type Totals = Record<Group, Total>;

const MARKS: [group: Group, measure: "exact" | "near", share: number][] = [
  ["yokozuna and ozeki", "exact", 1],
  ["sekiwake and komusubi", "exact", 0.6],
  ["top two divisions", "exact", 0.5],
  ["top two divisions", "near", 0.9],
];

const rankOf = ({ rank: [title, number, side] }: Row): Rank => ({ title, number, side });

function resultOf(row: Row, year: number, month: number): Result {
  const { special, champion } = row;
  const result = { wins: row.wins, losses: row.losses, absences: row.absences };
  let extra: Result["extra"] = "";
  // The files count an eighth bout with the other seven.
  if (row.rank[0] > TITLE.juryo && row.wins + row.losses > 7) {
    extra = row.bouts[row.bouts.length - 1].won ? "won" : "lost";
    if (extra === "won") result.wins--;
    else result.losses--;
  }
  const date = { year, month, day: 1 };
  return { date, rank: rankOf(row), special, ...result, extra, champion, playoff: false };
}

/** Compares every list that can be made with the real one. */
export function replay(tournaments: readonly Tournament[], settings: Settings["ranking"]): Map<string, Totals> {
  const history = new Map<number, Result[]>();
  const totals = new Map<string, Totals>();
  tournaments.forEach(({ id, rows }, index) => {
    const [year, month] = [Number(id.slice(0, 4)), Number(id.slice(4))];
    for (const row of rows) {
      history.set(row.id, [...(history.get(row.id) ?? []), resultOf(row, year, month)]);
    }
    const next = tournaments[index + 1];
    if (next) totals.set(id, compared(rows, next.rows, history, settings));
  });
  return totals;
}

function compared(
  now: readonly Row[],
  next: readonly Row[],
  history: ReadonlyMap<number, Result[]>,
  settings: Settings["ranking"],
): Totals {
  // Special entrants are extra to the size of a division. Sandanme held 180 until the end of 2024.
  const real = next.filter((row) => !row.special);
  const sizes = [...settings.sizes];
  sizes[3] = real.filter((row) => row.rank[0] === TITLE.sandanme).length;

  const known = new Set(now.map((row) => row.id));
  const still = new Set(next.map((row) => row.id));
  const candidates = now
    .filter((row) => still.has(row.id))
    .sort((a, b) => compareRanks(rankOf(a), rankOf(b)) || Number(a.special) - Number(b.special))
    .map((row): Candidate => {
      const results = history.get(row.id) ?? [];
      const before = results[results.length - 2];
      const wasOzeki = before?.rank.title === TITLE.ozeki;
      const isOzeki = row.rank[0] === TITLE.ozeki;
      const danger = isOzeki && wasOzeki && !isWinning(before);
      return { id: row.id, results, danger, returning: wasOzeki && row.rank[0] === TITLE.sekiwake };
    });
  const newcomers = real.filter((row) => !known.has(row.id)).map((row) => row.id);
  const holders = (title: number) => next.filter((row) => row.rank[0] === title).map((row) => row.id);
  const { places } = makeList(candidates, newcomers, luck(0, "ranking", 0), { ...settings, sizes }, {
    yokozuna: holders(TITLE.yokozuna),
    ozeki: holders(TITLE.ozeki),
  });

  const made = new Map(places.map((place, at) => [place.id, { rank: place.rank, at }]));
  const totals = empty();
  real.forEach((row, at) => {
    const ours = made.get(row.id);
    if (!ours || !known.has(row.id)) return;
    const rank = rankOf(row);
    const same = rank.title === ours.rank.title;
    const away = same
      ? 2 * (rank.number - ours.rank.number) + rank.side - ours.rank.side
      : ours.at - at;
    const total = (group: Group) => {
      totals[group].places++;
      if (same && away === 0) totals[group].exact++;
      if (Math.abs(away) <= 2) totals[group].near++;
      if (division(rank) === division(ours.rank)) totals[group].division++;
    };
    if (rank.title <= TITLE.ozeki) total("yokozuna and ozeki");
    else if (rank.title <= TITLE.komusubi) total("sekiwake and komusubi");
    if (isSalaried(rank)) total("top two divisions");
    else total(GROUPS[rank.title - TITLE.makushita + 3]);
  });
  return totals;
}

const empty = () =>
  Object.fromEntries(
    GROUPS.map((group) => [group, { places: 0, exact: 0, near: 0, division: 0 }]),
  ) as Totals;

/** Adds up the totals of some lists. */
export function sum(some: readonly Totals[]): Totals {
  const all = empty();
  for (const one of some) {
    for (const group of GROUPS) {
      for (const key of ["places", "exact", "near", "division"] as const) all[group][key] += one[group][key];
    }
  }
  return all;
}

export const readTournaments = (folder: string): Tournament[] =>
  readdirSync(folder)
    .filter((name) => /^\d{6}\.json$/.test(name))
    .sort()
    .map((name) => ({
      id: name.slice(0, 6),
      rows: (JSON.parse(readFileSync(`${folder}/${name}`, "utf8")) as { wrestlers: Row[] }).wrestlers,
    }))
    .filter(({ id }) => id >= "202301");

const percent = (part: number, whole: number) => `${((100 * part) / whole).toFixed(1)}%`;

/** Prints the totals of some years, and says whether every mark is met. */
function report(name: string, totals: Totals): boolean {
  console.log(`\n${name}`);
  for (const group of GROUPS) {
    const { places, exact, near, division } = totals[group];
    console.log(
      `  ${group.padEnd(22)} ${String(places).padStart(5)} places, exact ${percent(exact, places)}, ` +
        `within one rank ${percent(near, places)}, right division ${percent(division, places)}`,
    );
  }
  let good = true;
  for (const [group, measure, share] of MARKS) {
    const { places, [measure]: right } = totals[group];
    const met = right >= share * places;
    good &&= met;
    const what = measure === "exact" ? "exact" : "within one rank";
    console.log(`  ${met ? "PASS" : "FAIL"} ${group}, ${what}: ${percent(right, places)} of ${percent(share, 1)}`);
  }
  return good;
}

function main(folder: string | undefined): number {
  if (!folder) {
    console.error("Give the folder with the real tournaments.");
    return 1;
  }
  const settings = readSettings(readFileSync(new URL("../settings.json", import.meta.url), "utf8")).ranking;
  const totals = [...replay(readTournaments(folder), settings)];
  if (!totals.length) {
    console.error("The folder needs two tournaments in a row, from 202301 on.");
    return 1;
  }
  const some = (which: (id: string) => boolean) => sum(totals.filter(([id]) => which(id)).map(([, one]) => one));
  const results = [
    report("2023 and 2024", some((id) => id < "2025")),
    report("2025 and 2026", some((id) => id >= "2025")),
    report("All years", some(() => true)),
  ];
  return results.every(Boolean) ? 0 : 1;
}

if (process.argv[1]?.endsWith("replay-ranking.ts")) process.exitCode = main(process.argv[2]);
