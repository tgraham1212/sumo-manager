// New recruits. They arrive ready-made, with a short invented past, until amateurs are simulated
// (Calc 9).

import type { DateOnly } from "../world/calendar.ts";
import type { Luck } from "../world/luck.ts";
import { exp, within } from "../world/maths.ts";
import type { Settings } from "../world/settings.ts";
import type { PastResult, World, Wrestler } from "../world/state.ts";
import { HIGHEST_LEVEL, LOWEST_LEVEL } from "../world/state.ts";
import { ringName } from "../world/names.ts";
import { type Place, type Rank, TITLE } from "../world/types.ts";
import { bornGrowth } from "./growth.ts";

/** Where recruits come from. The settings list their numbers in this order. */
export const ROUTES = [
  "junior high school",
  "high school",
  "a job or some college",
  "university",
  "abroad",
];
export const ABROAD = 4;

/** Each amateur event that can earn special entry, and the routes whose recruits may enter it. */
const ADULT = [2, 3];
const EVENTS = [
  { name: "all-Japan championships", routes: ADULT, isSchool: false },
  { name: "university championships", routes: [3], isSchool: false },
  { name: "national sports festival", routes: ADULT, isSchool: false },
  { name: "high-school championships", routes: [1], isSchool: true },
];
const OLDEST_SPECIAL_ENTRY = 25;
const LAST_MAKUSHITA = { title: TITLE.makushita, number: 60 };
const LAST_SANDANME = { title: TITLE.sandanme, number: 80 };
/** How far an amateur can get: 1 is the title, 2 the final, 4 the semi-finals, and so on. */
const STAGES = [1, 2, 4, 8, 16, 32];

/** The recruits who arrive before a tournament. They have no stable yet. */
export function arrivals(world: World, date: DateOnly, luck: Luck): Wrestler[] {
  const { recruits } = world.settings;
  const share = recruits.months[(date.month - 1) / 2] / total(recruits.months);
  const active = world.wrestlers.filter(({ left }) => !left);
  const names = new Set([...active.map(({ name }) => name), ...world.stables.map(({ master }) => master)]);
  const people: Wrestler[] = [];
  const takePlace = placesLeft(world, date.year);
  recruits.routes.forEach((weight, route) => {
    const expected = (recruits.yearly * share * weight) / total(recruits.routes);
    // Each stable has one place for a wrestler from abroad. When all are taken, nobody comes.
    const places = route === ABROAD ? foreignPlaces(world).filter((isTaken) => !isTaken).length : Infinity;
    for (let i = Math.min(places, howMany(expected, luck)); i > 0; i--) {
      const person = recruit(world, world.wrestlers.length + people.length, route, date, luck, names, takePlace);
      names.add(person.name);
      people.push(person);
    }
  });
  return people;
}

/** For each stable, whether its place for a wrestler from abroad is taken. */
export function foreignPlaces(world: World): boolean[] {
  const taken = world.stables.map(() => false);
  for (const { left, stable, route } of world.wrestlers) {
    if (!left && route === ABROAD) taken[stable] = true;
  }
  return taken;
}

function recruit(
  world: World,
  id: number,
  route: number,
  date: DateOnly,
  luck: Luck,
  names: ReadonlySet<string>,
  takePlace: TakePlace,
): Wrestler {
  const { recruits, growth, bouts } = world.settings;
  const months = Math.round(12 * (recruits.ages[route] + recruits.ageSpread * luck.normal()));
  const born = 12 * date.year + date.month - 1 - Math.max(180, months); // nobody joins before 15
  const level = within(
    LOWEST_LEVEL,
    recruits.levels[route] + recruits.levelSpreads[route] * luck.normal(),
    HIGHEST_LEVEL,
  );
  return {
    id,
    name: ringName(names, luck),
    birth: { year: Math.floor(born / 12), month: 1 + (born % 12) },
    route,
    past: past(route, level, Math.max(180, months) / 12, date, luck, recruits, takePlace),
    joined: date,
    left: null,
    stable: -1,
    level,
    best: level,
    ...bornGrowth(luck, growth),
    form: within(-bouts.formLimit, bouts.formSpread * luck.normal(), bouts.formLimit),
    steadiness: within(-2, luck.normal(), 2),
    will: within(-2, luck.normal(), 2),
    danger: false,
    returning: false,
    pressure: 0,
    lostSalary: 0,
    results: [],
    diary: [],
  };
}

