// Starts worlds from a real ranking list and compares where everyone ends with a later real list:
//
//   node game/tools/forecast.ts FOLDER/start-202001.json FOLDER/202611.json
//
// Both files hold real names, so they stay outside this repository. The tool writes no file, and its
// answer is totals only, which may go into a pull request. When it stops at a faulty file, the message
// can name a real person, so keep that out of tickets. docs/real-start.md describes the files.

import { readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { isMainThread, parentPort, workerData } from "node:worker_threads";
import { compareForecast, type Miss, type PlaceOrNot } from "../src/start/forecast.ts";
import { readStart, type RealWrestler, toRank } from "../src/start/file.ts";
import { SOURCE } from "../src/start/mark.ts";
import { countOf, type Month, monthText } from "../src/start/months.ts";
import { realWorld } from "../src/start/real.ts";
import { TOURNAMENTS_A_YEAR } from "../src/world/calendar.ts";
import { readSettings } from "../src/world/settings.ts";
import { compareRanks, isSalaried } from "../src/world/types.ts";
import { playTournament } from "../src/world/world.ts";
import { type Person, readMarked, type Tournament } from "./build-start.ts";
import { inThreads } from "./threads.ts";

export interface Question {
  start: string; // the path of a start file
  list: string; // the path of a later saved list, with people.json next to it
  worlds: number;
  seed: number; // of the first world
}

interface Job {
  start: string;
  seed: number;
  tournaments: number;
}

const settings = () => readSettings(readFileSync(new URL("../settings.json", import.meta.url), "utf8"));

/** Prints how far the game and "nobody moves" miss, for everyone and for those with a salary at the start. */
export async function forecast({ start, list, worlds, seed }: Question, print: (line: string) => void): Promise<Miss[]> {
  if (!Number.isInteger(worlds) || worlds < 1) throw new Error("A forecast needs at least 1 world");
  if (!Number.isInteger(seed)) throw new Error("The seed must be a whole number");
  const file = readStart(readFileSync(start, "utf8"));
  const end = monthOf(list);
  if (end <= file.month) throw new Error(`${monthText(end)} is not after ${monthText(file.month)}`);
  const tournaments = ((countOf(end) - countOf(file.month)) * TOURNAMENTS_A_YEAR) / 12;

  const real = realPlaces(file.wrestlers, list);
  const jobs = Array.from({ length: worlds }, (_, i): Job => ({ start, seed: seed + i, tournaments }));
  const ends = await inThreads<Job, PlaceOrNot[]>(import.meta.url, jobs);

  const { estimate } = settings();
  const isPaid = (place: number) => isSalaried(toRank(file.wrestlers[place].rank));
  const misses = [() => true, isPaid].map((isWanted) => compareForecast(real, ends, isWanted, estimate));
  print(`Forecast from ${monthText(file.month)} to ${monthText(end)}, ${worlds} worlds from seed ${seed}`);
  ["Everyone", "With a salary at the start"].forEach((name, index) => print(`${name}: ${told(misses[index])}`));
  print(`The results come from ${SOURCE}`);
  return misses;
}

const told = ({ wrestlers, stayed, leftReally, leftInGame, nobodyMoves, game, oneWorld }: Miss): string =>
  [
    `${stayed} of ${wrestlers} still there`,
    `${percent(leftReally)} left, and ${percent(leftInGame)} in the game`,
    `average miss ${game.toFixed(1)} points, nobody moves ${nobodyMoves.toFixed(1)}, so ${((100 * game) / nobodyMoves).toFixed(1)}% of it`,
    `one world alone ${oneWorld.toFixed(1)}`,
  ].join("; ");

const percent = (share: number): string => `${Math.round(100 * share)}%`;

function monthOf(list: string): Month {
  const name = /^(\d{6})\.json$/.exec(basename(list));
  if (!name) throw new Error(`${basename(list)} is not the name of a saved list, such as 202611.json`);
  return Number(name[1]);
}

/** The start file has no numbers for people, so they are found by name, birth and first tournament. */
const keyOf = ({ name, born, joined }: Pick<Person, "name" | "born" | "joined">): string => JSON.stringify([name, born, joined]);

/** The place of each wrestler of a start file on a later saved list, or null for those who have left. */
function realPlaces(wrestlers: readonly RealWrestler[], path: string): PlaceOrNot[] {
  const { people } = readMarked<{ people: Person[] }>(join(dirname(path), "people.json"));
  const ids = new Map(people.map((one) => [keyOf(one), one.id]));
  const { list } = readMarked<Tournament>(path);
  const sorted = [...list].sort((a, b) => compareRanks(toRank(a.rank), toRank(b.rank)));
  const places = new Map(sorted.map(({ id }, place) => [id, place]));
  // Someone who is not found would count as having left, and make the answer wrong without a word.
  const known = new Set(people.map(({ id }) => id));
  refuseSome(wrestlers.filter((who) => !ids.has(keyOf(who))).length, "of the start file");
  refuseSome(list.filter(({ id }) => !known.has(id)).length, "of the later list");
  return wrestlers.map((who) => places.get(ids.get(keyOf(who))!) ?? null);
}

function refuseSome(count: number, whose: string): void {
  if (count > 0) throw new Error(`${count} people ${whose} are not in people.json. Build the start file again from the same lists`);
}

/** Everyone's place in a world after some tournaments, for those who were there at the start. */
function run({ start, seed, tournaments }: Job): PlaceOrNot[] {
  const file = readStart(readFileSync(start, "utf8"));
  const world = realWorld(seed, file, settings());
  for (let i = 0; i < tournaments; i++) playTournament(world);
  const places: PlaceOrNot[] = file.wrestlers.map(() => null);
  world.list.forEach(({ id }, place) => {
    if (id < places.length) places[id] = place;
  });
  return places;
}

if (!isMainThread) {
  parentPort?.postMessage(run(workerData as Job));
} else if (process.argv[1]?.endsWith("forecast.ts")) {
  const { values, positionals } = parseArgs({
    options: { worlds: { type: "string", default: "40" }, seed: { type: "string", default: "1" } },
    allowPositionals: true,
  });
  const [start, list] = positionals;
  if (!start || !list) {
    console.error("Give a start file and a later saved list, such as FOLDER/start-202001.json FOLDER/202611.json");
    process.exitCode = 1;
  } else {
    await forecast({ start, list, worlds: Number(values.worlds), seed: Number(values.seed) }, (line) => console.log(line));
  }
}
