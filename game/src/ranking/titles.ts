// Who is sekiwake or komusubi on the next list.

import { compareRanks, TITLE, type Rank } from "../world/types.ts";
import type { Settings } from "../world/settings.ts";
import { first, type Passes } from "./fill.ts";
import { byWins } from "./list.ts";
import type { Standing } from "./points.ts";

export interface Titles {
  sekiwake: Standing[];
  komusubi: Standing[];
  rest: Standing[]; // everyone else, in the order of the old list
}

/** Dropped ozeki come last among the sekiwake. */
export function titles(
  some: readonly Standing[],
  dropped: readonly Standing[],
  passes: Passes,
  settings: Settings["ranking"],
): Titles {
  let rest = [...some];
  const take = (which: (one: Standing) => boolean): Standing[] => {
    const taken = byWins(rest.filter(which));
    rest = rest.filter((one) => !taken.includes(one));
    return taken;
  };
  const wasKomusubi = (one: Standing) => one.old.title === TITLE.komusubi;
  /** The best one who may rise, or fall, to a place below this rank. */
  const best = (above: Rank): Standing | undefined => {
    const may = (one: Standing) => one.winning || compareRanks(one.old, above) <= 0;
    return first(rest, passes, may) ?? first(rest, passes, () => true);
  };

  const sekiwake = take((one) => one.old.title === TITLE.sekiwake && one.winning);
  sekiwake.push(...take((one) => wasKomusubi(one) && one.wins >= settings.komusubiUp));
  while (sekiwake.length + dropped.length < 2 && rest.length) {
    const komusubi = byWins(rest.filter((one) => wasKomusubi(one) && one.winning))[0];
    const maegashira = best({ title: TITLE.ozeki, number: 1, side: 0 });
    const jumps = maegashira && maegashira.score < settings.jumpKomusubi;
    const next = komusubi && !jumps ? komusubi : maegashira;
    sekiwake.push(...take((one) => one === next));
  }
  sekiwake.push(...dropped);

  const komusubi = take((one) => wasKomusubi(one) && one.winning);
  komusubi.push(...take((one) => one.old.title === TITLE.sekiwake && one.wins === 7));
  for (;;) {
    const next = best({ title: TITLE.komusubi, number: 1, side: komusubi.length ? 0 : -1 });
    if (!next) break;
    if (komusubi.length >= 2 && !(next.winning && next.score < settings.extraKomusubi)) break;
    komusubi.push(...take((one) => one === next));
  }
  return { sekiwake, komusubi, rest };
}
