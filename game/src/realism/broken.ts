// Six worlds with one thing broken on purpose. The facts must tell each from the working world, or
// they would not notice if a real change broke it by mistake (Realism.4).

import type { Settings } from "../world/settings.ts";
import type { World } from "../world/state.ts";
import { TITLE } from "../world/types.ts";
import { judge } from "./verdict.ts";

export interface Broken {
  name: string;
  /** The fact that must move, and which way. */
  fact: string;
  moves: "up" | "down";
  /** How many years from the start show it. Nothing is left out: both worlds start the same. */
  years: number;
  /** Breaks a copy of the settings. */
  change: (settings: Settings) => void;
  /** Done after each tournament, for a rule that no setting can switch off. */
  after?: (world: World) => void;
}

const none = (values: number[]): void => void values.fill(0);

export const BROKEN: readonly Broken[] = [
  {
    // Nobody gets better, though they still fade with age. The first salaries fall too, but only in
    // worlds of 40 years or more, once the wrestlers of the invented start have left.
    name: "no growth",
    fact: "Average level of the top division",
    moves: "down",
    years: 5,
    change: ({ growth }) => {
      growth.points = growth.points.map((points) => Math.min(0, points));
      none(growth.luckPoints);
      none(growth.catchUp);
      growth.trainingSpread = 0;
    },
  },
  {
    // The better wrestler always wins, so the best one often wins all 15 bouts.
    name: "no luck in bouts",
    fact: "Perfect 15-0 champions",
    moves: "up",
    years: 3,
    change: ({ bouts }) => {
      bouts.pointWeight = 2.5; // one point better wins 92% of bouts; our maths refuses much more
      bouts.formSpread = 0;
    },
  },
  {
    name: "no retirement",
    fact: "All wrestlers",
    moves: "up",
    years: 3, // longer worlds grow large and slow, and their wrestlers too old
    change: ({ leaving }) => {
      leaving.byDivision.forEach(none);
      for (const chances of [leaving.firstYear, leaving.salaryAtOnce, leaving.salaryLater, leaving.pressureSteps]) {
        none(chances);
      }
      leaving.pressureMore = 0;
    },
  },
  {
    name: "no promotion to yokozuna",
    fact: "New yokozuna in ten years",
    moves: "down",
    years: 8,
    change: ({ ranking }) => {
      ranking.yokozunaFrom = 100; // one title is never enough
    },
    // Two titles in a row always promote, whatever the settings say. So an ozeki's title is taken
    // out of their results once the list is made, and never becomes the first of two.
    after: ({ wrestlers, list }) => {
      for (const { id, rank } of list) {
        const result = wrestlers[id].results.at(-1);
        if (rank.title === TITLE.ozeki && result) result.champion = false;
      }
    },
  },
  {
    name: "twice the recruits",
    fact: "All wrestlers",
    moves: "up",
    years: 3,
    change: ({ recruits }) => {
      recruits.yearly *= 2;
    },
  },
  {
    // Nobody is hurt, and no yokozuna or ozeki withdraws.
    name: "no absences",
    fact: "Top-division wrestlers missing any day",
    moves: "down",
    years: 3,
    change: ({ injuries, withdrawing }) => {
      injuries.afterLoss = 0;
      injuries.afterWin = 0;
      none(injuries.before);
      withdrawing.yokozunaStart = 0;
      withdrawing.yokozunaBehind = 0;
      withdrawing.yokozunaLosing = 0;
      withdrawing.yokozunaLost = 0;
      withdrawing.ozekiBehind = 0;
      withdrawing.ozekiLost = 0;
    },
  },
];

/** A world that must stop at its second tournament, to show that a run checks every one (Realism.5). */
export const IMPOSSIBLE: Pick<Broken, "name" | "change" | "after"> = {
  name: "an impossible age",
  change: () => {},
  after: ({ wrestlers }) => {
    wrestlers[0].birth = { year: 1900, month: 1 };
  },
};

const ANY = { low: -Infinity, high: Infinity };

/**
 * Whether a fact moved this way by more than luck. The averages may each be off by their margin, so
 * they must lie further apart than both margins together.
 */
export function hasMoved(moves: Broken["moves"], working: readonly number[], other: readonly number[]): boolean {
  const [before, after] = [judge(working, ANY, ANY), judge(other, ANY, ANY)];
  const change = after.average - before.average;
  return (moves === "up" ? change : -change) > before.margin + after.margin;
}
