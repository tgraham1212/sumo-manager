// Invented lists in the shape of the real ones, made from a generated world. The real lists and the
// real start file never leave the owner's PC, so the tests on GitHub use these.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ABROAD } from "../src/careers/recruits.ts";
import { readStart, type StartFile } from "../src/start/file.ts";
import { MARK } from "../src/start/mark.ts";
import type { Month } from "../src/start/months.ts";
import type { World } from "../src/world/state.ts";
import { type DateOnly, isSalaried, type Rank, type Result } from "../src/world/types.ts";
import { build, type Lists, type Row, type Tournament } from "../tools/build-start.ts";
import { runYears, settings } from "./help.ts";

/** Tournaments that were not held. The invented past skips them if it reaches that far. */
export const NOT_HELD = 202005;
const ALSO_NOT_HELD = 201103;

export interface Invented {
  world: World; // the truth, with everything that a list does not show
  lists: Lists;
  start: Month; // the first tournament after the past
  /** Someone who was not on the list twice. */
  gap: { id: number; months: Month[] };
}

/** Some years of a generated world, by default the eight up to January 2027. */
export function invented(seed: number, from = 2019, years = 8, look?: (world: World) => void): Invented {
  const rules = settings();
  rules.start.year = from;
  const { world, played } = runYears(seed, years, rules, look);
  const start = 100 * (from + years) + 1;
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
  tournaments.set(start, {
    list: world.list
      .filter(({ id }) => !world.wrestlers[id]!.left)
      .map(({ id, rank, special }) => ({ id, rank: numbersOf(rank), wins: 0, losses: 0, absences: 0, ...(special && { special }) })),
  });
  closeRanks(tournaments.get(start)!.list);
  for (const month of [NOT_HELD, ALSO_NOT_HELD]) tournaments.delete(month);

  const gone = world.wrestlers.find(
    ({ left, results }) => !left && results.length >= 48 && results.every(({ rank, champion }) => !isSalaried(rank) && !champion),
  )!;
  const gap = { id: gone.id, months: [start - 196, start - 194] };
  for (const month of gap.months) {
    const { list, bouts } = tournaments.get(month)!;
    list.splice(list.findIndex(({ id }) => id === gap.id), 1);
    tournaments.get(month)!.bouts = bouts!.filter((bout) => !bout.slice(1).includes(gap.id));
  }
  const people = world.wrestlers.map(({ id, name, birth, joined, route, stable }) => ({
    id,
    name,
    born: monthOf(birth),
    // Those who were there at the start have no results from before it, as if they had just joined.
    joined: Math.max(tournamentAfter(monthOf(joined)), 100 * (from - 1) + 11),
    abroad: route === ABROAD,
    stable: world.stables[stable]!.name,
  }));
  return { world, lists: { people, tournaments }, start, gap };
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

/** Runs something with a folder that holds these lists, and deletes the folder once it is done. */
export function withFolder<Answer>({ people, tournaments }: Lists, use: (folder: string) => Answer): Answer {
  const top = mkdtempSync(join(tmpdir(), "invented-lists-"));
  const folder = join(top, "lists");
  const clean = () => rmSync(top, { recursive: true });
  let isLater = false;
  try {
    mkdirSync(folder);
    writeLists(folder, { people, tournaments });
    const answer = use(folder);
    isLater = answer instanceof Promise;
    return isLater ? ((answer as Promise<unknown>).finally(clean) as Answer) : answer;
  } finally {
    if (!isLater) clean();
  }
}

export function writeLists(folder: string, { people, tournaments }: Lists): void {
  writeFileSync(join(folder, "people.json"), JSON.stringify({ mark: MARK, people }));
  for (const [month, tournament] of tournaments) {
    writeFileSync(join(folder, `${month}.json`), JSON.stringify({ mark: MARK, ...tournament }));
  }
}

/** The start file of these lists, as the game reads it. */
export const fileOf = ({ lists, start }: Invented): StartFile => readStart(JSON.stringify(build(lists, start)));
