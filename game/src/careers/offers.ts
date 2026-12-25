// Masters make offers to recruits, and each recruit picks one of the stables that asked.
//
// Every master, and later a player, chooses from the same list of options (World.9).

import type { DateOnly } from "../world/calendar.ts";
import type { Luck } from "../world/luck.ts";
import { exp, log, sqrt } from "../world/maths.ts";
import type { Choice, Stable, World, Wrestler } from "../world/state.ts";
import { ABROAD, foreignPlaces } from "./recruits.ts";

/** Stands for "no offer" among a master's options. */
export const NOBODY = -1;
const LAST_ROUND = 40;

export interface Signing {
  recruit: number;
  stable: number;
  offers: number[]; // the stables that asked, the chosen one included
  reason: "only offer" | "name" | "room" | "feeling";
}

/** Finds a stable for each recruit. It returns the masters' choices and the signings. */
export function findStables(
  world: World,
  recruits: readonly Wrestler[],
  date: DateOnly,
  luck: Luck,
): { choices: Choice[]; signings: Signing[] } {
  const choices: Choice[] = [];
  const signings: Signing[] = [];
  const crowd = world.stables.map(() => 0);
  for (const { left, stable } of world.wrestlers) if (!left) crowd[stable]++;
  const hasForeigner = foreignPlaces(world);
  const pull = names(world.stables, world);
  const seen = new Map<number, number>(); // each master's guess at each recruit's level

  let open = [...recruits];
  for (let round = 0; open.length > 0; round++) {
    if (round === LAST_ROUND) throw new Error("A recruit found no stable");
    const offers = new Map<number, number[]>();
    const everyone = [...open.map(({ id }) => id), NOBODY];
    const japanese = [...open.filter(({ route }) => route !== ABROAD).map(({ id }) => id), NOBODY];
    for (const stable of world.stables) {
      const options = hasForeigner[stable.id] ? japanese : everyone;
      if (options.length === 1) continue;
      const chosen = offer(stable, options, open, crowd[stable.id], round, seen, world, luck);
      choices.push({ date, stable: stable.id, options, chosen });
      if (chosen !== NOBODY) offers.set(chosen, [...(offers.get(chosen) ?? []), stable.id]);
    }
    for (const person of open) {
      const asked = offers.get(person.id);
      if (!asked) continue;
      const { stable, reason } = pick(asked, pull, crowd, world, luck);
      signings.push({ recruit: person.id, stable, offers: asked, reason });
      crowd[stable]++;
      if (person.route === ABROAD) hasForeigner[stable] = true;
    }
    open = open.filter(({ id }) => !offers.has(id));
  }
  return { choices, signings };
}

/** One master's choice. A simple master likes the best-looking recruit, unless there is no room. */
function offer(
  stable: Stable,
  options: readonly number[],
  open: readonly Wrestler[],
  crowd: number,
  round: number,
  seen: Map<number, number>,
  world: World,
  luck: Luck,
): number {
  const { offers } = world.settings;
  let best = NOBODY;
  // The more people in the house, the better a recruit must look. Later rounds ask for less.
  let highest = offers.crowdWeight * (crowd - offers.comfortable) - offers.patience * round;
  for (const person of open) {
    if (!options.includes(person.id)) continue;
    const key = person.id * world.stables.length + stable.id;
    let guess = seen.get(key);
    if (guess === undefined) {
      guess = person.level + offers.guessSpread * luck.normal();
      seen.set(key, guess);
    }
    if (guess > highest) {
      highest = guess;
      best = person.id;
    }
  }
  return best;
}

/** A recruit's choice among the stables that asked. */
function pick(
  asked: readonly number[],
  pull: readonly number[],
  crowd: readonly number[],
  world: World,
  luck: Luck,
): Pick<Signing, "stable" | "reason"> {
  if (asked.length === 1) return { stable: asked[0], reason: "only offer" };
  const { offers } = world.settings;
  const room = asked.map((id) => exp(-Math.max(0, crowd[id] - offers.comfortable) / offers.crowdAvoid));
  const chosen = luck.weighted(asked.map((id, index) => pull[id] * room[index]));
  const stable = asked[chosen];
  const others = asked.filter((id) => id !== stable);
  if (others.every((id) => pull[id] < pull[stable])) return { stable, reason: "name" };
  if (others.every((id) => crowd[id] > crowd[stable])) return { stable, reason: "room" };
  return { stable, reason: "feeling" };
}

/** How strongly each stable's name attracts recruits. An average one has about 1. */
function names(stables: readonly Stable[], world: World): number[] {
  const fame = stables.map((stable) => log(1 + stable.fame));
  const mean = fame.reduce((sum, value) => sum + value, 0) / fame.length;
  const spread = sqrt(fame.reduce((sum, value) => sum + (value - mean) * (value - mean), 0) / fame.length);
  return fame.map((value) =>
    spread === 0 ? 1 : exp((world.settings.offers.nameWeight * (value - mean)) / spread),
  );
}
