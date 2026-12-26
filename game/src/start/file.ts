// The start file: one real ranking list, with everyone's true record. A tool makes it from saved
// lists (game/tools/build-start.ts), and it stays on the owner's PC. The game refuses it if an entry
// is missing, impossible or contradictory, because a small fault here would become a strange career
// many years later. docs/real-start.md describes each part.

import { DAYS } from "../world/calendar.ts";
import { compareRanks, division, DIVISION_NAMES, isSalaried, type Rank, rankText, TITLE_NAMES } from "../world/types.ts";
import { MARK } from "./mark.ts";
import { countOf, isMonth, isTournamentMonth, type Month, monthText, tournamentsFrom } from "./months.ts";

export const FORMAT = 1;
const LOWER_BOUTS = 7;
const YOUNGEST = 15;
const OLDEST = 60;

export interface StartFile {
  mark: string;
  format: number;
  source: string; // who the results come from
  month: Month; // of the ranking list, and of the first tournament to be played
  notHeld: Month[]; // tournaments that were cancelled
  stables: { name: string; master: string }[];
  /** Everyone on the ranking list, from the top. */
  wrestlers: RealWrestler[];
  /** People who had left by then, as far as today's stables and the latest bouts need them. */
  others: RealPerson[];
  /** Who beat whom in the last two years. A person is a place among the wrestlers and then the others. */
  bouts: { month: Month; won: [day: number, winner: number, loser: number][] }[];
  /** Top-division champions who had left by then, and the months they won. */
  champions: { name: string; won: Month[] }[];
}

export interface RealPerson {
  born: Month;
  joined: Month; // the first tournament, on the list or not
  stable: number | null; // its place in the file, or null if it has closed
  results: RealResult[]; // oldest first
}

export interface RealWrestler extends RealPerson {
  name: string;
  abroad: boolean;
  rank: RankNumbers;
  special?: boolean;
  offList: Month[]; // tournaments they missed because they were not on the ranking list
}

export type RankNumbers = [title: number, number: number, side: number];

export interface RealResult {
  month: Month;
  rank: RankNumbers;
  wins: number;
  losses: number;
  absences: number;
  special?: boolean;
  extra?: "won" | "lost"; // an eighth bout, outside the three numbers above
  champion?: boolean;
  tied?: number; // how many shared the most wins, for each of those who did
}

export const toRank = ([title, number, side]: RankNumbers): Rank => ({ title, number, side });

/** Reads a start file, or says what is wrong with it. */
export function readStart(text: string): StartFile {
  const file = parse(text);
  if (file.mark !== MARK) stop("it does not have the mark of a file with real wrestlers");
  if (file.format !== FORMAT) stop(`this version of the game reads format ${FORMAT}, and this is format ${file.format}`);
  if (file.source === "") stop("its source is empty");
  if (!isMonth(file.month) || file.month % 100 !== 1) {
    stop(`it starts in ${monthText(file.month)}, but a world starts with a tournament of January`);
  }
  for (const month of file.notHeld) checkMonth(month, "the tournaments that were not held");
  checkStables(file);
  if (file.wrestlers.length === 0) stop("it has no wrestlers");
  file.wrestlers.forEach((who) => checkWrestler(who, file));
  file.others.forEach((who, index) => checkPerson(who, `other ${index}`, file));
  checkList(file);
  checkTogether(file);
  checkChampions(file);
  checkPast(file.bouts.map(({ month }) => month), "bouts", file);
  file.bouts.forEach((tournament) => checkBouts(tournament, file));
  return file;
}

function stop(fault: string): never {
  throw new Error(`Start file: ${fault}`);
}

// What each part must hold. A question mark means that it may be left out.

const NUMBER = "a whole number";
const TEXT = "a text";
const FLAG = "true or false";
const LIST = "a list";
type Shape = Record<string, typeof NUMBER | typeof TEXT | typeof FLAG | typeof LIST>;

const FILE: Shape = {
  mark: TEXT, format: NUMBER, source: TEXT, month: NUMBER, notHeld: LIST, stables: LIST, wrestlers: LIST,
  others: LIST, bouts: LIST, champions: LIST,
};
const PERSON: Shape = { born: NUMBER, joined: NUMBER, results: LIST };
const RESULT: Shape = { month: NUMBER, rank: LIST, wins: NUMBER, losses: NUMBER, absences: NUMBER };
const RESULT_MORE: Shape = { special: FLAG, extra: TEXT, champion: FLAG, tied: NUMBER };

