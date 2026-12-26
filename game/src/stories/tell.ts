// Tells careers in sentences. Everything told comes from the diary and the results, and nothing is
// said about hidden numbers.

import { specialRank } from "../careers/recruits.ts";
import { ageAt, type DateOnly } from "../world/calendar.ts";
import type { World, Wrestler } from "../world/state.ts";
import {
  compareRanks,
  division,
  DIVISION_NAMES,
  isSalaried,
  type Rank,
  type Result,
  TITLE,
  TITLE_NAMES,
} from "../world/types.ts";
import type { Cause, Entry, Turn } from "./diary.ts";

type Hurt = Extract<Cause, { why: "injury" }>;

export interface Told {
  title: string;
  sentences: string[];
}

/** Three wrestlers who retired after the start-up years: the most titles, one of middling success, one that surprised. */
export function pickCareers(world: World, from: number): Wrestler[] {
  const open = world.wrestlers.filter(({ joined, left }) => left && joined.year >= from);
  const take = (score: (who: Wrestler) => number): Wrestler[] => {
    if (open.length === 0) return [];
    const scores = open.map(score);
    return open.splice(scores.indexOf(Math.max(...scores)), 1);
  };
  const greatest = take((who) => championships(who).length);
  const surprising = take((who) => surprise(who)?.size ?? 0);
  return [...greatest, ...take(middling), ...surprising];
}

export function tellCareer(world: World, who: Wrestler): Told {
  const say = voice(who);
  const { title, first } = opening(world, who, say);
  const sentences = [
    first,
    ...origins(world, who, say),
    ...climb(who, say),
    ...topDivision(world, who, say),
    ...setbacks(world, who, say),
    ...decline(who, say),
    ...ending(world, who, say),
  ];
  return { title, sentences };
}

// Which careers are told

const GREAT = 4; // championships from which a career is great, and no longer a surprise

interface Surprise {
  kind: "late" | "slow" | "outsider" | "fall";
  size: number; // 1 is rare, even among those who reached the top division
}

/** What nobody expected of a career, or null if it went as most do. */
export function surprise(who: Wrestler): Surprise | null {
  const { results } = who;
  const won = championships(who);
  if (results.length === 0 || won.length >= GREAT) return null;
  const highest = highestRank(who);
  const found: Surprise[] = [{ kind: "outsider", size: lowest(won) / 12 }];
  if (highest.title <= TITLE.komusubi) {
    const age = arrival(who, highest.title)?.age ?? 0;
    found.push({ kind: "late", size: (age - 26) / 8 });
    found.push({ kind: "slow", size: results.findIndex(({ rank }) => isSalaried(rank)) / 55 });
  }
  if (highest.title <= TITLE.sekiwake && !isSalaried(results[results.length - 1].rank)) {
    found.push({ kind: "fall", size: 36 / sinceTheTop(who, highest) });
  }
  const best = found.reduce((most, next) => (next.size > most.size ? next : most));
  return best.size >= 1 ? best : null;
}

/** The lowest maegashira rank a championship was won from, or 0. */
const lowest = (won: readonly Result[]): number =>
  Math.max(0, ...won.filter(({ rank }) => rank.title === TITLE.maegashira).map(({ rank }) => rank.number));

/** Tournaments from the last one at the highest rank to the first without a salary after it. */
function sinceTheTop({ results }: Wrestler, highest: Rank): number {
  const last = results.findLastIndex(({ rank }) => rank.title === highest.title);
  return results.slice(last).findIndex(({ rank }) => !isSalaried(rank));
}

/** A long career whose best was juryo or the lower top division. The more ups and downs, the better. */
function middling(who: Wrestler): number {
  const highest = highestRank(who);
  const isBetween = isSalaried(highest) && compareRanks(highest, { title: TITLE.maegashira, number: 5, side: 0 }) >= 0;
  const isTold = isBetween && championships(who).length === 0 && !surprise(who) && who.results.length >= 60;
  return (isTold ? 1 + entries(who, "salary lost").length : 0) + who.results.length / 1000;
}

// The parts of a career