/** A recruit's best amateur result in the last year. A higher level makes a good one likelier. */
function past(
  route: number,
  level: number,
  age: number,
  date: DateOnly,
  luck: Luck,
  settings: Settings["recruits"],
  takePlace: TakePlace,
): PastResult[] {
  return EVENTS.filter(({ routes }) => routes.includes(route)).flatMap(({ name, isSchool }) => {
    const bar = isSchool ? settings.schoolBar : settings.adultBar;
    const strength = exp((level - bar) / settings.barWidth);
    const best = STAGES.find(
      (size) => luck.chance((strength * size) / (8 + strength * size)) && takePlace(name, size),
    );
    if (best === undefined) return [];
    const isYoung = age < OLDEST_SPECIAL_ENTRY;
    const entry = isYoung ? entryFor(best, isSchool) : "";
    return [{ event: name, year: date.year - 1, best, entry }];
  });
}

/** Says whether a stage of an event still has a place, and takes it if so. */
type TakePlace = (event: string, stage: number) => boolean;

/** The places that this year's earlier recruits left open: 1 champion, 1 beaten finalist, 2 semi-finalists... */
function placesLeft({ wrestlers }: World, year: number): TakePlace {
  const taken = new Map<string, number>();
  const take = (event: string, stage: number): boolean => {
    const key = `${event} ${stage}`;
    const count = taken.get(key) ?? 0;
    if (count >= Math.max(1, stage / 2)) return false;
    taken.set(key, count + 1);
    return true;
  };
  for (let i = wrestlers.length - 1; i >= 0 && wrestlers[i].joined.year === year; i--) {
    for (const { event, best } of wrestlers[i].past) take(event, best);
  }
  return take;
}

/** The special entry a result earns, by the rules of September 2023. */
export function entryFor(best: number, isSchool: boolean): PastResult["entry"] {
  if (isSchool) return best <= 4 ? "sandanme" : "";
  return best <= 8 ? "makushita" : best <= 16 ? "sandanme" : "";
}

/** The amateur result that earned a recruit the highest special entry, if any did. */
export function earnedEntry({ past }: Pick<Wrestler, "past">): PastResult | undefined {
  return past.find(({ entry }) => entry === "makushita") ?? past.find(({ entry }) => entry === "sandanme");
}

/** The rank a recruit starts level with, or null for a start outside the list. */
export function specialRank(person: Pick<Wrestler, "past">): Rank | null {
  const earned = earnedEntry(person);
  if (!earned) return null;
  const { title, number } = earned.entry === "makushita" ? LAST_MAKUSHITA : LAST_SANDANME;
  return { title, number, side: 1 };
}

/** The list with an extra place for each special entrant. Nobody else moves. */
export function withSpecialEntrants(list: readonly Place[], people: readonly Wrestler[]): Place[] {
  const result = [...list];
  for (const person of people) {
    const rank = specialRank(person);
    if (!rank) continue;
    let at = result.findIndex((place) => place.rank.title > rank.title);
    if (at < 0) at = result.length;
    result.splice(at, 0, { id: person.id, rank, special: true });
  }
  return result;
}

/** A random count with this average, by Knuth's method for the Poisson distribution. */
function howMany(average: number, luck: Luck): number {
  const limit = exp(-average);
  let count = 0;
  for (let product = luck.next(); product > limit; product *= luck.next()) count++;
  return count;
}

const total = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0);
