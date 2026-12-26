// What a finished tournament leaves in a career: the result, turns in the diary, fame for the stable
// and pressure on a yokozuna. A real world takes its real past through the same functions, so
// nothing is decided in two places (docs/real-start.md).

import { nextLostSalary, nextPressure } from "../careers/leaving.ts";
import type { Decision } from "../ranking/list.ts";
import { byRecord, byRun, type Cause, write, writeMove } from "../stories/diary.ts";
import type { DateOnly } from "./calendar.ts";
import type { Settings } from "./settings.ts";
import type { Stable, World, Wrestler } from "./state.ts";
import { division, type Rank, type Result, TITLE } from "./types.ts";

export interface Finish {
  result: Result;
  tied: number; // how many shared the most wins, if a playoff decided the title they won
  dropped: boolean; // lost a bout by default
  reasons: readonly Cause[]; // why they missed days
}

/** Writes down one wrestler's result, with what it means for them and their stable. */
export function noteResult(world: World, who: Wrestler, finish: Finish, last: DateOnly): void {
  const { fame, leaving } = world.settings;
  const { result, tied, dropped, reasons } = finish;
  who.results.push(result);
  if (result.absences > 0 || dropped) write(who, last, "absent", result.rank, [...reasons, byRecord(result)]);
  addFame(world.stables[who.stable], result, fame);
  if (result.champion) {
    const causes = [byRecord(result)];
    if (tied > 0) causes.push({ why: "playoff", tied });
    write(who, last, "title", result.rank, causes);
  }
  if (result.rank.title === TITLE.yokozuna) {
    who.pressure = nextPressure(who.pressure, { ...result, excused: isExcused(finish) }, leaving);
  }
}

/** Fame fades a little with each tournament. */
export function fadeFame(stables: readonly Stable[], { kept }: Settings["fame"]): void {
  for (const stable of stables) stable.fame *= kept;
}

export function addFame(stable: Stable, { rank, champion }: Pick<Result, "rank" | "champion">, fame: Settings["fame"]): void {
  if (rank.title <= TITLE.juryo) stable.fame += fame.byTitle[rank.title];
  if (champion && division(rank) === 0) stable.fame += fame.champion;
}

/**
 * Whether an injury kept a yokozuna out of the whole tournament. Sitting out by choice does not
 * count. Real records do not give a reason, but a real yokozuna needs a doctor's note to stay away.
 */
const isExcused = ({ result: { wins, losses }, reasons }: Finish): boolean =>
  wins + losses === 0 && reasons.some(({ why }) => why === "injury" || why === "not in the record");

/** Writes down what the committee decided about ozeki and yokozuna. */
export function applyDecisions(world: World, decisions: readonly Decision[], date: DateOnly): void {
  for (const who of world.wrestlers) who.returning = false;
  for (const { id, kind } of decisions) {
    const who = world.wrestlers[id];
    const result = who.results[who.results.length - 1];
    const wasInDanger = who.danger;
    who.danger = kind === "danger";
    who.returning = kind === "dropped";
    if (kind === "yokozuna") who.pressure = 0;
    if (kind === "yokozuna" || kind === "ozeki") continue; // written with the new rank
    const causes = [byRecord(result)];
    if (wasInDanger) causes.push({ why: "danger" });
    if (kind === "restored") causes.push(byRun(who.results, 1));
    write(who, date, kind, null, causes);
  }
}

/** Writes down what a new place on the ranking list means. */
export function noteMove(who: Wrestler, date: DateOnly, rank: Rank): void {
  writeMove(who, date, rank);
  who.lostSalary = nextLostSalary(who.lostSalary, who.results.at(-1)?.rank ?? null, rank);
}