function opening(world: World, who: Wrestler, say: Voice): { title: string; first: string } {
  const { name, results } = who;
  const won = championships(who);
  const kind = surprise(who)?.kind;
  const highest = highestRank(who);

  if (won.length >= GREAT) {
    const title = `${name}, ${count(won.length)} championships`;
    const better = world.wrestlers.filter((other) => championships(other).length > won.length).length;
    if (better === 0) {
      return { title, first: `Nobody in this world has won more top-division championships than ${name}, who took ${count(won.length)}.` };
    }
    const place = better > 12 ? "" : `, and only ${plural(better, "wrestler")} in this world's history won more`;
    return { title, first: `${name} won ${count(won.length)} top-division championships${place}.` };
  }
  if (kind === "outsider") {
    const win = won.find(({ rank }) => rank.number === lowest(won)) as Result;
    const field = world.wrestlers.flatMap(({ results: theirs }) =>
      theirs.filter(({ date, rank }) => isSame(date, win.date) && division(rank) === 0),
    );
    const above = field.filter(({ rank }) => compareRanks(rank, win.rank) < 0).length;
    return {
      title: `${name}, champion from ${TITLE_NAMES[win.rank.title]} ${win.rank.number}`,
      first: `When ${name} won the championship of the top division in ${when(win.date)}, ${above} of its ${field.length} wrestlers were ranked above them.`,
    };
  }
  if (kind === "late") {
    const age = arrival(who, highest.title)?.age ?? 0;
    const retired = world.wrestlers.filter(({ left, results: theirs }) => left && theirs.some(({ rank }) => division(rank) === 0));
    const gone = retired.filter(({ birth, left }) => left && ageAt(birth, left.date) < age).length / retired.length;
    const share = gone < 0.5 ? "" : `, an age by which ${tenths(gone)} top-division wrestlers of this world have retired`;
    return {
      title: `${name}, ${TITLE_NAMES[highest.title]} at ${Math.floor(age)}`,
      first: `${name} became ${say.rank(highest.title, `at ${Math.floor(age)}`)}${share}.`,
    };
  }
  if (kind === "slow") {
    const wait = results.findIndex(({ rank }) => isSalaried(rank));
    const stay = count(Math.floor(wait / 6));
    return {
      title: `${name}, ${stay} years without a salary`,
      first: `${name} fought for ${stay} years and ${wait} tournaments before earning a salary, and still climbed to ${say.rank(highest.title)}.`,
    };
  }
  if (kind === "fall") {
    const after = `and ${count(sinceTheTop(who, highest))} tournaments later was fighting without a salary`;
    return {
      title: `${name}, from ${TITLE_NAMES[highest.title]} to no salary`,
      first: `${name} stood at ${say.rank(highest.title, after)}.`,
    };
  }
  if (highest.title < TITLE.maegashira || won.length > 0) {
    const prize = won.length > 0 ? ` and won ${plural(won.length, "championship")}` : "";
    return {
      title: `${name}, ${TITLE_NAMES[highest.title]}`,
      first: `In ${results.length} tournaments ${name} rose as high as ${say.place(highest)}${prize}.`,
    };
  }
  if (isSalaried(highest)) {
    const lost = entries(who, "salary lost").length;
    return {
      title: `${name}, ${results.length} tournaments`,
      first: `${name} was neither a star nor a failure: ${results.length} tournaments, a highest rank of ${say.place(highest)}${lost > 1 ? `, and a salary lost ${times(lost)}` : ""}.`,
    };
  }
  if (results.length === 0) return { title: `${name}, a career that never began`, first: `${name} never fought in a tournament.` };
  const stay = results.length < 6 ? plural(results.length, "tournament") : plural(Math.floor(results.length / 6), "year");
  return { title: `${name}, ${stay} in sumo`, first: `${name} spent ${stay} in sumo and never earned a salary.` };
}

const FROM = ["junior high school", "high school", "a job or some college", "university", "abroad"];

