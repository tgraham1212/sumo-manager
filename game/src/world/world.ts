// The order of a year. Only this file knows it: every system is a set of plain functions that are
// called from here, each with its own luck.
//
// For each of the six tournaments: recruits arrive, 15 days are fought, records are written, the
// ranking list is made, wrestlers grow, and some leave.

import { nextForm, chanceToWin } from "../bouts/odds.ts";
import { nextLevel, nextTraining } from "../careers/growth.ts";
import { CONTENDING, decideToLeave, nextLostSalary, nextPressure } from "../careers/leaving.ts";
import { findStables } from "../careers/offers.ts";
import { arrivals, earnedEntry, specialRank, withSpecialEntrants } from "../careers/recruits.ts";
import { type Health, healthIn } from "../injuries/health.ts";
import { healed, strengthOf } from "../injuries/hurt.ts";
import { type Entrant, holdTournament, type Outcome, type Tally } from "../opponents/tournament.ts";
import { type Decision, makeList } from "../ranking/list.ts";
import { byRecord, byRun, type Cause, write, writeMove } from "../stories/diary.ts";
import { ageAt, type DateOnly, tournamentDates, TOURNAMENTS_A_YEAR } from "./calendar.ts";
import { luck, type Luck } from "./luck.ts";
import type { World, Wrestler } from "./state.ts";
import { division, type Place, type Rank, TITLE } from "./types.ts";

/** What happened in one tournament, for the checks and the report. */
export interface Played {
  date: DateOnly; // the first day
  entrants: readonly Entrant[];
  outcome: Outcome;
  decisions: readonly Decision[];
  list: readonly Place[]; // the new one
  joined: readonly number[];
  left: readonly number[];
}

/** Moves the world on by one tournament. */
export function playTournament(world: World): Played {
  const { settings, stables, tournament } = world;
  const chance = (system: string): Luck => luck(world.seed, system, tournament);
  const days = datesOf(world);
  const [first, last] = [days[0], days[days.length - 1]];

  const joined = welcome(world, first, chance);
  const entrants = world.list
    .filter(({ id }) => !world.wrestlers[id].left)
    .map(({ id, rank, special }) => ({ id, stable: world.wrestlers[id].stable, rank, special }));

  const bouts = chance("bouts");
  const { fitness, reasons, stopped } = healthIn(world, entrants, days, chance);
  const outcome = holdTournament(
    entrants,
    (east, west) => {
      const [one, other] = [world.wrestlers[east], world.wrestlers[west]];
      return bouts.chance(chanceToWin(strengthOf(one), strengthOf(other), settings.bouts)) ? east : west;
    },
    chance("judges"),
    settings.opponents,
    fitness,
  );
  record(world, entrants, outcome, reasons, first, last, chance("comments"));

  const active = entrants.map(({ id }) => world.wrestlers[id]);
  const newcomers = joined.filter((who) => !specialRank(who)).map(({ id }) => id);
  const { places, decisions } = makeList(active, newcomers, chance("committee"), settings.ranking);
  applyDecisions(world, decisions, last);
  for (const { id, rank } of places) {
    const who = world.wrestlers[id];
    writeMove(who, last, rank);
    who.lostSalary = nextLostSalary(who.lostSalary, who.results.at(-1)?.rank ?? null, rank);
  }
  world.list = places;

  const growing = chance("growth");
  const forming = chance("form");
  for (const { id } of places) {
    const who = world.wrestlers[id];
    const { training } = stables[who.stable];
    const age = ageAt(who.birth, last);
    who.level = nextLevel(who, age, yearsIn(who, last), training, growing, settings.growth);
    who.best = Math.max(who.best, who.level);
    who.form = nextForm(who.form, who.steadiness, forming, settings.bouts);
  }
  if (tournament % TOURNAMENTS_A_YEAR === TOURNAMENTS_A_YEAR - 1) {
    const teaching = chance("training");
    for (const stable of stables) {
      stable.training = nextTraining(stable.training, teaching, settings.growth);
    }
  }

  const left = farewell(world, stopped, last, chance("leaving"));
  world.tournament++;
  return { date: first, entrants, outcome, decisions, list: places, joined: joined.map(({ id }) => id), left };
}

/** The days of the world's next tournament. */
export function datesOf({ settings, tournament }: World): DateOnly[] {
  const year = settings.start.year + Math.floor(tournament / TOURNAMENTS_A_YEAR);
  return tournamentDates(year)[tournament % TOURNAMENTS_A_YEAR];
}

