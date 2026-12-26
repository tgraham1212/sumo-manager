// Who is yokozuna or ozeki on the next list. The others are placed by their results.

import { TITLE } from "../world/types.ts";
import type { Luck } from "../world/luck.ts";
import type { Settings } from "../world/settings.ts";
import { byWins, last, type Candidate, type Decision, type Promotions } from "./list.ts";
import { isWinning, ozekiChance, yokozunaChance } from "./promotion.ts";

export interface TopRanks {
  yokozuna: Candidate[];
  ozeki: Candidate[];
  dropped: Candidate[]; // from ozeki to sekiwake
  decisions: Decision[];
}

export function topRanks(
  candidates: readonly Candidate[],
  luck: Luck,
  settings: Settings["ranking"],
  given?: Promotions,
): TopRanks {
  const holders = (title: number) => candidates.filter((one) => last(one).rank.title === title);
  const old = { yokozuna: holders(TITLE.yokozuna), ozeki: holders(TITLE.ozeki) };
  const top: TopRanks = { yokozuna: ordered(old.yokozuna), ozeki: [], dropped: [], decisions: [] };
  const decide = ({ id }: Candidate, kind: Decision["kind"], chance = 1) =>
    top.decisions.push({ id, kind, chance });
  /** Settles a promotion by the given list if there is one, or by luck. */
  const promoted = (one: Candidate, kind: "yokozuna" | "ozeki", chance: number) => {
    const yes = given ? given[kind].includes(one.id) : chance > 0 && luck.chance(chance);
    if (yes) decide(one, kind, given ? 1 : chance);
    return yes;
  };

  for (const one of ordered(old.ozeki)) {
    if (promoted(one, "yokozuna", yokozunaChance(one.results, old.yokozuna.length, settings))) {
      top.yokozuna.push(one);
      continue;
    }
    const winning = isWinning(last(one));
    if (one.danger) decide(one, winning ? "saved" : "dropped");
    else if (!winning) decide(one, "danger");
    (one.danger && !winning ? top.dropped : top.ozeki).push(one);
  }

  for (const one of ordered(candidates.filter((one) => last(one).rank.title > TITLE.ozeki))) {
    if (one.returning && last(one).wins >= settings.winsToReturn) {
      decide(one, "restored");
      top.ozeki.push(one);
    } else if (promoted(one, "ozeki", ozekiChance(one.results, old.ozeki.length, settings))) {
      top.ozeki.push(one);
    }
  }
  return top;
}

const ordered = (some: readonly Candidate[]): Candidate[] =>
  byWins(some.map((one) => ({ one, ...last(one) }))).map(({ one }) => one);