function origins(world: World, who: Wrestler, say: Voice): string[] {
  const { joined, past, route } = who;
  const told = [`They came from ${FROM[route]} ${say.on(joined, true)}.`];

  const start = specialRank(who);
  const best = Math.min(...past.map((one) => one.best));
  if (start || best <= 4) {
    const levels = [...new Set(past.map((one) => one.best))].sort((a, b) => a - b).slice(0, 2);
    const feats = levels.map(
      (level, index) => `${index > 0 && best > 1 ? FEATS[level].replace("reached ", "") : FEATS[level]} ${listed(past.filter((one) => one.best === level).map(({ event }) => `the ${event}`))}`,
    );
    told.push(
      start
        ? `As an amateur they had ${listed(feats)}, which let them start in ${say.rank(start.title, "instead of at the bottom")}.`
        : `As an amateur they had ${listed(feats)}, but they were too old to be given a head start.`,
    );
  }

  const offers = cause(who.diary[0], "offers");
  if (!offers) return told;
  const house = world.stables[offers.stable].name;
  const asked = `There were offers from ${offers.offers === world.stables.length ? "all " : ""}${count(offers.offers)} stables, and`;
  const isPair = offers.offers === 2;
  const reasons = {
    "only offer": `${house} was the only stable to offer them a place.`,
    name: `${asked} they chose ${house}, ${isPair ? "the more famous of the two" : "the most famous of them"}.`,
    room: `${asked} they chose ${house}, ${isPair ? "the less crowded of the two" : "the least crowded of them"}.`,
    feeling: [
      `${asked} they chose ${house} on a feeling: it did not stand out for its fame or for its space.`,
      `${asked} it was not fame or space that decided it: they simply liked ${house}.`,
      `${asked} they went with their heart, to ${house}.`,
    ][who.id % 3],
  };
  return [...told, reasons[offers.reason]];
}

const FEATS: Record<number, string> = {
  1: "won",
  2: "reached the final of",
  4: "reached the semi-finals of",
  8: "reached the quarter-finals of",
  16: "reached the last 16 of",
  32: "reached the last 32 of",
};

/** From the first tournament to the top division, or as far as they came. */
function climb(who: Wrestler, say: Voice): string[] {
  const { results } = who;
  const told: string[] = [];
  const paid = results.findIndex(({ rank }) => isSalaried(rank));
  const before = paid < 0 ? results : results.slice(0, paid);
  const last = before[before.length - 1];

  const early = before.filter((result) => result !== last && result.wins === 7);
  const feat = early.find(({ champion }) => champion) ?? early[0];
  if (feat && championships(who).length < GREAT) {
    const name = DIVISION_NAMES[division(feat.rank)];
    told.push(
      feat.champion
        ? `The first sign of something was a perfect 7-0 and the ${name} title in ${when(feat.date)}.`
        : `In ${when(feat.date)} they won all seven of their bouts in ${name}, and only a playoff kept them from its title.`,
    );
  }
  if (paid < 0) {
    if (last) told.push(`Their best rank was ${say.place(highestRank(who))}.`);
    return told;
  }

  const deed = (result: Result): string =>
    `${fought(result, say)}${result.champion ? " and the division's title" : ""} ${say.on(result.date)}`;
  if (!last) {
    told.push("They already had a salary when this world began.");
  } else if (before.length <= 8) {
    told.push(`It took only ${plural(before.length, "tournament")} to win a salary: ${deed(last)} put ${who.name} in ${say.rank(TITLE.juryo)}.`);
  } else if (before.length <= 30) {
    told.push(`After ${count(before.length)} tournaments, ${deed(last)} earned ${who.name} a place in ${say.rank(TITLE.juryo)}.`);
  } else {
    const waited = before.filter(({ rank }) => rank.title === TITLE.makushita).length;
    told.push(
      `The climb was slow, and ${count(waited)} of the first ${before.length} tournaments were spent in ${say.rank(TITLE.makushita, "one step short of a salary")}.`,
      `At last ${deed(last)} earned ${who.name} a place in ${say.rank(TITLE.juryo)}.`,
    );
  }

  const top = results.findIndex(({ rank }) => division(rank) === 0);
  if (top < 0) return [...told, ...nearly(who, say)];
  if (top === 0) return told; // there when this world began
  const deciding = results[top - 1];
  const wait = top - paid;
  const lost = entries(who, "salary lost").filter(({ date }) => isBefore(date, deciding.date)).length;
  const result = `${score(deciding)}${deciding.champion ? " and the division's title" : ""} ${say.on(deciding.date)}`;
  if (lost > 0) {
    told.push(`Keeping it was harder: they lost the salary ${times(lost)} and won it back before ${result} took them to the top division.`);
  } else if (wait <= 4) {
    told.push(`${capital(plural(wait, "tournament"))} later ${result} took them to the top division.`);
  } else {
    const second = results.slice(paid, top - 1).find(({ champion }) => champion);
    const title = second ? `, and won its title in ${when(second.date)},` : "";
    told.push(`They spent ${count(wait)} tournaments there${title} before ${result} took them to the top division.`);
  }
  return told;
}

