// Finds out whether a setting matters: changes it, and plays tournaments until something differs.
// Some settings are odds for rare situations, so the worlds here are arranged to be full of them.

import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { specialRank } from "../src/careers/recruits.ts";
import { makeList } from "../src/ranking/list.ts";
import { mixer } from "../src/realism/fingerprint.ts";
import type { StartFile } from "../src/start/file.ts";
import { realWorld } from "../src/start/real.ts";
import { type Luck, luck } from "../src/world/luck.ts";
import type { Settings } from "../src/world/settings.ts";
import { newWorld } from "../src/world/start.ts";
import type { World } from "../src/world/state.ts";
import { division, type Rank, type Result, TITLE } from "../src/world/types.ts";
import { datesOf, playTournament } from "../src/world/world.ts";
import { settings } from "./help.ts";
import { fileOf, invented } from "./invented.ts";

type Part = number | Part[] | { [name: string]: Part };

/** The path of every number in the settings, such as ranking.sizes.0. */
export function paths(part: Part = settings() as unknown as Part, name = ""): string[] {
  if (typeof part === "number") return [name];
  return Object.entries(part).flatMap(([key, below]) => paths(below, name ? `${name}.${key}` : key));
}

/** The settings with one number changed: odds to the far side, and any other number a little. */
export function changed(path: string): Settings {
  const copy = settings();
  const keys = path.split(".");
  const last = keys.pop()!;
  let group = copy as unknown as { [name: string]: Part };
  for (const key of keys) group = group[key] as { [name: string]: Part };
  const value = group[last] as number;
  // If nearly everyone were hurt, nobody would be left to fight, so those odds change less.
  if (keys[0] === "estimate") group[last] = value + 1; // points of level, and places
  else if (value <= 1 && ["injuries", "withdrawing"].includes(keys[0]!)) group[last] = value * (value < 0.5 ? 3 : 0.5);
  else if (value >= 0 && value <= 1) group[last] = value < 0.5 ? 0.95 : 0.05;
  else if (keys[0] === "opponents") group[last] = 2 * value; // weights, where one more changes little
  else group[last] = Number.isInteger(value) ? value + 1 : value * 0.7;
  return copy;
}

/** A world where rare situations are common. Each number gives other ones. */
export function arranged(number: number, rules: Settings): World {
  const world = newWorld(number, rules);
  const source = luck(number, "arranged", 0);
  world.tournament = number % 6;
  arrangeTop(world, source);
  for (const stable of world.stables) stable.fame = 10 * source.below(10);
  const first = datesOf(world)[0]!;
  if (number % 4 === 1) {
    // Without one maegashira, someone from juryo must visit the top division every day.
    world.wrestlers[world.list[30]!.id]!.left = { date: first, reason: "another path" };
  }
  for (const { id, rank } of world.list) {
    const who = world.wrestlers[id]!;
    const months = 12 * (first.year - 15) - source.below(12 * 38); // aged 15 to 52
    who.birth = { year: Math.floor(months / 12), month: 1 + (months % 12) };
    const isRunning = rank.title > TITLE.yokozuna && rank.title <= TITLE.komusubi; // for promotion
    const change = isRunning ? 25 : 25 * source.normal();
    who.level = Math.min(250, Math.max(1, who.level + change));
    who.best = who.level + 15 * source.below(4);
    who.lostSalary = division(rank) > 1 ? source.below(8) : 0;
    if (rank.title === TITLE.yokozuna) who.pressure = source.below(9);
    if (rank.title === TITLE.ozeki) who.danger = source.chance(0.5);
    const isNew = source.chance(0.3);
    who.results = pastResults(rank, isNew ? 1 : 8, first.year, source);
    who.returning = rank.title === TITLE.sekiwake && who.results.at(-1)!.rank.title === TITLE.ozeki;
  }
  return world;
}

/** None to three yokozuna, one to five ozeki and up to five of each rank below, then maegashira. */
function arrangeTop({ list }: World, source: Luck): void {
  const sizes: [title: number, size: number][] = [
    [TITLE.yokozuna, source.chance(0.5) ? 0 : 1 + source.below(3)],
    [TITLE.ozeki, 1 + source.below(5)],
    [TITLE.sekiwake, 2 + source.below(4)],
    [TITLE.komusubi, 2 + source.below(4)],
  ];
  const ranks = sizes.flatMap(([title, size]) => Array.from({ length: size }, (_, i) => rankAt(title, i)));
  for (let i = 0; ranks.length < 42; i++) ranks.push(rankAt(TITLE.maegashira, i));
  ranks.forEach((rank, place) => (list[place]!.rank = rank));
}

const rankAt = (title: number, place: number): Rank => ({
  title,
  number: 1 + Math.floor(place / 2),
  side: place % 2,
});