/** Checks that every part is there and of the right kind. What the parts say is checked later. */
function parse(text: string): StartFile {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    stop("it is not valid JSON");
  }
  const file = parts(value, "it", FILE);
  numbers(file.notHeld, "notHeld");
  each(file.stables, "stable", (stable, name) => parts(stable, name, { name: TEXT, master: TEXT }));
  each(file.wrestlers, "wrestler", (value, place) => {
    const who = parts(value, nameOf(value, place), { name: TEXT, abroad: FLAG, rank: LIST, offList: LIST, ...PERSON }, { special: FLAG, stable: NUMBER });
    numbers(who.offList, `${nameOf(value, place)}: offList`);
    checkRank(who.rank, nameOf(value, place));
    checkResults(who.results, nameOf(value, place));
  });
  each(file.others, "other", (value, name) => checkResults(parts(value, name, PERSON, { stable: NUMBER }).results, name));
  each(file.bouts, "tournament with bouts", (value, name) => {
    each(parts(value, name, { month: NUMBER, won: LIST }).won, `${name}, bout`, (bout, which) => numbers(bout, which, 3));
  });
  each(file.champions, "champion", (value, place) => {
    numbers(parts(value, nameOf(value, place), { name: TEXT, won: LIST }).won, nameOf(value, place));
  });
  return value as StartFile;
}

const isGroup = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Whoever an entry is about, or its place in the file if it does not say. */
const nameOf = (value: unknown, place: string): string =>
  isGroup(value) && typeof value.name === "string" && value.name !== "" ? value.name : place;

const each = (list: unknown, what: string, look: (value: unknown, name: string) => unknown): void => {
  if (Array.isArray(list)) list.forEach((value, index) => look(value, `${what} ${index}`));
};

/** The parts of one entry, once they are all there and nothing else is. */
function parts(value: unknown, name: string, needed: Shape, more: Shape = {}): Record<string, unknown> {
  if (!isGroup(value)) stop(`${name} is not a group of entries`);
  for (const part of Object.keys(value)) {
    if (!Object.hasOwn(needed, part) && !Object.hasOwn(more, part)) stop(`${name} has an unknown entry, ${part}`);
  }
  for (const [part, kind] of Object.entries({ ...needed, ...more })) {
    const found = value[part];
    if (found === undefined) {
      if (Object.hasOwn(needed, part)) stop(`${name} has no ${part}`);
    } else if (!isA(kind, found) && !(part === "stable" && found === null)) {
      stop(`${name}: ${part} is not ${kind}`);
    }
  }
  return value;
}

const isA = (kind: string, value: unknown): boolean =>
  kind === NUMBER
    ? Number.isInteger(value)
    : kind === LIST
      ? Array.isArray(value)
      : typeof value === (kind === TEXT ? "string" : "boolean");

function numbers(value: unknown, name: string, length?: number): void {
  if (!Array.isArray(value) || !value.every(Number.isInteger)) stop(`${name} is not a list of whole numbers`);
  if (length !== undefined && value.length !== length) stop(`${name} has ${value.length} numbers, not ${length}`);
}

function checkRank(value: unknown, name: string): void {
  numbers(value, `${name}: rank`, 3);
  const [title, number, side] = value as RankNumbers;
  if (!TITLE_NAMES[title] || number < 1 || (side !== 0 && side !== 1)) stop(`${name}: rank [${title}, ${number}, ${side}] does not exist`);
}

function checkResults(results: unknown, name: string): void {
  each(results, name, (value, place) => {
    const month = isGroup(value) && Number.isInteger(value.month) ? monthText(value.month as number) : place;
    checkRank(parts(value, `${name}, ${month}`, RESULT, RESULT_MORE).rank, `${name}, ${month}`);
  });
}

// What the parts say.

function checkMonth(month: Month, name: string): void {
  if (!isTournamentMonth(month)) stop(`${name}: there is no tournament in ${monthText(month)}`);
}

function checkOrder(months: readonly Month[], name: string): void {
  months.forEach((month, index) => {
    checkMonth(month, name);
    if (index > 0 && month <= months[index - 1]) stop(`${name}: ${monthText(month)} is out of order`);
  });
}

/** These months are in order, before the start, and none is of a cancelled tournament. */
function checkPast(months: readonly Month[], name: string, { month: start, notHeld }: StartFile): void {
  checkOrder(months, name);
  for (const month of months) {
    if (month >= start) stop(`${name}: ${monthText(month)} is not before the start`);
    if (notHeld.includes(month)) stop(`${name}: ${monthText(month)}, when the tournament was not held`);
  }
}

function checkStables({ stables }: StartFile): void {
  const names = new Set<string>();
  for (const { name, master } of stables) {
    if (name === "") stop("a stable has no name");
    if (master === "") stop(`the stable ${name} has no master`);
    if (names.has(name)) stop(`two stables have the name ${name}`);
    names.add(name);
  }
}