/** How close a wrestler came who never fought in the top division. */
function nearly({ results }: Wrestler, say: Voice): string[] {
  const paid = results.filter(({ rank }) => isSalaried(rank));
  const nearest = paid.reduce((most, next) => (compareRanks(next.rank, most.rank) < 0 ? next : most));
  const best = paid.reduce((most, next) => (next.wins > most.wins ? next : most));
  const told = [`The top division was never closer than ${say.on(nearest.date, true)}, when they finished ${record(nearest)} at ${say.place(nearest.rank)}.`];
  if (best !== nearest && isWinning(best)) {
    told.push(`Their best tournament with a salary was ${fought(best, say)} in ${when(best.date)}${best.champion ? ", which won the division's title" : ""}.`);
  }
  return told;
}

/** The best years: ranks, championships and rivals. */
function topDivision(world: World, who: Wrestler, say: Voice): string[] {
  const top = who.results.filter(({ rank }) => division(rank) === 0);
  if (top.length === 0) return [];
  const won = championships(who);
  const ranks = entries(who, "new top rank");
  if (ranks.length + won.length === 0) return rankAndFile(who, top, say);

  const [first, ...more] = won;
  const events = ranks.map((entry, index) => ({
    date: entry.date,
    tell: () => promotion(who, entry, ranks.at(index + 1), ranks.slice(0, index).at(-1), first, say),
  }));
  if (first) events.push({ date: first.date, tell: () => [firstChampionship(who, first, more.length, say)] });
  if (more.length > 0 && won.length < GREAT) {
    const start = more.length === 1 ? "Another championship" : `${capital(count(more.length))} more championships`;
    events.push({ date: more[0].date, tell: () => [`${start} followed, in ${listed(more.map(({ date }) => when(date)))}.`] });
  }
  entries(who, "dropped").forEach((entry, index) => {
    events.push({ date: entry.date, tell: () => [fall(who, entry, index > 0)] });
  });
  events.sort((a, b) => (isBefore(a.date, b.date) ? -1 : isBefore(b.date, a.date) ? 1 : 0));
  const told = events.flatMap(({ tell }) => tell());
  told.push(...reign(who, won), ...dangers(who));

  const ties = top.filter((result) => result.playoff && !result.champion).length;
  if (ties > 0 && won.length < GREAT) {
    told.push(`${capital(times(ties))} ${won.length > 0 ? "more " : ""}they tied for first place and lost the playoff.`);
  }
  const rival = nearestRival(world, who, top);
  if (rival && won.length >= GREAT) {
    told.push(
      rival.won < won.length
        ? `Their nearest rival, ${rival.name}, won ${count(rival.won)} in the same years.`
        : `Even so, the same years saw ${rival.name} win ${count(rival.won)}.`,
    );
  } else if (rival && rival.won >= 5) {
    told.push(`Those were the years of ${rival.name}, who won ${count(rival.won)} championships in that time.`);
  }
  return told;
}

/** The first championship, and the new rank that came with it. */
function firstChampionship(who: Wrestler, first: Result, more: number, say: Voice): string {
  const lift = entries(who, "new top rank").find(({ date }) => isSameMonth(date, first.date))?.rank;
  const start = more > 0 ? "The first championship" : "Their one championship";
  const rank = lift ? `, and it made them ${say.rank(lift.title)}` : "";
  return `${start} came ${say.on(first.date)} with ${fought(first, say)}${playoff(who, first)}${rank}.`;
}

/** A new rank above the rank and file, unless the first championship tells it. */
function promotion(
  who: Wrestler,
  { age, causes, date, rank }: Entry,
  next: Entry | undefined,
  previous: Entry | undefined,
  first: Result | undefined,
  say: Voice,
): string[] {
  const isTold = (entry: Entry): boolean => first !== undefined && isSameMonth(entry.date, first.date);
  const result = who.results.find((one) => isSameMonth(one.date, date));
  if (!rank || !result || (first && isSameMonth(date, first.date))) return [];
  const isAgain = arrival(who, rank.title)?.date !== date;
  const passed = previous && !isAgain ? Math.floor(age - previous.age) : 0;
  const wait = passed >= 4 ? `The next step up took ${count(passed)} years: ` : "";
  const start = (text: string): string => (wait ? wait + text : capital(text));
  const run = causes.find((one) => one.why === "run");
  if (run) {
    const titles = run.titles === 0 ? "" : run.titles === 1 ? " and a championship" : ` and ${count(run.titles)} championships`;
    const how =
      run.titles === 2 && run.tournaments === 2
        ? "a second championship in a row"
        : `${run.wins} wins${titles} in ${count(run.tournaments)} tournaments`;
    return [`${start(say.on(date, true))}, ${how} made them ${say.rank(rank.title)}${isAgain ? " again" : ""}.`];
  }
  const isBrief = next?.rank?.title === TITLE.sekiwake && !isTold(next) && next.age - age < 4;
  if (isBrief) return []; // told with the next one
  const how = `${score(result)} ${say.on(date)} made them`;
  if (previous?.rank?.title === TITLE.komusubi && !isTold(previous) && !wait) {
    const step = say.rank(TITLE.komusubi, `after ${when(previous.date)}`);
    return [`They were ${step}, and ${how} ${say.rank(rank.title)}.`];
  }
  return [`${start(how)} ${say.rank(rank.title)}.`];
}