/** Results that bring promotions close: good ones at the top, with titles, and any others below. */
function pastResults(rank: Rank, count: number, year: number, source: Luck): Result[] {
  const isTop = rank.title <= TITLE.komusubi;
  const isRising = isTop && rank.title > TITLE.ozeki;
  const cameFrom = isRising && source.chance(0.6) ? TITLE.maegashira : rank.title;
  const isDropped = isRising && source.chance(0.2);
  const bouts = division(rank) < 2 ? 15 : 7;
  return Array.from({ length: count }, (_, i) => {
    const champion = isTop && source.chance(0.4);
    const wins = isTop ? (champion ? 12 : 9) + source.below(3) : source.below(bouts + 1);
    const title = i < count - 1 ? cameFrom : isDropped ? TITLE.ozeki : rank.title;
    return {
      date: { year: year - 2 + Math.floor(i / 6), month: 1 + 2 * (i % 6), day: 10 },
      rank: { ...rank, title },
      special: false,
      wins,
      losses: bouts - wins,
      absences: 0,
      extra: "",
      champion,
      playoff: false,
    };
  });
}

/** What one tournament did to a world, as a short text. */
export function glance(world: World): string {
  const { outcome, decisions } = playTournament(world);
  const mix = mixer();
  mix.add(world.list);
  mix.add([...outcome.tallies.values()]);
  mix.add(decisions);
  mix.add(world.stables);
  mix.add(world.choices);
  for (const { results: _, diary, ...who } of world.wrestlers) {
    mix.add(who);
    mix.add(diary);
  }
  return mix.result();
}

const WORLDS = 1000; // enough for the rarest odds, such as leaving after an injury at 25
const originals: string[] = [];

/** What an arranged world gave the ranking, and the list that came of it. */
interface Ranked {
  makeAgain: (rules: Settings) => string;
  original: string;
}
const ranked: Ranked[] = [];

function ranking(number: number): Ranked {
  const world = arranged(number, settings());
  const committee = [world.seed, "committee", world.tournament] as const;
  const before = world.wrestlers.map(({ danger, returning }) => ({ danger, returning }));
  const { entrants, joined, list, decisions } = playTournament(world);
  const people = entrants.map(({ id }) => ({ ...world.wrestlers[id]!, ...(before[id] ?? { danger: false, returning: false }) }));
  const newcomers = joined.filter((id) => !specialRank(world.wrestlers[id]!));
  const makeAgain = ({ ranking: rules }: Settings) => {
    const made = makeList(people, newcomers, luck(...committee), rules);
    return JSON.stringify([made.places, made.decisions]);
  };
  const original = JSON.stringify([list, decisions]);
  if (makeAgain(settings()) !== original) throw new Error("The list made again is not the world's own");
  return { makeAgain, original };
}

/** What the game thinks of the wrestlers of a real start. Only that uses the settings of the estimate. */
const start = { file: null as StartFile | null, original: "" };
function guesses(rules: Settings): string {
  start.file ??= fileOf(invented(3));
  return JSON.stringify(realWorld(1, start.file, rules).wrestlers.map(({ level, best }) => [level, best]));
}

/** The first arranged world that a changed setting makes different, or -1 if none does. */
export function firstDifference(path: string): number {
  const rules = changed(path);
  if (path.startsWith("estimate.")) {
    start.original ||= guesses(settings());
    return guesses(rules) === start.original ? -1 : 0;
  }
  // Most settings are odds of the ranking, which only the list depends on. Making just the list again
  // is much quicker than playing on. The sizes of the divisions still go the long way.
  if (path.startsWith("ranking.") && !path.startsWith("ranking.sizes")) {
    for (let i = 0; i < WORLDS; i++) {
      const { makeAgain, original } = (ranked[i] ??= ranking(i));
      if (makeAgain(rules) !== original) return i;
    }
    return -1;
  }
  for (let i = 0; i < WORLDS; i++) {
    originals[i] ??= glance(arranged(i, settings()));
    if (glance(arranged(i, rules)) !== originals[i]) return i;
  }
  return -1;
}

/** The settings that change nothing. Several workers share the search, because it is long. */
export async function withoutEffect(all: readonly string[], workers: number): Promise<string[]> {
  const share = (_: unknown, i: number) =>
    new Promise<string[]>((resolve, reject) => {
      const part = all.filter((_, index) => index % workers === i);
      const worker = new Worker(new URL(import.meta.url), { workerData: { part } });
      worker.once("message", resolve);
      worker.once("error", reject);
    });
  return (await Promise.all(Array.from({ length: workers }, share))).flat();
}

if (!isMainThread) {
  const { part } = workerData as { part: string[] };
  parentPort!.postMessage(part.filter((path) => firstDifference(path) < 0));
}
