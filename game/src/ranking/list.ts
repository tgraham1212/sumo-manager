// Turns the results of a tournament into the next ranking list.

import { TITLE, type Place, type Rank, type Result } from "../world/types.ts";
import type { Luck } from "../world/luck.ts";
import type { Settings } from "../world/settings.ts";
import { closeCalls } from "./close.ts";
import { fill } from "./fill.ts";
import { standings } from "./points.ts";
import { titles } from "./titles.ts";
import { topRanks } from "./top.ts";

export interface Candidate {
  id: number;
  results: readonly Result[]; // this wrestler's results, oldest first; the last one is the tournament just finished
  danger: boolean; // an ozeki who had a losing record last time
  returning: boolean; // dropped from ozeki by the list before this tournament
}

export interface Decision {
  id: number;
  // "danger": first losing record as ozeki. "saved": was in danger and had a winning record.
  // "restored": won the rank back at once.
  kind: "yokozuna" | "ozeki" | "restored" | "danger" | "saved" | "dropped";
  chance: number; // the chance the table gave, 1 where a rule decides
}

export interface NewList {
  places: Place[];
  decisions: Decision[];
}

/** Promotions that really happened, by id, for the replay of real lists. */
export interface Promotions {
  yokozuna: readonly number[];
  ozeki: readonly number[];
}

/**
 * Makes the next list.
 * @param candidates everyone still in sumo who was on the old list, in its order
 * @param newcomers ids of first-time wrestlers, who join at the bottom in this order
 * @param real given only by the replay: these promotions are made, and luck is switched off
 */
export function makeList(
  candidates: readonly Candidate[],
  newcomers: readonly number[],
  luck: Luck,
  settings: Settings["ranking"],
  real?: Promotions,
): NewList {
  const top = topRanks(candidates, luck, settings, real);
  const passes = closeCalls(settings, real ? undefined : luck);
  const all = standings(candidates, settings);
  const standingOf = new Map(all.map((one) => [one.id, one]));
  const placed = new Set([...top.yokozuna, ...top.ozeki, ...top.dropped].map((one) => one.id));
  const dropped = top.dropped.flatMap((one) => standingOf.get(one.id) ?? []);
  const { sekiwake, komusubi, rest } = titles(
    all.filter((one) => !placed.has(one.id)),
    dropped,
    passes,
    settings,
  );

  const titled = [top.yokozuna, top.ozeki, sekiwake, komusubi];
  const ranks = titledRanks(titled.map((group) => group.length));
  const lower = lowerRanks(ranks.length, rest.length + newcomers.length, settings);
  const open = lower.slice(0, rest.length);
  const filled = fill(open, rest, passes, settings.highestNewMaegashira);
  const ids = [...titled.flat(), ...filled].map((one) => one.id).concat(newcomers);
  const places = [...ranks, ...lower].map((rank, i): Place => ({ id: ids[i], rank, special: false }));
  return { places, decisions: top.decisions };
}

/**
 * The ranks above maegashira, for the number of wrestlers in each title.
 * They stand in pairs, east and west. If one is left over, the side is chosen that keeps
 * the list even: a single yokozuna in the east meets a single ozeki in the west.
 */
function titledRanks(counts: readonly number[]): Rank[] {
  let odd = 0;
  return counts.flatMap((count, title) => {
    const ranks = pairs(title, count);
    if (count % 2) ranks[count - 1].side = odd++ % 2;
    return ranks;
  });
}

/** The ranks from maegashira down, for the wrestlers left below the titles. */
function lowerRanks(titled: number, count: number, settings: Settings["ranking"]): Rank[] {
  const [top, ...others] = settings.sizes;
  const sizes = [Math.max(0, top - titled), ...others];
  // Everyone else goes to the two lowest divisions. Each has a usual size, and takes half of any
  // wrestlers above it. With fewer than usual, both shrink in proportion. Jonidan stays even, so it
  // ends in the west.
  const rest = Math.max(0, count - sizes.reduce((sum, size) => sum + size, 0));
  const { usualJonidan, usualJonokuchi } = settings;
  const both = usualJonidan + usualJonokuchi;
  const usual = usualJonidan + (rest > both ? (rest - both) / 2 : ((rest - both) * usualJonidan) / both);
  const jonidan = Math.min(rest, 2 * Math.round(usual / 2));
  return [...sizes, jonidan, rest - jonidan]
    .flatMap((size, i) => pairs(TITLE.maegashira + i, size))
    .slice(0, count);
}

const pairs = (title: number, count: number): Rank[] =>
  Array.from({ length: count }, (_, i) => ({ title, number: Math.floor(i / 2) + 1, side: i % 2 }));

/** The tournament that has just finished. */
export const last = (one: Candidate): Result => one.results[one.results.length - 1];

/** The most wins first. Those with the same number keep their order, after a champion among them. */
export const byWins = <T extends { wins: number; champion: boolean }>(some: readonly T[]): T[] =>
  [...some].sort((a, b) => b.wins - a.wins || Number(b.champion) - Number(a.champion));