/** A great champion's best years. */
function reign({ results }: Wrestler, won: readonly Result[]): string[] {
  if (won.length < GREAT) return [];
  const [first, last] = [won[0], won[won.length - 1]];
  const held = results.indexOf(last) - results.indexOf(first) + 1;
  const told = [`Of the ${held} championships from ${when(first.date)} to ${when(last.date)}, they won ${count(won.length)}.`];

  let best: Result[] = [];
  let streak: Result[] = [];
  for (const result of results) {
    streak = won.includes(result) ? [...streak, result] : [];
    if (streak.length > best.length) best = streak;
  }
  const perfect = won.filter(({ losses, absences }) => losses + absences === 0).length;
  const tied = won.filter((result) => result.playoff).length;
  const kinds = [
    ...(perfect > 0 ? [`${count(perfect)} without losing a bout`] : []),
    ...(tied > 0 ? [`${count(tied)} after a playoff`] : []),
  ];
  const facts = [
    ...(kinds.length > 0 ? [`they won ${listed(kinds)}`] : []),
    ...(best.length > 2 ? [`the longest run was ${count(best.length)} in a row, from ${when(best[0].date)}`] : []),
  ];
  if (facts.length > 0) told.push(`${capital(facts.join("; "))}.`);
  return told;
}

/** How an ozeki lost the rank, and whether the next tournament won it back. */
function fall(who: Wrestler, { date }: Entry, isAgain: boolean): string {
  const next = who.results[who.results.findIndex((one) => isSameMonth(one.date, date)) + 1];
  const isBack = next && entries(who, "restored").some((entry) => isSameMonth(entry.date, next.date));
  const back = isBack ? `, but ${score(next)} in the next tournament brought it straight back` : "";
  return isAgain
    ? `They lost the rank again in ${when(date)}${back}.`
    : `Two losing records in a row cost them the rank in ${when(date)}${back}.`;
}

/** The dangers of an ozeki who never lost the rank, nor left it for a higher one. */
function dangers(who: Wrestler): string[] {
  const risks = entries(who, "danger").length;
  if (risks === 0 || entries(who, "dropped").length > 0 || highestRank(who).title === TITLE.yokozuna) return [];
  const isSaved = entries(who, "saved").length === risks;
  const end = !isSaved ? "" : risks === 1 ? ", and saved themselves in the next tournament" : ", and saved themselves every time";
  return [`Two losing records in a row cost an ozeki the rank; they had a first one ${times(risks)}${end}.`];
}

/** The others' most championships while this wrestler was in the top division. */
function nearestRival(world: World, who: Wrestler, top: readonly Result[]): { name: string; won: number } | null {
  const [from, to] = [top[0].date, top[top.length - 1].date];
  const rivals = world.wrestlers
    .filter((other) => other !== who)
    .map((other) => ({
      name: other.name,
      won: championships(other).filter(({ date }) => !isBefore(date, from) && !isBefore(to, date)).length,
    }));
  const best = rivals.reduce((most, next) => (next.won > most.won ? next : most));
  return best.won > 0 ? best : null;
}

