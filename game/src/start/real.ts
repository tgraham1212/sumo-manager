// A world that starts from real sumo. Who is there and what they did comes from the start file. The
// real past then runs through the same functions as a tournament in the game, which gives everyone
// their situation on the first day: danger, pressure, a lost salary, the fame of a stable, and the
// diary. Only hidden numbers are drawn by lot, within what the results say (docs/real-start.md).

import { nextTraining } from "../careers/growth.ts";
import { newWrestler } from "../careers/person.ts";
import { NOBODY } from "../injuries/hurt.ts";
import type { Decision } from "../ranking/list.ts";
import { topRanks } from "../ranking/top.ts";
import { write } from "../stories/diary.ts";
import { DAYS } from "../world/calendar.ts";
import { luck, type Luck } from "../world/luck.ts";
import { within } from "../world/maths.ts";
import { addFame, applyDecisions, fadeFame, noteMove, noteResult } from "../world/record.ts";
import type { Settings } from "../world/settings.ts";
import { HIGHEST_LEVEL, LOWEST_LEVEL, type World, type Wrestler } from "../world/state.ts";
import { isSalaried, type Rank, type Result, TITLE } from "../world/types.ts";
import { type Estimate, estimateLevels, routeOf } from "./estimate.ts";
import { type RealPerson, type RealResult, type RealWrestler, type StartFile, toRank } from "./file.ts";
import { bestLevel, pronenessFrom, sorenessAfter, stillHurt } from "./hidden.ts";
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
  const estimates = estimateLevels(file, settings);
  const world: World = {
    seed,
    settings: { ...settings, start: { ...settings.start, year: yearOf(file.month) } },
    tournament: 0,
    wrestlers: file.wrestlers.map((who, id) => realWrestler(who, id, estimates[id], source, settings)),
    stables,
    list: file.wrestlers.map(({ rank, special }, id) => ({ id, rank: toRank(rank), special: special ?? false })),
    choices: [],
  };
  livePast(world, file, source);
  drawHidden(world, file, source);
  return world;
}

/** A real person, with a level drawn from the estimate. */
function realWrestler(who: RealWrestler, id: number, estimate: Estimate, source: Luck, settings: Settings): Wrestler {
  const { name, joined, born, stable } = who;
  const person = {
    id,
    name,
    real: true,
    born: countOf(born),
    route: routeOf(who, settings.recruits),
    past: [],
    joined: daysOf(joined)[0],
    stable: stable ?? -1,
    level: within(LOWEST_LEVEL, estimate.level + estimate.spread * source.normal(), HIGHEST_LEVEL),
  };
  return newWrestler(person, source, settings);
}

/** Hidden numbers that the whole record says something about. The past must be written first. */
function drawHidden({ wrestlers, list, settings }: World, file: StartFile, source: Luck): void {
  const { injuries } = settings;
  // The bouts are in the order of the days, so the last one of each wrestler stays.
  const lastDay = new Map(file.bouts.at(-1)?.won.flatMap(([day, ...both]) => both.map((id) => [id, day] as const)));
  const lastMonth = Math.max(...file.wrestlers.map(({ results }) => results.at(-1)?.month ?? 0));
  for (const { id, rank } of list) {
    const who = wrestlers[id];
    who.best = bestLevel(who.level, [...who.results.map((one) => one.rank), rank], settings);
    who.proneness = pronenessFrom(who.results, source, injuries);
    who.soreness = sorenessAfter(who.results, injuries);
    // With a salary there is a bout each day, and otherwise the last one is on one of the last three.
    const from = isSalaried(who.results.at(-1)?.rank ?? rank) ? DAYS : DAYS - 2;
    const foughtToTheEnd = (lastDay.get(id) ?? 0) >= from;
    // Whoever was off the list last time and is on it now has fought their way back.
    const isBack = foughtToTheEnd || file.wrestlers[id].results.at(-1)?.month !== lastMonth;
    const misses = stillHurt(who.results, isBack, source, injuries);
    if (misses === 0) continue;
    // The real record gives no reason for an absence. So the injury is of the game's first day.
    who.injury = { date: daysOf(file.month)[0], day: 0, opponent: NOBODY, misses };
  }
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
