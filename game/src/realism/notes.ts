// What the report remembers of each tournament. One small, plain record is enough, so a long world
// needs little memory, and a world can run in a process of its own and send back only its notes.

import { CONTENDING } from "../careers/leaving.ts";
import type { Entrant } from "../opponents/tournament.ts";
import { isWinning } from "../ranking/promotion.ts";
import { DAYS } from "../world/calendar.ts";
import type { World } from "../world/state.ts";
import { type Bout, division, isSalaried, type Rank, TITLE } from "../world/types.ts";
import type { Played } from "../world/world.ts";

export interface Note {
  year: number;
  month: number;
  recruits: number;
  // Counted on the new ranking list, as the real numbers were. It still holds those who just left.
  wrestlers: number;
  topLevel: number; // the average level of the top division
  onList: { yokozuna: number; ozeki: number };
  salaried: number;
  inTopFive: number; // salaried wrestlers in the five stables that have the most
  stables: number;
  // What happened in the tournament.
  champion: { id: number; wins: number; title: number }; // of the top division
  /** For each yokozuna, bouts against maegashira and how many were lost. */
  yokozuna: { id: number; met: number; lost: number }[];
  losingYokozuna: number; // who lost eight bouts or more
  absentYokozuna: number; // who missed a day or more
  ozeki: number; // who took part
  losingOzeki: number; // a missed day counts as a loss
  newYokozuna: number;
  newOzeki: number; // for the first time in their career
  saved: number; // ozeki in danger who kept the rank
  dropped: number;
  restored: number; // dropped ozeki who won the rank straight back
  salariesWon: number;
  firstSalaries: number;
  topDivision: number; // who were in it
  topMissing: number; // who missed a day or more of it
  belowOzeki: DropOuts;
  /** Several tournaments missed in a row are one absence. */
  newAbsences: number;
  neverBack: number; // who left without another bout since their absence began
}

/** Those who could not go on after a bout, below ozeki and in the top five divisions. */
export interface DropOuts {
  bouts: number; // really fought, counted once for each wrestler
  dropOuts: number;
  afterLoss: number; // of them, after a lost bout
  back: number; // of them, who fought again in the same tournament
}

const FIVE = 5; // divisions, as the real drop-outs were counted

/** Takes the note of a tournament. Call it straight after `playTournament`. */
export function note(world: World, played: Played): Note {
  const { date, entrants, outcome, decisions, list, joined, left } = played;
  const tally = (id: number) => {
    const found = outcome.tallies.get(id);
    if (!found) throw new Error(`Wrestler ${id} has no record`);
    return found;
  };
  const champion = entrants.find(({ id, rank }) => division(rank) === 0 && tally(id).champion);
  if (!champion) throw new Error("The top division has no champion");
  const holding = (title: number) => entrants.filter(({ rank }) => rank.title === title);
  const top = list.filter(({ rank }) => division(rank) === 0);
  const decided = (kind: string) => decisions.filter((one) => one.kind === kind);
  /** Whether a wrestler ever fought at a rank of this kind, this tournament included. */
  const held = (id: number, kind: (rank: Rank) => boolean) =>
    world.wrestlers[id].results.some(({ rank }) => kind(rank));

  const promoted = list.filter(({ id, rank }) => {
    const old = world.wrestlers[id].results.at(-1);
    return isSalaried(rank) && old && !isSalaried(old.rank);
  });
  const salaried = list.filter(({ rank }) => isSalaried(rank));
  const ranked = (title: number) => list.filter(({ rank }) => rank.title === title).length;

  const isMissing = ({ id }: Entrant) => tally(id).absences > 0;
  const lostByDefault = new Set(outcome.bouts.filter(({ byDefault }) => byDefault).map(loserOf));
  const isAbsent = ({ id }: Entrant) => tally(id).absences > 0 || lostByDefault.has(id);
  /** Whether they were still out since an earlier tournament. */
  const isStillOut = ({ id }: Entrant) =>
    tally(id).wins + tally(id).losses === 0 && (world.wrestlers[id].results.at(-2)?.absences ?? 0) > 0;
  const isBack = (id: number) => (outcome.spells.findLast((spell) => spell.id === id)?.back ?? 0) <= DAYS;

  return {
    year: date.year,
    month: date.month,
    recruits: joined.length,
    wrestlers: list.length,
    topLevel: top.reduce((sum, { id }) => sum + world.wrestlers[id].level, 0) / top.length,
    onList: { yokozuna: ranked(TITLE.yokozuna), ozeki: ranked(TITLE.ozeki) },
    salaried: salaried.length,
    inTopFive: inTopFive(salaried.map(({ id }) => world.wrestlers[id].stable)),
    stables: world.stables.length,
    champion: { id: champion.id, wins: tally(champion.id).wins, title: champion.rank.title },
    yokozuna: holding(TITLE.yokozuna).map(({ id }) => ({ id, ...againstMaegashira(id, played) })),
    losingYokozuna: holding(TITLE.yokozuna).filter(({ id }) => tally(id).losses >= 8).length,
    absentYokozuna: holding(TITLE.yokozuna).filter(isMissing).length,
    ozeki: holding(TITLE.ozeki).length,
    losingOzeki: holding(TITLE.ozeki).filter(({ id, rank }) =>
      !isWinning({ date, rank, special: false, ...tally(id) })).length,
    newYokozuna: decided("yokozuna").length,
    newOzeki: decided("ozeki").filter(({ id }) => !held(id, ({ title }) => title <= TITLE.ozeki)).length,
    saved: decided("saved").length,
    dropped: decided("dropped").length,
    restored: decided("restored").length,
    salariesWon: promoted.length,
    firstSalaries: promoted.filter(({ id }) => !held(id, isSalaried)).length,
    topDivision: entrants.filter(({ rank }) => division(rank) === 0).length,
    topMissing: entrants.filter((one) => division(one.rank) === 0 && isMissing(one)).length,
    belowOzeki: dropOutsOf(played),
    newAbsences: entrants.filter((one) => isAbsent(one) && !isStillOut(one)).length,
    neverBack: entrants.filter((one) => left.includes(one.id) && isAbsent(one) && !isBack(one.id)).length,
  };
}