/** A stay in the top division without a named rank or a championship. */
function rankAndFile({ results }: Wrestler, top: readonly Result[], say: Voice): string[] {
  const best = top.reduce((most, next) => (next.wins > most.wins ? next : most));
  const winning = top.filter(isWinning).length;
  const stay = top.length === 1 ? "one tournament" : `${count(top.length)} of their ${results.length} tournaments`;
  const told = [
    winning === 0
      ? `They fought ${stay} there, and never had a winning record.`
      : `They fought ${stay} there, and the best of it was ${fought(best, say)} in ${when(best.date)}.`,
  ];
  const second = results.find(({ champion, date, rank }) => champion && rank.title === TITLE.juryo && isBefore(top[0].date, date) && isBefore(date, top[top.length - 1].date));
  if (second) told.push(`Between stays they also won the juryo title, with ${score(second)} in ${when(second.date)}.`);
  return told;
}

/** The injury that cost the most, unless it ended the career, and how often they were absent. */
function setbacks(world: World, who: Wrestler, say: Voice): string[] {
  const { injury, left, results } = who;
  const absent = entries(who, "absent");
  if (absent.length === 0) return [];
  const whole = (entry: Entry): boolean => {
    const record = cause(entry, "record");
    return record !== undefined && record.wins + record.losses === 0;
  };
  // Every entry about the same injury holds the same cause.
  const injuries = new Map<string, { hurt: Hurt; entries: Entry[] }>();
  for (const entry of absent) {
    const hurt = entry.causes.findLast((one): one is Hurt => one.why === "injury");
    if (!hurt || (left?.reason === "injury" && injury && isSame(hurt.date, injury.date))) continue;
    const key = JSON.stringify(hurt);
    injuries.set(key, { hurt, entries: [...(injuries.get(key)?.entries ?? []), entry] });
  }
  const worst = [...injuries.values()]
    .map((one) => ({ ...one, missed: one.entries.filter(whole).length }))
    .reduce<{ hurt: Hurt; entries: Entry[]; missed: number } | null>((most, one) => (one.missed > (most?.missed ?? 0) ? one : most), null);

  const told: string[] = [];
  if (worst) {
    const { hurt, missed } = worst;
    const before = results.findLast(({ date }) => !isBefore(hurt.date, date));
    const after = results.find(({ date }) => isBefore((worst.entries.at(-1) as Entry).date, date));
    const place = ({ rank: { title, number } }: Result): number => 1000 * title + (title < TITLE.maegashira ? 0 : number);
    const isFall = before && after && place(after) > place(before);
    const cost = plural(missed, "tournament");
    const start = `The worst of their injuries, ${hurt.day === 0 ? "before the tournament" : `in a bout with ${world.wrestlers[hurt.opponent].name}`} ${say.on(hurt.date, true)},`;
    const end = hurt.day === 0 ? `cost them ${cost}` : `kept them out of the next ${missed === 1 ? "tournament" : cost}`;
    const back = isFall ? `, and they came back at ${say.place(after.rank)} instead of ${say.place(before.rank)}` : "";
    told.push(`${start} ${end}${back}.`);
  }
  if (absent.length > 1 || !worst) {
    const chosen = absent.filter((entry) => cause(entry, "withdrew")).length;
    const choice = chosen === 0 ? "" : chosen === absent.length ? ", always by choice" : `, ${times(chosen)} by choice`;
    told.push(`They missed days in ${count(absent.length)} of their ${plural(results.length, "tournament")}${choice}.`);
  }
  return told;
}

/** What went wrong at the end. */
function decline(who: Wrestler, say: Voice): string[] {
  const { results } = who;
  const [comment] = entries(who, "comment");
  const [voice, criticised] = [cause(comment, "voice"), cause(comment, "record")];
  if (comment && voice && criticised) {
    const later = championships(who).filter(({ date }) => isBefore(comment.date, date));
    const last = later.at(-1);
    const start = `The first public criticism came from ${voice.who} after ${score(criticised)} ${say.on(comment.date, true)}`;
    if (!last) return [`${start}.`];
    return [
      later.length === 1
        ? `${start}, but one more championship followed ${say.on(last.date, true)}.`
        : `${start}, but ${count(later.length)} more championships followed, the last of them ${say.on(last.date, true)}.`,
    ];
  }

  const told: string[] = [];
  const named = results.findLastIndex(({ rank }) => rank.title < TITLE.maegashira);
  const after = results.slice(named + 1);
  if (named >= 0 && after.length > 0) {
    const losing = after.filter((result) => !isWinning(result)).length;
    const rest = after.length < 6 || losing < 0.6 * after.length ? "" : `; ${count(losing)} of the ${after.length} tournaments after that were losing ones`;
    told.push(`They last held a named rank ${say.on(results[named].date, true)}${rest}.`);
  }
  const top = results.findLastIndex(({ rank }) => division(rank) === 0);
  if (top >= 0 && top < results.length - 1) {
    told.push(`${capital(score(results[top]))} ${say.on(results[top].date)} sent them out of the top division for good.`);
  }
  const lost = entries(who, "salary lost").map(({ date }) => date.year);
  const regained = entries(who, "salary won").length - 1 - (wonOnLeaving(who) ? 1 : 0);
  if (lost.length > 1) {
    const back = regained === lost.length ? "every time" : regained === lost.length - 1 ? "every time but the last" : times(regained);
    told.push(`The salary went ${times(lost.length)} between ${lost[0]} and ${lost[lost.length - 1]}, and they won it back ${back}.`);
  }
  return told;
}

