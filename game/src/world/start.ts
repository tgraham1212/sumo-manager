// An invented start: stables, wrestlers and a first ranking list. Its first decades are left out of
// every comparison with real sumo, because careers need time to grow by themselves.

import { bornGrowth, nextTraining } from "../careers/growth.ts";
import { ABROAD } from "../careers/recruits.ts";
import { luck, type Luck } from "./luck.ts";
import { onLine, within } from "./maths.ts";
import { ringName, stableNames } from "./names.ts";
import type { Settings } from "./settings.ts";
import { HIGHEST_LEVEL, LOWEST_LEVEL, type Stable, type World, type Wrestler } from "./state.ts";
import { type Place, type Rank, TITLE } from "./types.ts";

export function newWorld(seed: number, settings: Settings): World {
  const source = luck(seed, "start", 0);
  const names = new Set<string>();
  const newName = () => {
    const name = ringName(names, source);
    names.add(name);
    return name;
  };
  const stables: Stable[] = stableNames(settings.start.stables, source).map((name, id) => ({
    id,
    name,
    master: newName(),
    fame: 0,
    training: nextTraining(0, source, settings.growth),
  }));
  const wrestlers: Wrestler[] = [];
  let places = stables.length; // for wrestlers from abroad, one in each stable
  for (let id = 0; id < settings.start.wrestlers; id++) {
    const who = startingWrestler(id, newName(), places > 0, settings, source);
    if (who.route === ABROAD) places--;
    wrestlers.push(who);
  }
  // Everyone gets a stable: first one wrestler for each, then by lot.
  const open = new Set(stables.map(({ id }) => id)); // stables without a wrestler from abroad
  source.shuffled(wrestlers).forEach((who, index) => {
    const options = who.route === ABROAD ? [...open] : stables.map(({ id }) => id);
    who.stable = index < stables.length ? index : options[source.below(options.length)];
    if (who.route === ABROAD) open.delete(who.stable);
  });
  const list = firstList(wrestlers);
  return { seed, settings, tournament: 0, wrestlers, stables, list, choices: [] };
}

/** Someone who has been in sumo for a while. The lower the id, the higher they start. */
function startingWrestler(
  id: number,
  name: string,
  mayBeFromAbroad: boolean,
  settings: Settings,
  source: Luck,
): Wrestler {
  const { start, bouts, recruits, growth } = settings;
  const level = within(
    LOWEST_LEVEL,
    onLine(start.places, start.levels, id) + start.levelSpread * source.normal(),
    HIGHEST_LEVEL,
  );
  // The youngest joined at 15, one tournament ago.
  const age = within(15 + 2 / 12, onLine(start.places, start.ages, id) + start.ageSpread * source.normal(), 40);
  const born = 12 * start.year - Math.round(12 * age); // months since the year 0
  const route = source.weighted(
    recruits.routes.map((weight, from) => (from === ABROAD && !mayBeFromAbroad ? 0 : weight)),
  );
  const joined = Math.min(born + Math.round(12 * recruits.ages[route]), 12 * start.year - 2);
  return {
    id,
    name,
    birth: { year: Math.floor(born / 12), month: 1 + (born % 12) },
    route,
    past: [],
    joined: { year: Math.floor(joined / 12), month: 1 + (joined % 12), day: 1 },
    left: null,
    stable: 0,
    level,
    best: level,
    ...bornGrowth(source, growth),
    form: within(-bouts.formLimit, bouts.formSpread * source.normal(), bouts.formLimit),
    steadiness: within(-2, source.normal(), 2),
    will: within(-2, source.normal(), 2),
    danger: false,
    returning: false,
    pressure: 0,
    lostSalary: 0,
    results: [],
    diary: [],
  };
}

/** One yokozuna and two of each rank below it, then everyone in the order they were made. */
function firstList(wrestlers: readonly Wrestler[]): Place[] {
  if (wrestlers.length < 402) throw new Error("A world starts with at least 402 wrestlers");
  const sizes: [title: number, size: number][] = [
    [TITLE.yokozuna, 1],
    [TITLE.ozeki, 2],
    [TITLE.sekiwake, 2],
    [TITLE.komusubi, 2],
    [TITLE.maegashira, 35],
    [TITLE.juryo, 28],
    [TITLE.makushita, 120],
    [TITLE.sandanme, 160],
    [TITLE.jonidan, wrestlers.length - 400],
    [TITLE.jonokuchi, 50],
  ];
  const ranks = sizes.flatMap(([title, size]) => Array.from({ length: size }, (_, i) => rankAt(title, i)));
  return wrestlers.map(({ id }) => ({ id, rank: ranks[id], special: false }));
}

const rankAt = (title: number, place: number): Rank => ({
  title,
  number: 1 + Math.floor(place / 2),
  side: place % 2,
});
