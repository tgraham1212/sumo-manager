// The order of a year. Only this file knows it: every system is a set of plain functions that are
// called from here, each with its own luck.
//
// For each of the six tournaments: recruits arrive, 15 days are fought, records are written, the
// ranking list is made, wrestlers grow, and some leave.

import { nextForm, chanceToWin } from "../bouts/odds.ts";
import { nextLevel, nextTraining } from "../careers/growth.ts";
import { CONTENDING, decideToLeave } from "../careers/leaving.ts";
import { findStables } from "../careers/offers.ts";
import { arrivals, earnedEntry, specialRank, withSpecialEntrants } from "../careers/recruits.ts";
import { type Health, healthIn } from "../injuries/health.ts";
import { healed, strengthOf } from "../injuries/hurt.ts";
import { type Entrant, holdTournament, type Outcome } from "../opponents/tournament.ts";
import { type Decision, makeList } from "../ranking/list.ts";
import { byRecord, type Cause, write } from "../stories/diary.ts";
import { ageAt, type DateOnly, tournamentDates, TOURNAMENTS_A_YEAR } from "./calendar.ts";
import { luck, type Luck } from "./luck.ts";
import { applyDecisions, fadeFame, noteMove, noteResult } from "./record.ts";
import type { World, Wrestler } from "./state.ts";
import { type Place, type Rank, TITLE } from "./types.ts";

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
    noteMove(world.wrestlers[id], last, rank);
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

/** Writes down the records and all that follows from them, and what people say. */
function record(
  world: World,
  entrants: readonly Entrant[],
  outcome: Outcome,
  reasons: Health["reasons"],
  first: DateOnly,
  last: DateOnly,
  talk: Luck,
): void {
  const { fame, diary, injuries } = world.settings;
  const lostByDefault = new Set(
    outcome.bouts.flatMap(({ east, west, winner, byDefault }) => (byDefault ? [east, west].filter((id) => id !== winner) : [])),
  );
  fadeFame(world.stables, fame);
  for (const { id, rank, special } of entrants) {
    const who = world.wrestlers[id];
    const tally = outcome.tallies.get(id);
    if (!tally) throw new Error(`Wrestler ${id} has no record`);
    const result = { date: first, rank, special, ...tally };
    const tied = outcome.playoffs.find(({ champion }) => champion === id)?.tied.length ?? 0;
    noteResult(world, who, { result, tied, dropped: lostByDefault.has(id), reasons: reasons.get(id) ?? [] }, last);
    if (tally.absences === 0) who.soreness = healed(who.soreness, injuries);
    if (rank.title === TITLE.yokozuna && who.pressure >= 1 && !tally.champion && tally.wins < CONTENDING) {
      const voice = VOICES[talk.weighted(diary.voices)];
      write(who, last, "comment", rank, [
        byRecord(result),
        { why: "voice", who: voice },
        { why: "pressure", steps: who.pressure },
      ]);
    }
  }
}

/** Who speaks in public about a yokozuna who is not contending. */
const VOICES = ["a member of the Yokozuna Council", "a stable master", "the press"];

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
