// Everything a world is made of. It is plain data, so it can be saved, copied and compared.

import type { Reason } from "../careers/leaving.ts";
import type { Injury } from "../injuries/hurt.ts";
import type { Entry } from "../stories/diary.ts";
import type { Birth, DateOnly, Place, Result } from "./types.ts";
import type { Settings } from "./settings.ts";

/** The hidden scale of how strong a wrestler is. */
export const LOWEST_LEVEL = 1;
export const HIGHEST_LEVEL = 250;

export interface World {
  seed: number;
  settings: Settings;
  /** How many tournaments have finished. The next one is this number, counted from 0. */
  tournament: number;
  /** Everyone who was ever in sumo. A wrestler's id is their place here. */
  wrestlers: Wrestler[];
  /** A stable's id is its place here. */
  stables: Stable[];
  /** The ranking list for the next tournament, from the top. */
  list: Place[];
  /** Every choice the masters made, oldest first. */
  choices: Choice[];
}

export interface Wrestler {
  id: number;
  name: string;
  real: boolean; // a real person, and not one the game made up
  birth: Birth;
  route: number; // where they came from, one of ROUTES
  past: PastResult[]; // as an amateur
  joined: DateOnly;
  left: { date: DateOnly; reason: Reason } | null;
  stable: number;
  level: number;
  best: number; // the highest level so far
  timing: number; // hidden: years by which growth runs late
  speed: number; // hidden: how fast they grow, where 1 is average
  form: number;
  steadiness: number; // personality: how little their form moves, where 0 is average
  will: number; // personality: the will to continue, where 0 is average
  proneness: number; // hidden: how easily they are hurt, where 1 is average
  injury: Injury | null; // the latest, until they are fit for a new tournament
  soreness: number; // points of level that an injury still costs
  danger: boolean; // an ozeki who had a losing record last time
  returning: boolean; // dropped from ozeki by the last list, so ten wins restore the rank
  pressure: number; // steps of pressure on a yokozuna to retire
  lostSalary: number; // tournaments since a salary was lost, or 0
  results: Result[];
  diary: Entry[];
}

export interface PastResult {
  event: string;
  year: number;
  best: number; // 1 is the title, 2 the final, 4 the semi-finals, and so on
  entry: "" | "makushita" | "sandanme"; // the special entry it earns
}

export interface Stable {
  id: number;
  name: string;
  real: boolean;
  master: string;
  fame: number; // grows with results, and fades
  training: number; // points a year it adds to its wrestlers' growth
}

export interface Choice {
  date: DateOnly;
  stable: number;
  options: readonly number[]; // recruits who could be made an offer, and NOBODY
  chosen: number;
}