/** Why they stopped, and the career in one line. */
function ending(world: World, who: Wrestler, say: Voice): string[] {
  const { injury, left, results } = who;
  const last = results.at(-1);
  if (!left) return [];
  const at = `in ${when(left.date)}, at ${Math.floor(ageAt(who.birth, left.date))}`;
  if (!last) return [`They left ${at}, before their first tournament.`];

  const lost = entries(who, "salary lost");
  const end = fought(last, say) + (wonOnLeaving(who) ? ", which would have brought a salary" : "");
  const blow = injury && injury.day > 0 ? `in a bout with ${world.wrestlers[injury.opponent].name}` : "before their last tournament";
  const why = {
    pressure: `A yokozuna cannot be demoted, only retire: after ${score(last)} ${who.name} gave in to the pressure ${at}.`,
    "never settled in": `They never settled in, and left ${at}.`,
    "lost the salary": lost.some(({ date }) => isSame(date, left.date))
      ? `When ${end} cost them the salary${lost.length > 1 ? " again" : ""}, they did not try to win it back, and retired ${at}.`
      : `They fought on without a salary for a while, and gave up ${at}, after ${end}.`,
    age: isWinning(last) && division(last.rank) === 0
      ? `They were still winning when they decided it was time: ${end} was their last tournament, ${at}.`
      : `Age decided the rest, and ${who.name} retired ${at}, after ${end}.`,
    injury: `They were hurt ${blow} and never came back: they retired ${at}, after ${end}.`,
    "far below their best": `They were no longer the wrestler they had been, and stopped ${at}, after ${end}.`,
    "another path": `${who.name} left sumo for another path ${at}, after ${end}.`,
  }[left.reason];

  const top = results.filter(({ rank }) => division(rank) === 0);
  const all = tally(results);
  if (top.length === 0) {
    return [why, `The whole record: ${all} in ${plural(results.length, "tournament")}, and never above ${say.place(highestRank(who))}.`];
  }
  const won = championships(who).length;
  if (won + entries(who, "new top rank").length === 0) {
    return [why, `The whole record: ${all}, of which ${tally(top)} came in the top division.`];
  }
  const reigned = results.filter(({ rank }) => rank.title === TITLE.yokozuna).length;
  const rank = reigned > 0 ? `${plural(reigned, "tournament")} as yokozuna` : `a highest rank of ${say.place(highestRank(who))}`;
  const prize = won === 0 ? "no championship" : plural(won, "championship");
  return [why, `The record in the top division: ${tally(top)}, ${prize}, and ${rank}.`];
}

// Facts about a wrestler

const championships = ({ results }: Wrestler): Result[] =>
  results.filter(({ champion, rank }) => champion && division(rank) === 0);

const entries = ({ diary }: Wrestler, turn: Turn): Entry[] => diary.filter((entry) => entry.turn === turn);

/** The first time at a rank above the rank and file. */
const arrival = (who: Wrestler, title: number): Entry | undefined =>
  entries(who, "new top rank").find(({ rank }) => rank?.title === title);

/** The highest rank on any list, even one they never fought at. */
const highestRank = ({ diary, results }: Wrestler): Rank =>
  [...results.map(({ rank }) => rank), ...diary.flatMap(({ rank }) => (rank ? [rank] : []))].reduce(
    (best, rank) => (compareRanks(rank, best) < 0 ? rank : best),
    { title: TITLE.jonokuchi, number: Infinity, side: 1 },
  );

/** Whether the last tournament earned a salary that they never came back for. */
const wonOnLeaving = (who: Wrestler): boolean =>
  entries(who, "salary won").some(({ date }) => who.left !== null && isSame(date, who.left.date));