function checkPerson({ born, joined, stable, results }: RealPerson, name: string, file: StartFile): void {
  if (!isMonth(born)) stop(`${name}: born in ${monthText(born)}, which is no month`);
  checkMonth(joined, name);
  if (joined > file.month) stop(`${name}: joined in ${monthText(joined)}, after the start`);
  if (typeof stable === "number" && !file.stables[stable]) stop(`${name}: there is no stable ${stable}`);
  checkPast(results.map((result) => result.month), name, file);
  for (const result of results) checkResult(result, `${name}, ${monthText(result.month)}`);
  const [first] = results;
  if (first && first.month < joined) stop(`${name}: the result of ${monthText(first.month)} is from before they joined`);
  if (first && first.month === joined) checkEntry(first, joined, name);
}

/** A newcomer fights off the ranking list first, and is on it one tournament later. */
function checkEntry({ special }: { special?: boolean }, joined: Month, name: string): void {
  if (!special) stop(`${name}: joined in ${monthText(joined)} and is on that list, but is no special entrant`);
}

function checkResult({ rank, wins, losses, absences, extra, champion, tied }: RealResult, name: string): void {
  const bouts = isSalaried(toRank(rank)) ? DAYS : LOWER_BOUTS;
  if (wins + losses + absences !== bouts || Math.min(wins, losses, absences) < 0) {
    stop(`${name}: ${wins}-${losses}-${absences} is not a record of ${bouts} bouts`);
  }
  if (extra !== undefined && bouts === DAYS) stop(`${name}: an eighth bout, which only the lower divisions have`);
  if (extra !== undefined && !["won", "lost"].includes(extra)) stop(`${name}: an eighth bout that was "${extra}"`);
  if (tied !== undefined && tied < 2) stop(`${name}: a playoff of ${tied}`);
  if (champion && wins <= losses + absences) stop(`${name}: a champion with ${wins}-${losses}-${absences}`);
}

/** A wrestler on the list. Each tournament after the one they joined in has a result or a reason. */
function checkWrestler(who: RealWrestler, file: StartFile): void {
  const { born, joined, name, offList, rank, results, stable } = who;
  if (name === "") stop(`the wrestler at ${rankText(toRank(rank))} has no name`);
  checkPerson(who, name, file);
  if (typeof stable !== "number") stop(`${name} has no stable`);
  const age = Math.floor((countOf(joined) - countOf(born)) / 12);
  if (age < YOUNGEST) stop(`${name}: joined at ${age}, and nobody may before ${YOUNGEST}`);
  const now = Math.floor((countOf(file.month) - countOf(born)) / 12);
  if (now > OLDEST) stop(`${name}: an age of ${now}`);
  if (joined === file.month) checkEntry(who, joined, name);
  checkOrder(offList, name);
  const fought = new Set(results.map(({ month }) => month));
  const held = heldFrom(joined, file).filter((month) => month > joined || fought.has(month));
  for (const month of offList) {
    if (fought.has(month)) stop(`${name}: a result of ${monthText(month)}, and not on the list then`);
    if (!held.includes(month)) stop(`${name}: not on the list of ${monthText(month)}, which does not need a reason`);
  }
  const gap = held.find((month) => !fought.has(month) && !offList.includes(month));
  if (gap) stop(`${name}: the result of ${monthText(gap)} is missing`);
}

const heldFrom = (month: Month, file: StartFile): Month[] =>
  tournamentsFrom(month, file.month).filter((one) => !file.notHeld.includes(one));

function checkList({ wrestlers }: StartFile): void {
  const names = new Set<string>();
  wrestlers.forEach((who, index) => {
    if (names.has(who.name)) stop(`two wrestlers have the name ${who.name}`);
    names.add(who.name);
    const above = wrestlers[index - 1] ?? { ...who, rank: [who.rank[0], 0, 0] };
    const [high, rank] = [toRank(above.rank), toRank(who.rank)];
    const order = compareRanks(high, rank);
    if (order > 0) stop(`${who.name} is out of order at ${rankText(rank)}`);
    if (order === 0 && !who.special && !above.special) stop(`${above.name} and ${who.name} both hold ${rankText(rank)}`);
    const next = high.title === rank.title ? high.number + 1 : 1;
    if (rank.number > next) stop(`nobody holds ${TITLE_NAMES[rank.title]} ${next}`);
  });
}

interface Shown {
  name: string;
  result: RealResult;
}

