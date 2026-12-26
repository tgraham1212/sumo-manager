// A world that starts from real sumo. Who is there and what they did comes from the start file. The
// real past then runs through the same functions as a tournament in the game, which gives everyone
// their situation on the first day: danger, pressure, a lost salary, the fame of a stable, and the
// diary. Only hidden numbers are drawn by lot (docs/real-start.md).

import { nextTraining } from "../careers/growth.ts";
import { newWrestler } from "../careers/person.ts";
import { ABROAD } from "../careers/recruits.ts";
import type { Decision } from "../ranking/list.ts";
import { topRanks } from "../ranking/top.ts";
import { write } from "../stories/diary.ts";
import { luck, type Luck } from "../world/luck.ts";
import { onLine, within } from "../world/maths.ts";
import { addFame, applyDecisions, fadeFame, noteMove, noteResult } from "../world/record.ts";
import type { Settings } from "../world/settings.ts";
import { HIGHEST_LEVEL, LOWEST_LEVEL, type World, type Wrestler } from "../world/state.ts";
import { type Rank, type Result, TITLE } from "../world/types.ts";
import { type RealPerson, type RealResult, type RealWrestler, type StartFile, toRank } from "./file.ts";
import { countOf, daysOf, type Month, tournamentsFrom, yearOf } from "./months.ts";

export function realWorld(seed: number, file: StartFile, settings: Settings): World {
  const source = luck(seed, "start", 0);
  const stables = file.stables.map(({ name, master }, id) => ({
    id,
    name,
    master,
    real: true,
    fame: 0,
    training: nextTraining(0, source, settings.growth),
  }));
  const world: World = {
    seed,
    settings: { ...settings, start: { ...settings.start, year: yearOf(file.month) } },
    tournament: 0,
    wrestlers: file.wrestlers.map((who, id) => realWrestler(who, id, source, settings)),
    stables,
    list: file.wrestlers.map(({ rank, special }, id) => ({ id, rank: toRank(rank), special: special ?? false })),
    choices: [],
  };
  livePast(world, file, source);
  return world;
}

/** A real person, with a level that fits their place on the list. */
function realWrestler(who: RealWrestler, id: number, source: Luck, settings: Settings): Wrestler {
  const { name, joined, born, abroad, stable } = who;
  const { start, recruits } = settings;
  const usual = onLine(start.places, start.levels, id);
  const person = {
    id,
    name,
    real: true,
    born: countOf(born),
    route: abroad ? ABROAD : schoolAt((countOf(joined) - countOf(born)) / 12, recruits.ages),
    past: [],
    joined: daysOf(joined)[0],
    stable: stable ?? -1,
    level: within(LOWEST_LEVEL, usual + start.levelSpread * source.normal(), HIGHEST_LEVEL),
  };
  return newWrestler(person, source, settings);
}

/** The usual way into sumo at this age. The results do not say which school someone came from. */
function schoolAt(age: number, ages: readonly number[]): number {
  const distances = ages.slice(0, ABROAD).map((usual) => Math.abs(age - usual));
  return distances.indexOf(Math.min(...distances));
}

/** Takes everyone through the real tournaments, from the first in the file to the last. */
function livePast(world: World, file: StartFile, source: Luck): void {
  const { wrestlers, stables, settings } = world;
  const results = file.wrestlers.map(byMonth);
  const others = file.others.map((one) => ({ stable: one.stable, results: byMonth(one) }));
  file.wrestlers.forEach((one, id) => {
    const who = wrestlers[id];
    const first = one.results.at(0) ?? one; // someone's first list can be that of the start
    const rank = first.special ? toRank(first.rank) : null; // where they were allowed to start
    write(who, who.joined, "joined", rank, [{ why: "really happened" }]);
  });

  const firsts = [...file.wrestlers, ...file.others].map((one) => one.results.at(0)?.month ?? file.month);
  const held = tournamentsFrom(Math.min(...firsts), file.month).filter((month) => !file.notHeld.includes(month));
  held.forEach((month, index) => {
    const days = daysOf(month);
    const last = days[days.length - 1];
    fadeFame(stables, settings.fame);
    for (const { stable, results: theirs } of others) {
      const real = theirs.get(month);
      if (real && stable !== null) addFame(stables[stable], toResult(real), settings.fame);
    }
    const present = wrestlers.filter(({ id }) => results[id].has(month));
    for (const who of present) {
      const real = results[who.id].get(month) as RealResult;
      const reasons = real.absences > 0 ? [{ why: "not in the record" } as const] : [];
      noteResult(world, who, { result: toResult(real), tied: real.tied ?? 0, dropped: false, reasons }, last);
    }
    const next = held[index + 1];
    const nextRank = ({ id }: Wrestler): Rank | undefined => {
      const rank = next === undefined ? file.wrestlers[id].rank : results[id].get(next)?.rank;
      return rank && toRank(rank);
    };
    applyDecisions(world, realDecisions(present, nextRank, source, settings.ranking), last);
    for (const who of wrestlers) {
      const rank = nextRank(who);
      if (rank) noteMove(who, last, rank);
    }
  });
}

const byMonth = ({ results }: RealPerson): Map<Month, RealResult> => new Map(results.map((one) => [one.month, one]));

const toResult = ({ month, rank, wins, losses, absences, special, extra, champion, tied }: RealResult): Result => ({
  date: daysOf(month)[0],
  rank: toRank(rank),
  special: special ?? false,
  wins,
  losses,
  absences,
  extra: extra ?? "",
  champion: champion ?? false,
  playoff: tied !== undefined,
});

/**
 * What the committee decided about the highest ranks: the game's rules, with the real promotions.
 * Where the real list kept an ozeki whom the rules drop, or the other way round, the list is right.
 */
function realDecisions(
  present: readonly Wrestler[],
  nextRank: (who: Wrestler) => Rank | undefined,
  source: Luck,
  settings: Settings["ranking"],
): Decision[] {
  const rises = (title: number) =>
    present
      .filter((who) => nextRank(who)?.title === title && (who.results.at(-1) as Result).rank.title > title)
      .map(({ id }) => id);
  const real = { yokozuna: rises(TITLE.yokozuna), ozeki: rises(TITLE.ozeki) };
  return topRanks(present, source, settings, real).decisions.map((decision) => {
    const isKept = present.some((who) => who.id === decision.id && (nextRank(who)?.title ?? Infinity) <= TITLE.ozeki);
    if (decision.kind === "dropped" && isKept) return { ...decision, kind: "danger" };
    if (decision.kind === "danger" && !isKept) return { ...decision, kind: "dropped" };
    return decision;
  });
}
