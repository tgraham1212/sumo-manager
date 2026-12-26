// Stops a world that has become impossible: a broken rule of sumo, an impossible number, or a turn
// in a career without a cause. These are faults in the program, and never a matter of tuning.

import { ABROAD } from "../careers/recruits.ts";
import { WINDOWS } from "../opponents/window.ts";
import { ageAt, type DateOnly, dateText, DAYS } from "../world/calendar.ts";
import { HIGHEST_LEVEL, LOWEST_LEVEL, type World, type Wrestler } from "../world/state.ts";
import { compareRanks, division, isAway, isSalaried, NOBODY_WON, TITLE, type Spell } from "../world/types.ts";
import type { Played } from "../world/world.ts";

const LOWER_BOUTS = 7;
const YOUNGEST = 15;
const OLDEST = 60;

/** Checks everything that the last tournament touched. It throws at the first fault. */
export function guard(world: World, played: Played): void {
  const stop = (fault: string, ids: readonly number[] = []): never => {
    const who = ids.map((id) => `${world.wrestlers[id]?.name ?? "nobody"} (${id})`).join(" and ");
    const place = `seed ${world.seed}, ${dateText(played.date)}`;
    throw new Error(`Impossible world: ${fault}${who && `: ${who}`} [${place}]`);
  };
  checkBouts(world, played, stop);
  checkRecords(played, stop);
  checkList(world, played, stop);
  for (const { id } of played.list) checkPerson(world.wrestlers[id], world, played, stop);
  for (const stable of world.stables) checkNumbers(stable, stop);
  checkAbroad(world, played, stop);
}

type Stop = (fault: string, ids?: readonly number[]) => never;

/** Hidden numbers too: one that is not finite would spread to everyone it touches. */
function checkNumbers(part: object, stop: Stop, ids: readonly number[] = []): void {
  for (const [name, value] of Object.entries(part)) {
    if (typeof value === "number" && !Number.isFinite(value)) stop(`a ${name} of ${value}`, ids);
  }
}

function checkBouts(world: World, { entrants, outcome }: Played, stop: Stop): void {
  const stable = new Map(entrants.map((entrant) => [entrant.id, entrant.stable]));
  const pairs = new Set<string>();
  const busy = new Set<string>();
  const paid = new Set<Spell>();
  for (const { day, east, west, winner, byDefault } of outcome.bouts) {
    const both = [east, west];
    if (!stable.has(east) || !stable.has(west)) stop("someone fights who did not enter", both);
    if (stable.get(east) === stable.get(west)) stop("stablemates are paired", both);
    if (!both.includes(winner) && !(byDefault && winner === NOBODY_WON)) stop("a bout has no winner", both);
    if (!(day >= 1 && day <= DAYS)) stop(`a bout is on day ${day}`, both);
    const pair = `${Math.min(east, west)}-${Math.max(east, west)}`;
    if (pairs.has(pair)) stop("a pair meets twice", both);
    pairs.add(pair);
    for (const id of both) {
      if (busy.has(`${id} on ${day}`)) stop(`two bouts on day ${day}`, [id]);
      busy.add(`${id} on ${day}`);
      const spell = outcome.spells.find((one) => one.id === id && isAway(one, day));
      if (!byDefault || id === winner) {
        if (spell) stop(`someone absent fights on day ${day}`, [id]);
      } else {
        // Dropping out costs the next bout, and only that one.
        if (!spell || spell.from === 0 || paid.has(spell)) stop("a win by default against someone who did not drop out", both);
        else paid.add(spell);
      }
    }
  }
  const isOut = (id: number) => outcome.spells.some((one) => one.id === id && one.back > DAYS);
  for (const { tied, champion, bouts } of outcome.playoffs) {
    if (tied.length < 2 || !tied.includes(champion)) stop("a playoff went wrong", tied);
    for (const { east, west, winner, byDefault } of bouts) {
      const out = [east, west].filter(isOut);
      if (byDefault !== out.length > 0) stop("a playoff bout went wrong", [east, west]);
      if (out.length === 1 && out[0] === winner) stop("someone absent wins a playoff bout", out);
    }
  }
  if (world.wrestlers.some(({ id }, index) => id !== index)) stop("wrestlers are out of order");
}