/** Across everyone: who held a rank, who won a division, and who shared the most wins in it. */
function checkTogether(file: StartFile): void {
  const holders = new Map<string, string>();
  const champions = new Map<string, string>();
  const divisions = new Map<string, Shown[]>();
  const take = (taken: Map<string, string>, what: string, month: Month, name: string, verb: string) => {
    const key = `${month} ${what}`;
    const other = taken.get(key);
    if (other !== undefined) stop(`in ${monthText(month)}, ${other} and ${name} both ${verb} ${what}`);
    taken.set(key, name);
  };
  everyone(file).forEach(({ results }, person) => {
    const name = personName(file, person);
    for (const result of results) {
      const { month, rank, special, champion } = result;
      const where = DIVISION_NAMES[division(toRank(rank))];
      if (!special) take(holders, rankText(toRank(rank)), month, name, "held");
      if (champion) take(champions, where, month, name, "won");
      const key = `${monthText(month)}, ${where}`;
      const shown = divisions.get(key);
      if (shown) shown.push({ name, result });
      else divisions.set(key, [{ name, result }]);
    }
  });
  const recent = file.bouts.at(0)?.month ?? file.month; // from here on, everyone is in the file
  for (const [where, shown] of divisions) checkMostWins(where, shown, shown[0].result.month >= recent);
}

/** A champion and those in a playoff won the most bouts of their division. */
function checkMostWins(where: string, shown: readonly Shown[], isWhole: boolean): void {
  const best = shown.reduce((one, other) => (other.result.wins > one.result.wins ? other : one));
  const tied = shown.filter(({ result }) => result.tied !== undefined);
  const short = [...tied, ...shown.filter(({ result }) => result.champion)].find(({ result }) => result.wins < best.result.wins);
  if (short) stop(`${where}: ${short.name} was first with fewer wins than ${best.name}`);
  const said = [...new Set(tied.map(({ result }) => result.tied!))].sort((a, b) => a - b);
  const isRight = said.length === 0 || (said.length === 1 && (isWhole ? tied.length === said[0] : tied.length <= said[0]));
  if (!isRight) stop(`${where}: a playoff of ${said.join(" and ")}, with ${tied.length} of them in the file`);
}

/** Each tournament since the first result in the file has one champion, active or not. */
function checkChampions(file: StartFile): void {
  const winners = new Map<Month, string>();
  for (const { name, results } of file.wrestlers) {
    for (const { month, rank, champion } of results) {
      if (champion && division(toRank(rank)) === 0) winners.set(month, name);
    }
  }
  file.champions.forEach(({ name, won }, index) => {
    if (name === "") stop(`champion ${index} has no name`);
    if (won.length === 0) stop(`${name} has no championship`);
    checkPast(won, name, file);
    for (const month of won) {
      const other = winners.get(month);
      if (other !== undefined) stop(`in ${monthText(month)}, ${other} and ${name} both won ${DIVISION_NAMES[0]}`);
      winners.set(month, name);
    }
  });
  const first = Math.min(...file.wrestlers.map(({ results }) => results.at(0)?.month ?? file.month));
  const nobody = heldFrom(first, file).find((month) => !winners.has(month));
  if (nobody) stop(`nobody won ${DIVISION_NAMES[0]} in ${monthText(nobody)}`);
}

const everyone = ({ wrestlers, others }: StartFile): RealPerson[] => [...wrestlers, ...others];

const personName = ({ wrestlers }: StartFile, person: number): string =>
  wrestlers[person]?.name ?? `other ${person - wrestlers.length}`;

function checkBouts({ month, won }: StartFile["bouts"][0], file: StartFile): void {
  const people = everyone(file);
  const where = `bouts of ${monthText(month)}`;
  const busy = new Set<string>();
  const met = new Set<string>();
  const counts = new Map<number, [won: number, lost: number]>();
  for (const [day, ...both] of won) {
    if (day < 1 || day > DAYS) stop(`${where}: a bout on day ${day}`);
    if (both[0] === both[1]) stop(`${where}: ${personName(file, both[0])} fights themselves`);
    both.forEach((person, hasLost) => {
      if (!people[person]) stop(`${where}: there is no person ${person}`);
      const name = personName(file, person);
      if (busy.has(`${person} on ${day}`)) stop(`${where}: ${name} has two bouts on day ${day}`);
      busy.add(`${person} on ${day}`);
      const count = counts.get(person) ?? [0, 0];
      count[hasLost]++;
      counts.set(person, count);
    });
    const pair = [...both].sort((a, b) => a - b).join();
    if (met.has(pair)) stop(`${where}: ${both.map((person) => personName(file, person)).join(" and ")} meet twice`);
    met.add(pair);
  }
  for (const [person, [wins, losses]] of counts) {
    const name = personName(file, person);
    const result = people[person].results.find((one) => one.month === month);
    if (!result) return stop(`${where}: ${name} has no result in that tournament`);
    // Wins and losses by default are in the record and not among the bouts.
    if (wins > result.wins + (result.extra === "won" ? 1 : 0)) stop(`${where}: ${name} has more wins than in the record`);
    if (losses > result.losses + (result.extra === "lost" ? 1 : 0)) stop(`${where}: ${name} has more losses than in the record`);
  }
}