function cause<Why extends Cause["why"]>(entry: Entry | undefined, why: Why): Extract<Cause, { why: Why }> | undefined {
  return entry?.causes.find((one): one is Extract<Cause, { why: Why }> => one.why === why);
}

function playoff(who: Wrestler, result: Result): string {
  const entry = who.diary.find(({ date, turn }) => turn === "title" && isSameMonth(date, result.date));
  const tied = cause(entry, "playoff")?.tied ?? 0;
  return tied === 0 ? "" : tied === 2 ? ", after a playoff" : `, after a playoff between ${count(tied)}`;
}

// Words

const MONTHS = `January February March April May June July August September October November
  December`.split(/\s+/);
const NUMBERS = "no one two three four five six seven eight nine ten eleven twelve".split(" ");
const MEANINGS = [
  "the highest rank",
  "the second-highest rank",
  "the third-highest rank",
  "the lowest of the four named ranks",
  "the rank and file of the top division",
  "the second division, where salaries begin",
  "the third division",
  "the fourth division",
  "the fifth division",
  "the lowest division",
];

interface Voice {
  /** The name of a rank, and more words after it. */
  rank: (title: number, more?: string) => string;
  /** The name and number of a rank. */
  place: (rank: Rank) => string;
  /** A month, and how old the wrestler was. More words may follow it in the sentence. */
  on: (date: DateOnly, isEnd?: boolean) => string;
}

/** Explains each rank the first time, and gives an age only when it has changed. */
function voice({ birth }: Wrestler): Voice {
  const known = new Set<number>();
  let told = 0;
  const meaning = (title: number): string => {
    if (known.has(title)) return "";
    known.add(title);
    return MEANINGS[title];
  };
  return {
    rank(title, more = "") {
      const what = meaning(title);
      return TITLE_NAMES[title] + (what && `, ${what}${more && ","}`) + (more && ` ${more}`);
    },
    place({ title, number }) {
      const what = meaning(title);
      return TITLE_NAMES[title] + (title < TITLE.maegashira ? "" : ` ${number}`) + (what && ` (${what})`);
    },
    on(date, isEnd = false) {
      const age = Math.floor(ageAt(birth, date));
      const isNew = age !== told;
      told = age;
      return `in ${when(date)}${isNew ? `, at ${age}${isEnd ? "" : ","}` : ""}`;
    },
  };
}

const when = ({ year, month }: DateOnly): string => `${MONTHS[month - 1]} ${year}`;
const isSameMonth = (a: DateOnly, b: DateOnly): boolean => a.year === b.year && a.month === b.month;
const isSame = (a: DateOnly, b: DateOnly): boolean => isSameMonth(a, b) && a.day === b.day;
const isBefore = (a: DateOnly, b: DateOnly): boolean => a.year < b.year || (a.year === b.year && a.month < b.month);

const record = ({ wins, losses, absences }: Pick<Result, "wins" | "losses" | "absences">): string =>
  `${wins}-${losses}${absences > 0 ? `-${absences}` : ""}`;
const score = (result: Pick<Result, "wins" | "losses" | "absences">): string =>
  `${result.wins === 8 || result.wins === 11 ? "an" : "a"} ${record(result)}`;
const fought = (result: Result, say: Voice): string =>
  `${score(result)} ${result.rank.title < TITLE.maegashira ? "as" : "at"} ${say.place(result.rank)}`;
const isWinning = ({ wins, losses, absences }: Result): boolean => wins > losses + absences;
const tally = (results: readonly Result[]): string =>
  `${count(sum(results.map(({ wins }) => wins)))} wins and ${count(sum(results.map(({ losses }) => losses)))} losses`;

const count = (value: number): string =>
  NUMBERS[value] ?? (value < 1000 ? `${value}` : `${Math.floor(value / 1000)},${`${1000 + (value % 1000)}`.slice(1)}`);
const times = (value: number): string => (value === 1 ? "once" : value === 2 ? "twice" : `${count(value)} times`);
const plural = (value: number, thing: string): string => `${count(value)} ${thing}${value === 1 ? "" : "s"}`;
const tenths = (share: number): string => (share >= 0.6 ? `${count(Math.floor(10 * share))} in ten` : "half of the");
const capital = (text: string): string => text[0].toUpperCase() + text.slice(1);
const listed = (items: readonly string[]): string =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);