function checkRecords({ entrants, outcome }: Played, stop: Stop): void {
  const won = new Map<number, number>();
  const fought = new Map(entrants.map(({ id }) => [id, new Set<number>()])); // the days with a bout
  for (const { day, east, west, winner } of outcome.bouts) {
    won.set(winner, (won.get(winner) ?? 0) + 1);
    for (const id of [east, west]) fought.get(id)!.add(day);
  }
  const divisions = [0, 1, 2, 3, 4, 5].map((): { id: number; wins: number; champion: boolean }[] => []);
  for (const { id, rank } of entrants) {
    const tally = outcome.tallies.get(id);
    if (!tally) return stop("a record is missing", [id]);
    const { wins, losses, absences, extra } = tally;
    const own = fought.get(id)!;
    const days = isSalaried(rank) ? DAYS : LOWER_BOUTS;
    if (![wins, losses, absences].every((count) => Number.isInteger(count) && count >= 0)) {
      stop(`a record of ${wins}-${losses}-${absences}`, [id]);
    }
    if (wins + losses + absences !== days) stop(`${wins}-${losses}-${absences} in ${days} bouts`, [id]);
    if (wins + (extra === "won" ? 1 : 0) !== (won.get(id) ?? 0)) stop("wins do not add up", [id]);
    if (wins + losses + (extra ? 1 : 0) !== own.size) stop("bouts do not add up", [id]);
    checkAttendance(id, isSalaried(rank), absences, own, outcome.spells.filter((one) => one.id === id), stop);
    divisions[division(rank)].push({ id, wins, champion: tally.champion });
  }
  const champions = divisions.map((people) => people.filter(({ champion }) => champion).length);
  if (champions.some((count) => count !== 1)) stop(`${champions.join(", ")} champions in the divisions`);
  divisions.forEach((people, level) => {
    const most = Math.max(...people.map(({ wins }) => wins));
    const tied = people.filter(({ wins }) => wins === most).map(({ id }) => id);
    const champion = people.filter((one) => one.champion).map(({ id }) => id);
    if (!tied.includes(champion[0])) stop("the champion did not have the most wins", champion);
    const playoff = outcome.playoffs.find((one) => one.division === level);
    if (!playoff && tied.length > 1) stop("a tie was not settled", tied);
    const isRight = playoff?.champion === champion[0] && playoff.tied.length === tied.length;
    if (playoff && !(isRight && tied.every((id) => playoff.tied.includes(id)))) stop("a playoff went wrong", tied);
  });
}

/** Everyone who is fit has a bout, and an absence always has a spell behind it. */
function checkAttendance(
  id: number,
  daily: boolean,
  absences: number,
  fought: ReadonlySet<number>,
  spells: readonly Spell[],
  stop: Stop,
): void {
  const isOut = (day: number) => spells.some((spell) => isAway(spell, day));
  if (!daily) {
    const missed = WINDOWS.filter((days) => days.some(isOut)).length;
    if (absences > missed) stop(`${absences} absences and only ${missed} with a reason`, [id]);
    return;
  }
  for (let day = 1; day <= DAYS; day++) {
    if (!fought.has(day) && !isOut(day)) stop(`someone fit has no bout on day ${day}`, [id]);
  }
  for (const { from } of spells) {
    if (from > 0 && from < DAYS && !fought.has(from + 1)) stop("someone dropped out and lost nothing by default", [id]);
  }
}

function checkList(world: World, { list, entrants, joined }: Played, stop: Stop): void {
  const sizes = [0, 0, 0, 0, 0, 0];
  const titles = Object.keys(TITLE).map(() => 0);
  const seen = new Set<number>();
  list.forEach(({ id, rank }, index) => {
    if (seen.has(id)) stop("a wrestler is on the list twice", [id]);
    seen.add(id);
    if (index > 0 && compareRanks(list[index - 1].rank, rank) >= 0) stop("the list is out of order", [id]);
    sizes[division(rank)]++;
    titles[rank.title]++;
  });
  world.settings.ranking.sizes.forEach((size, index) => {
    if (sizes[index] !== size) stop(`${sizes[index]} wrestlers in division ${index + 1}, not ${size}`);
  });
  if (titles[TITLE.sekiwake] < 2 || titles[TITLE.komusubi] < 2) stop("too few sekiwake or komusubi");
  for (const { id, rank } of entrants) {
    if (!seen.has(id)) stop("a wrestler fell off the list", [id]);
    if (rank.title === TITLE.yokozuna && list.find((place) => place.id === id)?.rank.title !== TITLE.yokozuna) {
      stop("a yokozuna lost the rank", [id]);
    }
  }
  for (const id of joined) if (!seen.has(id)) stop("a recruit is missing from the list", [id]);
}

/** Each stable has one place for a wrestler from abroad. Real ones may have more, but nobody joins them. */
function checkAbroad({ wrestlers }: World, { list }: Played, stop: Stop): void {
  const taken = new Map<number, number>();
  for (const { id } of list) {
    const { real, route, stable } = wrestlers[id];
    if (route !== ABROAD) continue;
    const other = taken.get(stable);
    if (other !== undefined && !(real && wrestlers[other].real)) stop("a stable has more than one wrestler from abroad", [other, id]);
    taken.set(stable, id);
  }
}

function checkPerson(who: Wrestler, world: World, { date }: Played, stop: Stop): void {
  const { id, level, best, form, stable, diary, results } = who;
  if (!(level >= LOWEST_LEVEL && level <= HIGHEST_LEVEL && best >= level)) stop(`a level of ${level}`, [id]);
  if (!(Math.abs(form) <= world.settings.bouts.formLimit)) stop(`a form of ${form}`, [id]);
  if (!world.stables[stable]) stop("a wrestler has no stable", [id]);
  checkNumbers(who, stop, [id]);
  const age = ageAt(who.birth, date);
  if (!(age >= YOUNGEST && age <= OLDEST)) stop(`an age of ${age}`, [id]);
  const isNow = (when: DateOnly) => when.year === date.year && when.month === date.month;
  const last = results.at(-1);
  let isAbsent = last !== undefined && isNow(last.date) && last.absences > 0;
  for (let i = diary.length - 1; i >= 0 && isNow(diary[i].date); i--) {
    const { causes, turn } = diary[i];
    if (causes.length === 0) stop(`the diary gives no cause for "${turn}"`, [id]);
    if (turn === "absent") isAbsent = false;
  }
  if (isAbsent) stop("an absence is not in the diary", [id]);
  if (who.left && diary.at(-1)?.turn !== "retired") stop("a retirement is not in the diary", [id]);
}
