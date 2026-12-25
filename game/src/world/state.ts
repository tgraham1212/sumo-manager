// Everything a world is made of. It is plain data, so it can be saved, copied and compared.

import type { Birth, Place } from "./types.ts";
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
}

export interface Wrestler {
  id: number;
  name: string;
  birth: Birth;
  stable: number;
  level: number;
  form: number;
  steadiness: number; // personality: how little their form moves, where 0 is average
}

export interface Stable {
  id: number;
  name: string;
  master: string;
}