const yearsIn = (who: Wrestler, date: DateOnly): number => ageAt(who.joined, date);

/** Brings in the recruits, each with a stable. */
function welcome(world: World, date: DateOnly, chance: (system: string) => Luck): Wrestler[] {
  const recruits = arrivals(world, date, chance("recruits"));
  const { choices, signings } = findStables(world, recruits, date, chance("offers"));
  world.choices.push(...choices);
  world.wrestlers.push(...recruits);
  for (const { recruit, stable, offers, reason } of signings) {
    const who = world.wrestlers[recruit];
    who.stable = stable;
    const causes: Cause[] = [{ why: "offers", stable, offers: offers.length, reason }];
    const earned = earnedEntry(who);
    if (earned) causes.push({ why: "amateur result", event: earned.event, best: earned.best });
    write(who, date, "joined", specialRank(who), causes);
  }
  world.list = withSpecialEntrants(world.list, recruits);
  return recruits;
}

/** Writes down the records, the absences, the titles, the stables' fame and what people say. */
function record(
  world: World,
  entrants: readonly Entrant[],
  outcome: Outcome,
  reasons: Health["reasons"],
  first: DateOnly,
  last: DateOnly,
  talk: Luck,
): void {
  const { fame, diary, leaving, injuries } = world.settings;
  const lostByDefault = new Set(
    outcome.bouts.flatMap(({ east, west, winner, byDefault }) => (byDefault ? [east, west].filter((id) => id !== winner) : [])),
  );
  for (const stable of world.stables) stable.fame *= fame.kept;
  for (const { id, rank, special } of entrants) {
    const who = world.wrestlers[id];
    const tally = outcome.tallies.get(id);
    if (!tally) throw new Error(`Wrestler ${id} has no record`);
    const result = { date: first, rank, special, ...tally };
    who.results.push(result);
    if (tally.absences > 0 || lostByDefault.has(id)) {
      write(who, last, "absent", rank, [...(reasons.get(id) ?? []), byRecord(result)]);
    }
    if (tally.absences === 0) who.soreness = healed(who.soreness, injuries);
    if (rank.title <= TITLE.juryo) world.stables[who.stable].fame += fame.byTitle[rank.title];
    if (tally.champion) {
      if (division(rank) === 0) world.stables[who.stable].fame += fame.champion;
      const causes = [byRecord(result)];
      const playoff = outcome.playoffs.find(({ champion }) => champion === id);
      if (playoff) causes.push({ why: "playoff", tied: playoff.tied.length });
      write(who, last, "title", rank, causes);
    }
    if (rank.title === TITLE.yokozuna) {
      who.pressure = nextPressure(who.pressure, { ...result, excused: isExcused(tally, reasons.get(id)) }, leaving);
      if (who.pressure >= 1 && !tally.champion && tally.wins < CONTENDING) {
        const voice = VOICES[talk.weighted(diary.voices)];
        write(who, last, "comment", rank, [
          byRecord(result),
          { why: "voice", who: voice },
          { why: "pressure", steps: who.pressure },
        ]);
      }
    }
  }
}

/** Whether an injury kept a yokozuna out of the whole tournament. Sitting out by choice does not count. */
const isExcused = ({ wins, losses }: Tally, reasons: readonly Cause[] = []): boolean =>
  wins + losses === 0 && reasons.some(({ why }) => why === "injury");

/** Who speaks in public about a yokozuna who is not contending. */
const VOICES = ["a member of the Yokozuna Council", "a stable master", "the press"];

/** Writes down what the committee decided about ozeki and yokozuna. */
function applyDecisions(world: World, decisions: readonly Decision[], date: DateOnly): void {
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

/** Lets those who have had enough leave. They keep their place on the list just made. */
function farewell(world: World, stopped: Health["stopped"], date: DateOnly, source: Luck): number[] {
  const left: number[] = [];
  for (const { id, rank } of world.list) {
    const who = world.wrestlers[id];
    const thinking = { ...who, age: ageAt(who.birth, date), yearsIn: yearsIn(who, date), rank, hurt: stopped.has(id) };
    const reason = decideToLeave(thinking, source, world.settings.leaving);
    if (!reason) continue;
    who.left = { date, reason };
    write(who, date, "retired", rank satisfies Rank, [
      { why: "leaving", reason, tournaments: who.results.length },
    ]);
    left.push(id);
  }
  return left;
}
