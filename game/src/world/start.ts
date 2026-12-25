// An invented start: stables, wrestlers and a first ranking list. Its first decades are left out of
// every comparison with real sumo, because careers need time to grow by themselves.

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
  }));
  const wrestlers = Array.from({ length: settings.start.wrestlers }, (_, id) =>
    startingWrestler(id, newName(), settings, source),
  );
  // Everyone gets a stable: first one wrestler for each, then by lot.
  source.shuffled(wrestlers).forEach((wrestler, index) => {
    wrestler.stable = index < stables.length ? index : source.below(stables.length);
  });
  const list = firstList(wrestlers);
  return { seed, settings, tournament: 0, wrestlers, stables, list };
}

/** Someone who has been in sumo for a while. The lower the id, the higher they start. */
function startingWrestler(id: number, name: string, settings: Settings, source: Luck): Wrestler {
  const { start, bouts } = settings;
  const level = within(
    LOWEST_LEVEL,
    onLine(start.places, start.levels, id) + start.levelSpread * source.normal(),
    HIGHEST_LEVEL,
  );
  const age = within(15, onLine(start.places, start.ages, id) + start.ageSpread * source.normal(), 40);
  const born = 12 * start.year - Math.round(12 * age); // months since the year 0
  return {
    id,
    name,
    birth: { year: Math.floor(born / 12), month: 1 + (born % 12) },
    stable: 0,
    level,
    form: within(-bouts.formLimit, bouts.formSpread * source.normal(), bouts.formLimit),
    steadiness: within(-2, source.normal(), 2),
  };
}

/** One yokozuna and two of each rank below it, then everyone in the order they were made. */
function firstList(wrestlers: readonly Wrestler[]): Place[] {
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
