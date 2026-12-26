// Counts the absences in many worlds, for the tests that compare them with real sumo. It looks only
// at the bouts, the records and the diaries, and shares no code with the world report.

import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { chanceToWin } from "../src/bouts/odds.ts";
import { guard } from "../src/realism/guard.ts";
import { newWorld } from "../src/world/start.ts";
import { division, isSalaried, TITLE } from "../src/world/types.ts";
import { playTournament } from "../src/world/world.ts";
import { settings } from "./help.ts";

const WORLDS = 8;
const YEARS = 30;
const START_UP = 10; // years, enough for absences to settle

/** How often something happened, and out of how many. */
export class Counts {
  readonly #counts: Map<string, [count: number, of: number]>;
  constructor(entries: Iterable<[string, [number, number]]> = []) {
    this.#counts = new Map(entries);
  }
  add(name: string, count: number | boolean, of = 1): void {
    const [before, all] = this.#counts.get(name) ?? [0, 0];
    this.#counts.set(name, [before + Number(count), all + of]);
  }
  of = (name: string): number => this.#counts.get(name)?.[1] ?? 0;
  /** The share, or 0 if there was nothing to count. */
  share = (name: string): number => {
    const [count, of] = this.#counts.get(name) ?? [0, 0];
    return of > 0 ? count / of : 0;
  };
  entries = () => [...this.#counts];
}

/** One wrestler's history of absences. */
interface History {
  absences: number; // before this tournament, where missing several in a row is one
  since: number; // full tournaments since the latest
  out: { age: number } | null; // absent, and without a bout since
}

function countWorld(seed: number): [string, [number, number]][] {
  const world = newWorld(seed, settings());
  const counts = new Counts();
  const histories = new Map<number, History>();
  for (let tournament = 0; tournament < 6 * YEARS; tournament++) {
    const isCounted = tournament >= 6 * START_UP;
    const before = new Map(world.wrestlers.map(({ id, level, form, danger }) => [id, { level, form, danger }]));
    const played = playTournament(world);
    guard(world, played);
    const { entrants, outcome } = played;
    const strength = (id: number) => before.get(id) ?? world.wrestlers[id]!; // a recruit has no history

    const own = new Map(entrants.map(({ id }) => [id, [] as { day: number; won: boolean; byDefault: boolean; against: number }[]]));
    for (const { day, east, west, winner, byDefault } of outcome.bouts) {
      own.get(east)!.push({ day, won: winner === east, byDefault, against: west });
      own.get(west)!.push({ day, won: winner === west, byDefault, against: east });
    }

    for (const { id, rank } of entrants) {
      const who = world.wrestlers[id]!;
      const history = histories.get(id) ?? { absences: 0, since: Infinity, out: null };
      histories.set(id, history);
      const bouts = own.get(id)!;
      const { wins, losses, absences } = outcome.tallies.get(id)!;
      const add = (name: string, count: number | boolean, of = 1) => isCounted && counts.add(name, count, of);
      const lost = bouts.filter(({ byDefault, won }) => byDefault && !won);
      const isAbsent = absences > 0 || lost.length > 0;
      const isNew = isAbsent && !(history.out && wins + losses === 0);
      const age = who.diary.at(-1)?.age ?? 0;

      if (rank.title > TITLE.ozeki) {
        add(`dropping out ${division(rank)}`, lost.length, bouts.filter(({ byDefault }) => !byDefault).length);
        for (const { day } of lost) {
          add("after a loss", !bouts.findLast((bout) => bout.day < day)!.won);
          add("back again", bouts.some((bout) => bout.day > day));
        }
      }
      if (isSalaried(rank) && !history.out) {
        const group = history.absences === 0 ? "none" : history.absences >= 4 ? "many" : "some";
        add(`absent after ${group} before`, isNew);
      }
      if (rank.title <= TITLE.maegashira) add("top division", absences > 0);
      if (rank.title === TITLE.yokozuna) {
        add("yokozuna", absences > 0);
        add("yokozuna all", absences === 15);
        const early = bouts.filter(({ day }) => day <= 5);
        const isLosing = early.length === 5 && 2 * early.filter(({ won }) => won).length < 5;
        if (isLosing && !lost.some(({ day }) => day <= 5)) add("losing yokozuna", isAbsent);
      }
      if (rank.title === TITLE.ozeki && wins < 8) {
        const { danger } = before.get(id)!;
        add(danger ? "losing ozeki in danger" : "losing ozeki", absences > 0);
      }
      if (rank.title === TITLE.ozeki && before.get(id)!.danger) {
        const causes = who.diary.filter(({ turn, date }) => turn === "absent" && date.year === played.date.year && date.month === played.date.month);
        const choice = causes.flatMap((entry) => entry.causes).find(({ why }) => why === "withdrew");
        if (choice?.why === "withdrew") add("ozeki in danger quits too soon", choice.losses < 8);
      }

      // How they do against what their level alone says, in the first tournaments after an absence.
      const when = history.since < 2 ? "soon after" : history.since === 6 ? "a year after" : "";
      if (when) {
        for (const { against, won, byDefault } of bouts) {
          if (!byDefault) add(when, Number(won) - chanceToWin(strength(id), strength(against), world.settings.bouts));
        }
      }

      const fought = bouts.filter(({ byDefault }) => !byDefault);
      const lastOut = isAbsent ? Math.max(0, ...lost.map(({ day }) => day)) : 0;
      if (history.out && fought.length > 0) {
        add(`never again ${group(history.out.age)}`, 0);
        add("never again", 0);
        history.out = null;
      }
      if (isNew) {
        history.absences++;
        // Someone back in the same tournament has fought again already.
        if (fought.some(({ day }) => day > lastOut) && lost.length > 0) {
          add(`never again ${group(age)}`, 0);
          add("never again", 0);
        } else history.out = { age };
      }
      if (isAbsent) history.since = 0;
      else history.since++;
    }
    for (const id of played.left) {
      const history = histories.get(id);
      if (!history?.out || !isCounted) continue;
      counts.add(`never again ${group(history.out.age)}`, 1);
      counts.add("never again", 1);
    }
  }
  return counts.entries();
}

const group = (age: number): string => (age < 30 ? "under 30" : age > 36 ? "over 36" : "between");

/** The counts of eight worlds together. Four run at a time. */
export async function countAbsences(first = 1): Promise<Counts> {
  const seeds = Array.from({ length: WORLDS }, (_, i) => first + i);
  const all = new Counts();
  const queue = seeds.values();
  const work = async () => {
    for (const seed of queue) {
      const entries = await new Promise<[string, [number, number]][]>((resolve, reject) => {
        const thread = new Worker(new URL(import.meta.url), { workerData: { seed } });
        thread.once("message", resolve);
        thread.once("error", reject);
      });
      for (const [name, [count, of]] of entries) all.add(name, count, of);
    }
  };
  await Promise.all([work(), work(), work(), work()]);
  return all;
}

if (!isMainThread) parentPort!.postMessage(countWorld((workerData as { seed: number }).seed));
