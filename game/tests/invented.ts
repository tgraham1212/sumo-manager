// Invented lists in the shape of the real ones, made from a generated world. The real lists and the
// real start file never leave the owner's PC, so the tests on GitHub use these.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ABROAD } from "../src/careers/recruits.ts";
import { type Month, monthText } from "../src/start/months.ts";
import type { World } from "../src/world/state.ts";
import { type DateOnly, isSalaried, type Rank, type Result } from "../src/world/types.ts";
import type { Lists, Row, Tournament } from "../tools/build-start.ts";
import { runYears, settings } from "./help.ts";

/** The first tournament after the invented past, and one inside it that was not held. */
export const START = 202701;
export const NOT_HELD = 202005;

export interface Invented {
  world: World; // the truth, with everything that a list does not show
  lists: Lists;
  /** Someone who was not on the list twice. */
  gap: { id: number; months: Month[] };
}

/** Eight years of a generated world, up to January 2027. */
export function invented(seed: number): Invented {
  const rules = settings();
  rules.start.year = 2019;
  const { world, played } = runYears(seed, 8, rules);
  const months = played.map(({ date }) => monthOf(date));
  const tournaments = new Map<Month, Tournament>(months.map((month) => [month, { list: [], bouts: [] }]));
  for (const { id, results } of world.wrestlers) {
    for (const result of results) tournaments.get(monthOf(result.date))!.list.push(rowOf(id, result));
  }
  played.forEach(({ outcome }, index) => {
    tournaments.get(months[index]!)!.bouts = outcome.bouts
      .filter(({ byDefault }) => !byDefault)
      .map(({ day, east, west, winner }) => [day, winner, winner === east ? west : east]);
  });
  tournaments.set(START, {
    list: world.list
      .filter(({ id }) => !world.wrestlers[id]!.left)
      .map(({ id, rank, special }) => ({ id, rank: numbersOf(rank), wins: 0, losses: 0, absences: 0, ...(special && { special }) })),
  });
  closeRanks(tournaments.get(START)!.list);
  tournaments.delete(NOT_HELD);

  const gone = world.wrestlers.find(({ left, results }) => !left && results.length === 48 && results.every(({ rank }) => !isSalaried(rank)))!;
  const gap = { id: gone.id, months: [202505, 202507] };
  for (const month of gap.months) {
    const { list, bouts } = tournaments.get(month)!;
    list.splice(list.findIndex(({ id }) => id === gap.id), 1);
    tournaments.get(month)!.bouts = bouts!.filter((bout) => !bout.slice(1).includes(gap.id));
  }
  const people = world.wrestlers.map(({ id, name, birth, joined, route, stable }) => ({
    id,
    name,
    born: monthOf(birth),
    joined: tournamentAfter(monthOf(joined)),
    abroad: route === ABROAD,
    stable: world.stables[stable]!.name,
  }));
  return { world, lists: { people, tournaments }, gap };
}

export const monthOf = ({ year, month }: Pick<DateOnly, "year" | "month">): Month => 100 * year + month;

/** The invented start lets people join in any month, and real sumo does not. */
const tournamentAfter = (month: Month): Month => (month % 2 === 1 ? month : month % 100 === 12 ? month + 89 : month + 1);

const numbersOf = ({ title, number, side }: Rank): Row["rank"] => [title, number, side];

const rowOf = (id: number, { rank, special, wins, losses, absences, extra, champion }: Result): Row => ({
  id,
  rank: numbersOf(rank),
  wins,
  losses,
  absences,
  ...(special && { special }),
  ...(extra && { extra }),
  ...(champion && { champion }),
});

/** Those who retired after the last list was made leave holes in it. Everyone below moves up. */
function closeRanks(list: Row[]): void {
  const next = new Map<number, number>();
  for (const row of list) {
    if (row.special) continue;
    const title = row.rank[0];
    const place = next.get(title) ?? 0;
    next.set(title, place + 1);
    row.rank = [title, 1 + Math.floor(place / 2), place % 2];
  }
}

/** Runs something with a folder that holds these lists, and deletes the folder afterwards. */
export function withFolder<Answer>({ people, tournaments }: Lists, use: (folder: string) => Answer): Answer {
  const top = mkdtempSync(join(tmpdir(), "invented-lists-"));
  const folder = join(top, "lists");
  try {
    mkdirSync(folder);
    writeLists(folder, { people, tournaments });
    return use(folder);
  } finally {
    rmSync(top, { recursive: true });
  }
}

export function writeLists(folder: string, { people, tournaments }: Lists): void {
  writeFileSync(join(folder, "people.json"), JSON.stringify(people));
  for (const [month, tournament] of tournaments) {
    writeFileSync(join(folder, `${month}.json`), JSON.stringify(tournament));
  }
}

export const START_TEXT = monthText(START);
