// Runs one file in several threads at once. Each thread gets one job, and sends back one answer.

import { availableParallelism } from "node:os";
import { Worker } from "node:worker_threads";

const MOST_AT_ONCE = 8;

/** The answers, in the order of the jobs. It fails if one of the threads does. */
export async function inThreads<Job, Answer>(file: string, jobs: readonly Job[]): Promise<Answer[]> {
  const answers: Answer[] = [];
  const queue = jobs.entries();
  const work = async () => {
    for (const [index, job] of queue) {
      answers[index] = await new Promise<Answer>((resolve, reject) => {
        const thread = new Worker(new URL(file), { workerData: job });
        thread.once("message", resolve);
        thread.once("error", reject);
        thread.once("exit", () => reject(new Error("A thread ended without an answer")));
      });
    }
  };
  await Promise.all(Array.from({ length: Math.min(MOST_AT_ONCE, availableParallelism()) }, work));
  return answers;
}