const loserOf = ({ east, west, winner }: Bout): number => (winner === east ? west : east);

/** Whoever drops out loses the next bout by default, so those losses count the drop-outs. */
function dropOutsOf({ entrants, outcome }: Played): DropOuts {
  const isCounted = new Set(
    entrants.filter(({ rank }) => rank.title > TITLE.ozeki && division(rank) < FIVE).map(({ id }) => id),
  );
  const wonLast = new Map<number, boolean>();
  const out = new Set<number>(); // since a loss by default
  const counts = { bouts: 0, dropOuts: 0, afterLoss: 0, back: 0 };
  for (const bout of outcome.bouts) {
    const loser = loserOf(bout);
    if (bout.byDefault) {
      if (!isCounted.has(loser)) continue;
      counts.dropOuts++;
      if (!wonLast.get(loser)) counts.afterLoss++;
      out.add(loser);
      continue;
    }
    for (const id of [bout.east, bout.west]) {
      if (!isCounted.has(id)) continue;
      counts.bouts++;
      if (out.delete(id)) counts.back++;
      wonLast.set(id, id === bout.winner);
    }
  }
  return counts;
}

/** A yokozuna's bouts against maegashira. Playoffs do not count. */
function againstMaegashira(id: number, { entrants, outcome }: Played): { met: number; lost: number } {
  const maegashira = new Set(
    entrants.filter(({ rank }) => rank.title === TITLE.maegashira).map((one) => one.id),
  );
  const bouts = outcome.bouts.filter(({ east, west }) =>
    (east === id && maegashira.has(west)) || (west === id && maegashira.has(east)));
  return { met: bouts.length, lost: bouts.filter(({ winner }) => winner !== id).length };
}

function inTopFive(stables: readonly number[]): number {
  const counts = new Map<number, number>();
  for (const stable of stables) counts.set(stable, (counts.get(stable) ?? 0) + 1);
  const most = [...counts.values()].sort((a, b) => b - a).slice(0, 5);
  return most.reduce((sum, count) => sum + count, 0);
}

/** One wrestler's time as a yokozuna. */
export interface Reign {
  id: number;
  since: number; // the year of the first tournament as yokozuna
  left: number | null; // the year of retirement
  wins: number;
  losses: number;
  met: number; // bouts against maegashira
  lost: number; // how many of those were lost
  afterTen: number; // tournaments since the last one with ten wins or more
}

/** Every reign in a world, from the wrestlers' results and the notes of all its tournaments. */
export function reigns(world: World, notes: readonly Note[]): Reign[] {
  const upsets = new Map<number, { met: number; lost: number }>();
  for (const { id, met, lost } of notes.flatMap(({ yokozuna }) => yokozuna)) {
    const before = upsets.get(id) ?? { met: 0, lost: 0 };
    upsets.set(id, { met: before.met + met, lost: before.lost + lost });
  }
  return world.wrestlers.flatMap(({ id, results, left }): Reign[] => {
    const own = results.filter(({ rank }) => rank.title === TITLE.yokozuna);
    if (own.length === 0) return [];
    return [{
      id,
      since: own[0].date.year,
      left: left ? left.date.year : null,
      wins: own.reduce((sum, { wins }) => sum + wins, 0),
      losses: own.reduce((sum, { losses }) => sum + losses, 0),
      ...(upsets.get(id) ?? { met: 0, lost: 0 }),
      afterTen: results.length - 1 - results.findLastIndex(({ wins }) => wins >= CONTENDING),
    }];
  });
}
