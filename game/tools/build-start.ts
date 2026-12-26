// Builds the start file of a real world from saved lists:
//
//   node game/tools/build-start.ts FOLDER 2027-01
//
// The folder holds real names and results, so it is outside this repository, and so is the start
// file: the tool writes it next to the lists and refuses to write inside a git repository. It
// downloads nothing, prints totals, and stops at anything missing. The message then names what is
// wrong, which can be a real person: keep it out of tickets. docs/real-start.md describes the lists.

import { existsSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { FORMAT, readStart, type RealPerson, type RealResult, type StartFile, toRank } from "../src/start/file.ts";
import { MARK, SOURCE } from "../src/start/mark.ts";
import { isTournamentMonth, type Month, monthText, tournamentsFrom } from "../src/start/months.ts";
import { compareRanks, division, DIVISION_NAMES, isSalaried } from "../src/world/types.ts";

/** Cancelled: one because of a scandal about fixed bouts, one because of an epidemic. */
const NOT_HELD = [201103, 202005];
/** Tournaments whose bouts are kept, for the estimate of everyone's level. */
const WITH_BOUTS = 12;

export interface Lists {
  people: Person[];
  tournaments: Map<Month, Tournament>;
}

export interface Person {
  id: number;
  name: string;
  born: Month;
  joined: Month; // the first tournament, on the list or not
  abroad: boolean;
  stable: string; // the latest
}

export interface Tournament {
  list: Row[];
  /** Those that were fought. A win against someone who did not appear is only in the record. */
  bouts?: [day: number, winner: number, loser: number][];
}

export interface Row extends Omit<RealResult, "month" | "tied"> {
  id: number;
}

/** Everything the start file holds. It throws at anything missing or contradictory. */
export function build({ people, tournaments }: Lists, month: Month): StartFile {
  const now = tournaments.get(month);
  if (!now) throw new Error(`There is no list of ${monthText(month)}`);
  const person = new Map(people.map((one) => [one.id, one]));
  const known = (id: number): Person => {
    const one = person.get(id);
    if (!one) throw new Error(`Person ${id} is on a list and not among the people`);
    return one;
  };

  const past = [...tournaments.keys()].filter((one) => one < month).sort((a, b) => a - b);
  const results = new Map<number, RealResult[]>();
  for (const one of past) {
    for (const [id, result] of resultsOf(one, tournaments.get(one)!)) {
      const before = results.get(id);
      if (before) before.push(result);
      else results.set(id, [result]);
    }
  }

  const list = [...now.list].sort(
    (a, b) => compareRanks(toRank(a.rank), toRank(b.rank)) || Number(a.special ?? false) - Number(b.special ?? false),
  );
  const stables = [...new Set(list.map(({ id }) => known(id).stable))].sort();
  const personOf = (id: number): RealPerson => {
    const { born, joined, stable } = known(id);
    const place = stables.indexOf(stable);
    return { born, joined, stable: place < 0 ? null : place, results: results.get(id) ?? [] };
  };
  const wrestlers = list.map(({ id, rank, special }) => {
    const { name, abroad, joined } = known(id);
    if (!isTournamentMonth(joined)) throw new Error(`Person ${id} joined in ${monthText(joined)}, which has no tournament`);
    const one = personOf(id);
    const fought = new Set(one.results.map((result) => result.month));
    // Only a special entrant is on the list in the first tournament. Everyone is in the second one.
    const held = tournamentsFrom(joined, month).filter((some) => !NOT_HELD.includes(some) && (some > joined || fought.has(some)));
    const lost = held.find((some) => !isWhole(tournaments.get(some)));
    if (lost) throw new Error(`There is no whole list of ${monthText(lost)}`);
    const offList = held.filter((some) => !fought.has(some));
    return { name, abroad, rank, ...(special && { special }), offList, ...one };
  });

  const recent = past.slice(-WITH_BOUTS);
  const firstWhole = past.find((one) => isWhole(tournaments.get(one))) ?? month;
  const isActive = new Set(list.map(({ id }) => id));
  const gone = [...results.keys()].filter((id) => !isActive.has(id)).sort((a, b) => a - b);
  const others = gone.flatMap((id) => {
    const one = personOf(id);
    // The others count for the fame of a stable, which only a salaried rank brings, and in recent
    // bouts. Lists from before all six divisions were saved serve only to find past champions.
    const needed = one.results.filter(
      ({ month: when, rank }) => (isSalaried(toRank(rank)) && when >= firstWhole) || when >= recent[0],
    );
    const isNeeded = needed.length > 0 && (one.stable !== null || needed.at(-1)!.month >= recent[0]);
    return isNeeded ? [{ id, one: { ...one, results: needed } }] : [];
  });
  const places = new Map([...list, ...others].map(({ id }, place) => [id, place]));

  return {
    mark: MARK,
    format: FORMAT,
    source: SOURCE,
    month,
    notHeld: NOT_HELD.filter((one) => one > past[0] && one < month),
    // A stable is named after the name its master has in the Association, and renamed with it.
    stables: stables.map((name) => ({ name, master: name })),
    wrestlers,
    others: others.map(({ one }) => one),
    bouts: recent.map((one) => ({
      month: one,
      won: boutsOf(one, tournaments).map(([day, winner, loser]) => [day, places.get(winner) ?? -1, places.get(loser) ?? -1]),
    })),
    champions: gone.flatMap((id) => {
      const won = results.get(id)!.filter(({ champion, rank }) => champion && division(toRank(rank)) === 0);
      return won.length > 0 ? [{ name: known(id).name, won: won.map((result) => result.month) }] : [];
    }),
  };
}

/** Whether a list has all six divisions. Only then does a missing name mean that someone was not on it. */
const isWhole = (tournament: Tournament | undefined): boolean =>
  DIVISION_NAMES.every((_, level) => tournament?.list.some(({ rank }) => division(toRank(rank)) === level));

/** The results of one tournament, with the number who shared the most wins of each division. */
function resultsOf(month: Month, { list }: Tournament): [id: number, result: RealResult][] {
  const tied = new Map<number, number>();
  for (const [level, name] of DIVISION_NAMES.entries()) {
    const rows = list.filter(({ rank }) => division(toRank(rank)) === level);
    if (rows.length === 0) continue; // the oldest lists have only the top two divisions
    const most = Math.max(...rows.map(({ wins }) => wins));
    const first = rows.filter(({ wins }) => wins === most);
    const champions = rows.filter(({ champion }) => champion);
    const say = `${monthText(month)}: ${name}`;
    if (champions.length !== 1) throw new Error(`${say} has ${champions.length} champions`);
    if (!first.includes(champions[0])) throw new Error(`${say} has a champion without the most wins`);
    if (first.length > 1) for (const { id } of first) tied.set(id, first.length);
  }
  return list.map(({ id, ...row }) => [id, { month, ...row, ...(tied.has(id) && { tied: tied.get(id)! }) }]);
}

function boutsOf(month: Month, tournaments: Lists["tournaments"]): [day: number, winner: number, loser: number][] {
  const bouts = tournaments.get(month)?.bouts;
  if (!bouts) throw new Error(`There are no bouts of ${monthText(month)}`);
  return bouts;
}

/** Reads the folder, writes the start file into it, and gives its path. */
export function buildStart(folder: string, start: string, print: (line: string) => void): string {
  const parts = /^(\d{4})-(\d{2})$/.exec(start);
  if (!parts) throw new Error(`"${start}" is not a month like 2027-01`);
  const month = Number(parts[1] + parts[2]);
  refuseRepository(folder);
  const file = readStart(JSON.stringify(build(readLists(folder), month)));
  const path = join(folder, `start-${month}.json`);
  writeFileSync(path, JSON.stringify(file));
  for (const line of totals(file)) print(line);
  return path;
}

/** A public repository keeps everything that was ever in it. */
function refuseRepository(folder: string): void {
  for (let place = realpathSync(folder); ; place = dirname(place)) {
    if (existsSync(join(place, ".git"))) throw new Error("The folder is inside a git repository, where no real names may be written");
    if (place === dirname(place)) return;
  }
}

/** Reads a saved list. The check on commits knows a file with real wrestlers by its mark, so it needs one. */
export function readMarked<Content>(path: string): Content {
  const { mark, ...content } = JSON.parse(readFileSync(path, "utf8"));
  if (mark !== MARK) throw new Error(`${basename(path)} does not have the mark of a file with real wrestlers`);
  return content;
}

function readLists(folder: string): Lists {
  const read = <Content>(name: string): Content => readMarked(join(folder, name));
  const names = readdirSync(folder).filter((name) => /^\d{6}\.json$/.test(name));
  return {
    people: read<{ people: Person[] }>("people.json").people,
    tournaments: new Map(names.map((name) => [Number(name.slice(0, 6)), read<Tournament>(name)])),
  };
}

/** What can be told in public: numbers, and nobody's name. */
function totals({ month, wrestlers, stables, others, bouts, champions, notHeld }: StartFile): string[] {
  const count = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0);
  const results = wrestlers.flatMap((who) => who.results);
  const off = wrestlers.filter(({ offList }) => offList.length > 0);
  const first = Math.min(...results.map((result) => result.month));
  return [
    `Start file of ${monthText(month)}`,
    `${wrestlers.length} wrestlers in ${stables.length} stables, ${wrestlers.filter(({ abroad }) => abroad).length} from abroad`,
    `${results.length} results since ${monthText(first)}, and none missing`,
    `${count(off.map(({ offList }) => offList.length))} tournaments missed by ${off.length} wrestler${off.length === 1 ? "" : "s"} who ${off.length === 1 ? "was" : "were"} not on the list`,
    `${wrestlers.filter((who) => who.results.length === 0).length} wrestlers on their first list`,
    `Not held: ${notHeld.map(monthText).join(", ") || "none"}`,
    `${others.length} others with ${count(others.map((one) => one.results.length))} results, without names`,
    `${count(bouts.map(({ won }) => won.length))} bouts in the last ${bouts.length} tournaments`,
    `${champions.length} past champions with ${count(champions.map(({ won }) => won.length))} championships`,
  ];
}

if (process.argv[1]?.endsWith("build-start.ts")) {
  const [folder, start] = process.argv.slice(2);
  if (!folder || !start) {
    console.error("Give the folder with the saved lists, and the month to start in, such as 2027-01.");
    process.exitCode = 1;
  } else {
    buildStart(folder, start, (line) => console.log(line));
  }
}
