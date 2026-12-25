// Runs worlds in threads of their own, so that several can run at the same time. A thread sends back
// only small notes and a few careers, because a whole world is too large to send.

import { readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { BROKEN, IMPOSSIBLE } from "../src/realism/broken.ts";
import type { RunNotes } from "../src/realism/facts.ts";
import { guard } from "../src/realism/guard.ts";
import { type Note, note, reigns } from "../src/realism/notes.ts";
import { pickCareers, tellCareer, type Told } from "../src/stories/tell.ts";
import { TOURNAMENTS_A_YEAR } from "../src/world/calendar.ts";
import { readSettings } from "../src/world/settings.ts";
import { newWorld } from "../src/world/start.ts";
import { playTournament } from "../src/world/world.ts";

export interface Job {
  seed: number;
  years: number;
  broken?: string; // the name of a world broken on purpose
  careersAfter?: number; // tell careers that began after this many years
}

export interface Finished extends RunNotes {
  careers: Told[];
}

const MOST_AT_ONCE = 8;
const PROGRESS_EVERY = 20; // years

/** Runs every job. A world that stops does not stop the others: its place holds the fault. */
export async function runWorlds(
  jobs: readonly Job[],
  tell: (line: string) => void = () => {},
): Promise<(Finished | Error)[]> {
  const results: (Finished | Error)[] = [];
  const queue = jobs.entries();
  const work = async () => {
    for (const [index, job] of queue) results[index] = await runInThread(job, tell);
  };
  await Promise.all(Array.from({ length: Math.min(MOST_AT_ONCE, availableParallelism()) }, work));
  return results;
}

const runInThread = (job: Job, tell: (line: string) => void): Promise<Finished | Error> =>
  new Promise((resolve) => {
    const thread = new Worker(new URL(import.meta.url), { workerData: job });
    thread.on("message", (message: number | Finished) => {
      if (typeof message === "number") tell(`World ${job.seed}: ${message} of ${job.years} years`);
      else resolve(message);
    });
    thread.on("error", (fault) => resolve(fault instanceof Error ? fault : new Error(String(fault))));
    thread.on("exit", () => resolve(new Error(`World ${job.seed} ended without a result`)));
  });

function runWorld({ seed, years, broken, careersAfter }: Job, progress: (years: number) => void): Finished {
  const settings = readSettings(readFileSync(new URL("../settings.json", import.meta.url), "utf8"));
  const fault = [...BROKEN, IMPOSSIBLE].find(({ name }) => name === broken);
  if (broken && !fault) throw new Error(`No broken world is called "${broken}"`);
  fault?.change(settings);

  const world = newWorld(seed, settings);
  const notes: Note[] = [];
  for (let year = 1; year <= years; year++) {
    for (let i = 0; i < TOURNAMENTS_A_YEAR; i++) {
      const played = playTournament(world);
      guard(world, played);
      notes.push(note(world, played));
      fault?.after?.(world);
    }
    if (year % PROGRESS_EVERY === 0) progress(year);
  }
  const careers = careersAfter === undefined ? [] : pickCareers(world, settings.start.year + careersAfter);
  return {
    seed,
    notes,
    yokozuna: reigns(world, notes),
    careers: careers.map((who) => tellCareer(world, who)),
  };
}

if (!isMainThread) {
  parentPort?.postMessage(runWorld(workerData as Job, (years) => parentPort?.postMessage(years)));
}
