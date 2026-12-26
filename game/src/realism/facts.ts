// The facts of ticket #25: real sumo on one side, the simulated worlds on the other.
//
// The owner agreed every range below. They are decided rules, so they are not in the settings file.

import { TOURNAMENTS_A_YEAR } from "../world/calendar.ts";
import { TITLE } from "../world/types.ts";
import type { Note, Reign } from "./notes.ts";
import { type Answer, judge, type Range } from "./verdict.ts";
import type { Version } from "./version.ts";

export interface FactRow {
  name: string;
  unit: string;
  today: string; // the real number
  narrow: string; // outside is a warning
  wide: string; // outside is a failure
  simulated: string;
  margin: string;
  answer: Answer;
  about: string;
  mustPass: boolean;
  /** Whether we tune the settings to a must-pass fact, or only judge the world by it (Realism.9). */
  use: Use | null;
  measured: Measured[]; // the numbers behind the texts, or none if it is not simulated yet
  change: string; // since the last version
  isClear: boolean; // whether the change is more than luck
}

export type Use = "tuned to" | "judged by";

/** One simulated number, and how far luck alone may have moved it. */
export interface Measured {
  average: number;
  margin: number;
}

/** What one simulated world sends back. */
export interface RunNotes {
  seed: number;
  notes: Note[];
  yokozuna: Reign[];
}

/** An invented start needs this long to turn into careers that grew by themselves (Realism.6). */
export const START_UP_YEARS = 40;

const STRETCH = 10 * TOURNAMENTS_A_YEAR;
const HALF_CENTURY = 50 * TOURNAMENTS_A_YEAR;

// The strength of yokozuna, from ticket #25, rule 8.
const DOMINANT = 0.8;
const WEAK = 0.7;
const ENOUGH_BOUTS = 60;

// Great wrestlers, from ticket #25, rule 6.
export const RECORD = 45; // championships
const GREAT = 20;

/** What one value is measured from: all counted years of a world, or ten years of a single one. */
interface Stretch {
  notes: readonly Note[];
  promoted: readonly Reign[]; // yokozuna since these years
  retired: readonly Reign[]; // yokozuna who left in these years
}

/** How often something happened, and out of how many. */
interface Share {
  count: number;
  of: number;
}
type Measure = (stretch: Stretch) => Share;

interface Fact {
  name: string;
  about: string;
  unit: string;
  today: string;
  use?: Use; // for the must-pass facts
  narrow?: Range;
  wide?: Range;
  isShare?: boolean; // shown as a percentage
  measures: { label: string; measure: Measure }[]; // none if it is not simulated yet
  isOdd?: (stretches: readonly Stretch[]) => boolean; // something else is wrong, which warns
  isFixed?: boolean; // a number the game cannot change yet, so it proves nothing
}

const total = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0);
const sumOf = (notes: readonly Note[], count: (note: Note) => number): number => total(notes.map(count));

/** One number divided by another, both added up over all tournaments. */
const ratio = (count: (note: Note) => number, of: (note: Note) => number) => [{
  label: "",
  measure: ({ notes }: Stretch): Share => ({ count: sumOf(notes, count), of: sumOf(notes, of) }),
}];
const eachTournament = (count: (note: Note) => number) => ratio(count, () => 1);
const eachYear = (count: (note: Note) => number) => ratio(count, () => 1 / TOURNAMENTS_A_YEAR);
const eachDecade = (count: (note: Note) => number) => ratio(count, () => 1 / STRETCH);

/** How many stretches of fifty years have a best wrestler like this. */
const eachHalfCentury = (isCounted: (titles: number) => boolean) => [{
  label: "",
  measure: ({ notes }: Stretch): Share => {
    const best = bestOfEachHalf(notes);
    return { count: best.filter(isCounted).length, of: best.length };
  },
}];

/**
 * The ranges come from ticket #25: the long run's warning range, and the range for failure. The plan
 * of piece 2 decided which facts we tune to, before any tuning.
 */
const MUST_PASS: Fact[] = [
  {
    name: "Champion's average wins",
    use: "tuned to",
    about: "Bouts won by the champion of the top division, out of 15.",
    unit: "wins",
    today: "12.7",
    narrow: { low: 13.3, high: 13.8 },
    wide: { low: 12.6, high: 14 },
    measures: eachTournament(({ champion }) => champion.wins),
  },
  {
    name: "Perfect 15-0 champions",
    use: "judged by",
    about: "How many tournaments the champion wins without losing a bout.",
    unit: "of tournaments",
    today: "5%",
    narrow: { low: 0.11, high: 0.22 },
    wide: { low: 0.04, high: 0.31 },
    isShare: true,
    measures: eachTournament(({ champion }) => (champion.wins === 15 ? 1 : 0)),
  },
  {
    name: "Different champions a year",
    use: "judged by",
    about: "How many different wrestlers win the six titles of a year.",
    unit: "wrestlers",
    today: "4.2",
    narrow: { low: 3.2, high: 3.8 },
    wide: { low: 2.4, high: 4.4 },
    measures: [{ label: "", measure: differentChampions }],
  },
  {
    name: "Champions ranked below ozeki",
    use: "judged by",
    about: "How many titles go to a wrestler from the third-highest rank or lower.",
    unit: "of tournaments",
    today: "49%",
    narrow: { low: 0.08, high: 0.26 },
    wide: { low: 0, high: 0.5 },
    isShare: true,
    measures: eachTournament(({ champion }) => (champion.title > TITLE.ozeki ? 1 : 0)),
  },
  {
    name: "Yokozuna at once",
    use: "tuned to",
    about: "How many wrestlers hold the highest rank at the same time.",
    unit: "wrestlers",
    today: "1.4",
    narrow: { low: 1.9, high: 2.5 },
    wide: { low: 1.4, high: 2.8 },
    measures: eachTournament(({ onList }) => onList.yokozuna),
  },
  {
    name: "Ozeki at once",
    use: "tuned to",
    about: "How many wrestlers hold the second-highest rank at the same time.",
    unit: "wrestlers",
    today: "2.4",
    narrow: { low: 3, high: 3.7 },
    wide: { low: 2.4, high: 4.3 },
    measures: eachTournament(({ onList }) => onList.ozeki),
  },
  {
    name: "New yokozuna in ten years",
    use: "judged by",
    about: "How many wrestlers are promoted to the highest rank.",
    unit: "wrestlers",
    today: "4.3",
    narrow: { low: 3.4, high: 5.4 },
    wide: { low: 2, high: 7 },
    measures: eachDecade(({ newYokozuna }) => newYokozuna),
  },
  {
    name: "New ozeki in ten years",
    use: "judged by",
    about: "How many wrestlers reach the second-highest rank for the first time.",
    unit: "wrestlers",
    today: "11",
    narrow: { low: 9, high: 11 },
    wide: { low: 6, high: 12 },
    measures: eachDecade(({ newOzeki }) => newOzeki),
  },
  {
    name: "Yokozuna's losses to maegashira",
    use: "judged by",
    about: "How many of their bouts against ordinary top-division wrestlers the yokozuna lose.",
    unit: "of such bouts",
    today: "24%",
    narrow: { low: 0.12, high: 0.17 },
    wide: { low: 0.06, high: 0.24 },
    isShare: true,
    measures: ratio(
      ({ yokozuna }) => total(yokozuna.map(({ lost }) => lost)),
      ({ yokozuna }) => total(yokozuna.map(({ met }) => met)),
    ),
  },
  {
    name: "Strength of yokozuna",
    use: "judged by",
    about:
      "How many yokozuna are dominant, winning 80% of their bouts or more, and how many are weak, winning under 70%.",
    unit: "of yokozuna with 60 bouts or more",
    today: "–",
    narrow: { low: 0.1, high: 0.4 },
    wide: { low: 0, high: 0.5 },
    isShare: true,
    measures: [
      { label: "dominant", measure: yokozunaWho((rate) => rate >= DOMINANT) },
      { label: "weak", measure: yokozunaWho((rate) => rate < WEAK) },
    ],
    isOdd: upsetsDoNotFit,
  },
  {
    name: "Wrestlers gaining a salary each tournament",
    use: "tuned to",
    about: "How many wrestlers rise into the two divisions that are paid a salary.",
    unit: "wrestlers",
    today: "3.6",
    narrow: { low: 3.5, high: 3.8 },
    wide: { low: 3.25, high: 4 },
    measures: eachTournament(({ salariesWon }) => salariesWon),
  },
  {
    name: "Wrestlers earning their first salary, a year",
    use: "judged by",
    about: "How many wrestlers reach the two paid divisions for the first time.",
    unit: "wrestlers",
    today: "10.4",
    narrow: { low: 10.7, high: 12.2 },
    wide: { low: 9.5, high: 12.9 },
    measures: eachYear(({ firstSalaries }) => firstSalaries),
  },
  {
    name: "Top-division wrestlers missing any day",
    use: "tuned to",
    about: "How many top-division wrestlers are absent for a day or more, hurt or by choice.",
    unit: "of top-division wrestlers",
    today: "11%",
    narrow: { low: 0.07, high: 0.11 },
    wide: { low: 0.06, high: 0.13 },
    isShare: true,
    measures: ratio(({ topMissing }) => topMissing, ({ topDivision }) => topDivision),
  },
  {
    name: "All wrestlers",
    use: "judged by",
    about: "How many wrestlers are on the ranking list, in all six divisions.",
    unit: "wrestlers",
    today: "632, now 594",
    wide: { low: 500, high: 800 },
    measures: eachTournament(({ wrestlers }) => wrestlers),
  },
  {
    name: "Recruits a year",
    use: "tuned to",
    about: "How many new wrestlers join. The number of all wrestlers says whether it can last.",
    unit: "wrestlers",
    today: "61",
    narrow: { low: 53, high: 70 },
    measures: eachYear(({ recruits }) => recruits),
  },
  {
    name: "Number of stables",
    use: "tuned to",
    about: "How many stables there are. None opens or closes yet.",
    unit: "stables",
    today: "44, now 45",
    narrow: { low: 40, high: 50 },
    wide: { low: 35, high: 55 },
    measures: eachTournament(({ stables }) => stables),
    isFixed: true,
  },
  {
    name: "Salaried wrestlers in the top five stables",
    use: "tuned to",
    about: "How many of all salaried wrestlers belong to the five stables that have the most.",
    unit: "of salaried wrestlers",
    today: "37%",
    narrow: { low: 0.32, high: 0.38 },
    wide: { low: 0.31, high: 0.39 },
    isShare: true,
    measures: ratio(({ inTopFive }) => inTopFive, ({ salaried }) => salaried),
  },
];

/**
 * Twelve checks, which only warn: five from ticket #36, rule 21, whose real numbers cover 1970 to
 * 2026, five on absences from ticket #31, and two on great wrestlers from ticket #25, rule 6.
 */
const CHECKS: Fact[] = [
  {
    name: "Yokozuna finishing with a losing record",
    about: "How often a yokozuna loses eight bouts or more. Since 1970 it was 0.4%.",
    unit: "of their tournaments",
    today: "0.4%",
    narrow: { low: 0, high: 0.02 },
    isShare: true,
    measures: ratio(({ losingYokozuna }) => losingYokozuna, ({ yokozuna }) => yokozuna.length),
  },
  {
    name: "Tournaments from a yokozuna's last ten wins to retirement",
    about: "How long a yokozuna goes on after the last good result. The middle one since 1970 was 3.",
    unit: "tournaments",
    today: "3",
    narrow: { low: 2, high: 4 },
    measures: [{ label: "", measure: middleWait }],
  },
  {
    name: "Ozeki with a losing record",
    about: "How often an ozeki has more losses and missed days than wins. Since 1970 it was 20%.",
    unit: "of their tournaments",
    today: "20%",
    narrow: { low: 0.15, high: 0.25 },
    isShare: true,
    measures: ratio(({ losingOzeki }) => losingOzeki, ({ ozeki }) => ozeki),
  },
  {
    name: "Ozeki in danger who save the rank",
    about: "How many ozeki have a winning record right after a losing one. Since 1970 it was 75%.",
    unit: "of ozeki in danger",
    today: "75%",
    narrow: { low: 0.65, high: 0.85 },
    isShare: true,
    measures: ratio(({ saved }) => saved, ({ saved, dropped }) => saved + dropped),
  },
  {
    name: "Dropped ozeki who win it straight back",
    about: "How many ozeki who lost the rank win ten bouts in the next tournament. Since 1970 it was 27%.",
    unit: "of dropped ozeki",
    today: "27%",
    narrow: { low: 0.15, high: 0.45 },
    isShare: true,
    measures: ratio(({ restored }) => restored, ({ dropped }) => dropped),
  },
  {
    name: "Yokozuna missing any day",
    about: "How often a yokozuna is absent for a day or more, hurt or by choice.",
    unit: "of their tournaments",
    today: "29%",
    narrow: { low: 0.2, high: 0.4 },
    isShare: true,
    measures: ratio(({ absentYokozuna }) => absentYokozuna, ({ yokozuna }) => yokozuna.length),
  },
  {
    name: "Drop-outs in 100 bouts",
    about: "How often a wrestler cannot go on after a bout. This and the next two are about those below ozeki in the top five divisions.",
    unit: "wrestlers",
    today: "0.34 to 0.46",
    narrow: { low: 0.3, high: 0.5 },
    measures: ratio(({ belowOzeki }) => 100 * belowOzeki.dropOuts, ({ belowOzeki }) => belowOzeki.bouts),
  },
  {
    name: "Drop-outs after a loss",
    about: "How many of them had just lost the bout. Most injuries happen in a fall.",
    unit: "of drop-outs",
    today: "85%",
    narrow: { low: 0.8, high: 0.9 },
    isShare: true,
    measures: ratio(({ belowOzeki }) => belowOzeki.afterLoss, ({ belowOzeki }) => belowOzeki.dropOuts),
  },
  {
    name: "Drop-outs back in the same tournament",
    about: "How many of them fight again before it ends.",
    unit: "of drop-outs",
    today: "24%",
    narrow: { low: 0.2, high: 0.29 },
    isShare: true,
    measures: ratio(({ belowOzeki }) => belowOzeki.back, ({ belowOzeki }) => belowOzeki.dropOuts),
  },
  {
    name: "Absences that end the career",
    about: "How many absences, of all wrestlers, are followed by no bout at all.",
    unit: "of absences",
    today: "8%",
    narrow: { low: 0.05, high: 0.11 },
    isShare: true,
    measures: ratio(({ neverBack }) => neverBack, ({ newAbsences }) => newAbsences),
  },
  {
    name: "Fifty years with a new record",
    about: `How many stretches of fifty years have a wrestler who wins more than ${RECORD} championships, the real record. It may be broken, but not nearly always.`,
    unit: "of fifty-year stretches",
    today: "never so far",
    narrow: { low: 0, high: 0.9 },
    isShare: true,
    measures: eachHalfCentury((titles) => titles > RECORD),
  },
  {
    name: "Fifty years with a great champion",
    about: `How many stretches of fifty years have a wrestler who wins ${GREAT} championships or more. Real ones had four to six.`,
    unit: "of fifty-year stretches",
    today: "always",
    narrow: { low: 0.9, high: 1 },
    isShare: true,
    measures: eachHalfCentury((titles) => titles >= GREAT),
  },
];

/** Hidden, so real sumo has no number for it, but it shows at once when wrestlers stop improving. */
const LEVEL: Fact = {
  name: "Average level of the top division",
  about: "How strong the top division is on the hidden scale from 1 to 250.",
  unit: "points",
  today: "–",
  measures: eachTournament(({ topLevel }) => topLevel),
};

/** Every fact, compared with real sumo. The start-up years never count. */
export function factRows(runs: readonly RunNotes[], startUpYears: number, last: Version | null = null): FactRow[] {
  const stretches = stretchesOf(runs, startUpYears);
  return [
    ...MUST_PASS.map((fact) => ({ ...rowFor(fact, stretches, last), mustPass: true })),
    ...CHECKS.map((fact) => ({ ...rowFor(fact, stretches, last), wide: "only warns", mustPass: false })),
  ];
}

/** The values of one fact or of the level, one for each world or stretch. */
export function factValues(name: string, runs: readonly RunNotes[], startUpYears: number): number[] {
  const fact = [...MUST_PASS, ...CHECKS, LEVEL].find((one) => one.name === name);
  if (fact?.measures.length !== 1) throw new Error(`"${name}" is not a fact with one number`);
  return valuesOf(stretchesOf(runs, startUpYears), fact.measures[0].measure);
}

/** The titles of the most successful wrestler in each whole fifty years. */
export function mostTitles(runs: readonly RunNotes[], startUpYears: number): number[] {
  return runs.flatMap(({ notes }) => bestOfEachHalf(notes.slice(startUpYears * TOURNAMENTS_A_YEAR)));
}

/** How much the top division's average level moved from years 11-30 to 81-100 (Realism.3). */
export function drift(notes: readonly Note[], startUpYears: number): number | null {
  const average = (from: number, until: number) => {
    const some = notes.slice((startUpYears + from - 1) * TOURNAMENTS_A_YEAR, (startUpYears + until) * TOURNAMENTS_A_YEAR);
    const isWhole = some.length === (until - from + 1) * TOURNAMENTS_A_YEAR;
    return isWhole ? sumOf(some, ({ topLevel }) => topLevel) / some.length : null;
  };
  const [early, late] = [average(11, 30), average(81, 100)];
  return early === null || late === null ? null : late - early;
}

function stretchesOf(runs: readonly RunNotes[], startUpYears: number): Stretch[] {
  const counted = runs.map(({ notes, yokozuna }) => ({
    notes: notes.slice(startUpYears * TOURNAMENTS_A_YEAR),
    yokozuna,
  }));
  const parts = counted.length === 1 ? counted.flatMap(decades) : counted;
  return parts.filter(({ notes }) => notes.length > 0).map(({ notes, yokozuna }) => {
    const isDuring = (year: number) => year >= notes[0].year && year <= notes[notes.length - 1].year;
    return {
      notes,
      promoted: yokozuna.filter(({ since }) => isDuring(since)),
      retired: yokozuna.filter(({ left }) => left !== null && isDuring(left)),
    };
  });
}

/** The whole ten-year stretches of one world. Years left over do not count. */
const decades = ({ notes, yokozuna }: Pick<RunNotes, "notes" | "yokozuna">) =>
  Array.from({ length: Math.floor(notes.length / STRETCH) }, (_, i) => ({
    notes: notes.slice(i * STRETCH, (i + 1) * STRETCH),
    yokozuna,
  }));

/**
 * One value for each stretch, whose average is the share over all of them together. A stretch in
 * which more happened weighs more, because it tells us more. One in which nothing happened is left out.
 */
function valuesOf(stretches: readonly Stretch[], measure: Measure): number[] {
  const parts = stretches.map(measure).filter(({ of }) => of > 0);
  const all = total(parts.map(({ count }) => count)) / total(parts.map(({ of }) => of));
  const usual = total(parts.map(({ of }) => of)) / parts.length;
  return parts.map(({ count, of }) => all + (count - all * of) / usual);
}

function rowFor(fact: Fact, stretches: readonly Stretch[], last: Version | null): Omit<FactRow, "mustPass"> {
  const { name, unit, today, about, narrow, wide, measures, isOdd } = fact;
  const text = (range: Range | undefined, otherwise: string) => (range ? rangeText(range, fact) : otherwise);
  const shown = {
    name, unit, today, about,
    narrow: text(narrow, "–"),
    wide: text(wide, "judged by all wrestlers"),
    use: fact.use ?? null,
    measured: [],
    change: "–",
    isClear: false,
  };
  if (measures.length === 0) return { ...shown, simulated: "–", margin: "–", answer: "not simulated yet" };

  if (fact.isFixed) {
    const [number] = valuesOf(stretches, measures[0].measure);
    return { ...shown, simulated: `${number ?? "–"}`, margin: "–", answer: "not simulated yet" };
  }

  const limits = wide ?? { low: -Infinity, high: Infinity };
  const verdicts = measures.map(({ label, measure }) => ({
    label,
    ...judge(valuesOf(stretches, measure), narrow ?? limits, open(limits)),
  }));
  const answer = worst(verdicts.map((verdict) => verdict.answer));
  const measured = verdicts.map(({ average, margin }) => ({ average, margin }));
  return {
    ...shown,
    measured,
    ...changeSince(last, measured, fact),
    simulated: verdicts.map(({ label, average }) => `${numberText(average, average, fact)} ${label}`.trim()).join(", "),
    margin: verdicts.map(({ margin, average }) => marginText(margin, average, fact)).join(", "),
    answer: answer === "pass" && isOdd?.(stretches) ? "warning" : answer,
  };
}

/** Nothing here can be below 0, so a range that starts at 0 has no lower edge for a margin to cross. */
const open = ({ low, high }: Range): Range => ({ low: low === 0 ? -Infinity : low, high });

const worst = (answers: readonly Answer[]): Answer =>
  (["fail", "not enough evidence", "warning"] as const).find((one) => answers.includes(one)) ?? "pass";

const rangeText = ({ low, high }: Range, { isShare }: Fact): string =>
  isShare ? `${Math.round(100 * low)} to ${Math.round(100 * high)}%` : `${low} to ${high}`;

/** A number with as many digits as suit the size of the average. */
function numberText(value: number, average: number, { isShare }: Fact): string {
  if (!Number.isFinite(value)) return "–";
  return isShare ? `${(100 * value).toFixed(1)}%` : value.toFixed(average >= 100 ? 0 : 2);
}

const marginText = (margin: number, average: number, fact: Fact): string =>
  Number.isFinite(margin) ? `± ${numberText(margin, average, fact).replace("%", " points")}` : "–";

/** How far a fact moved since the last version. A change is clear if it is larger than both margins together. */
function changeSince(last: Version | null, measured: readonly Measured[], fact: Fact): Pick<FactRow, "change" | "isClear"> {
  if (!last || !measured.every(({ average }) => Number.isFinite(average))) return { change: "–", isClear: false };
  const before = last.facts[fact.name];
  if (before?.length !== measured.length) return { change: "new", isClear: false };
  const steps = measured.map(({ average, margin }, i) => {
    const step = average - before[i].average;
    const size = numberText(Math.abs(step), average, fact).replace("%", " points");
    const hasMoved = /[1-9]/.test(size); // in the digits shown
    return {
      text: `${hasMoved ? (step > 0 ? "+" : "−") : ""}${size}`,
      hasMoved,
      isClear: hasMoved && Math.abs(step) > margin + before[i].margin,
    };
  });
  if (!steps.some(({ hasMoved }) => hasMoved)) return { change: "none", isClear: false };
  return { change: steps.map(({ text }) => text).join(", "), isClear: steps.some(({ isClear }) => isClear) };
}

function bestOfEachHalf(notes: readonly Note[]): number[] {
  return Array.from({ length: Math.floor(notes.length / HALF_CENTURY) }, (_, i) => {
    const titles = new Map<number, number>();
    for (const { champion } of notes.slice(i * HALF_CENTURY, (i + 1) * HALF_CENTURY)) {
      titles.set(champion.id, (titles.get(champion.id) ?? 0) + 1);
    }
    return Math.max(...titles.values());
  });
}

function differentChampions({ notes }: Stretch): Share {
  const years = new Map<number, number[]>();
  for (const { year, champion } of notes) years.set(year, [...(years.get(year) ?? []), champion.id]);
  const whole = [...years.values()].filter((champions) => champions.length === TOURNAMENTS_A_YEAR);
  return { count: total(whole.map((champions) => new Set(champions).size)), of: whole.length };
}

/** The middle wait of the yokozuna who retired, or the average of the two in the middle. */
function middleWait({ retired }: Stretch): Share {
  const waits = retired.map(({ afterTen }) => afterTen).sort((a, b) => a - b);
  if (waits.length === 0) return { count: 0, of: 0 };
  const middle = (waits.length - 1) / 2;
  return { count: (waits[Math.floor(middle)] + waits[Math.ceil(middle)]) / 2, of: 1 };
}

const winRate = ({ wins, losses }: Reign): number => wins / (wins + losses);
const enoughBouts = ({ promoted }: Stretch): Reign[] =>
  promoted.filter(({ wins, losses }) => wins + losses >= ENOUGH_BOUTS);

/** The share of yokozuna whose share of bouts won is of some kind. */
function yokozunaWho(isKind: (rate: number) => boolean): Measure {
  return (stretch) => {
    const some = enoughBouts(stretch);
    return { count: some.filter((reign) => isKind(winRate(reign))).length, of: some.length };
  };
}

/** Dominant yokozuna must lose to maegashira least often, and weak ones most often. */
function upsetsDoNotFit(stretches: readonly Stretch[]): boolean {
  const reigns = stretches.flatMap(enoughBouts);
  const lost = (isKind: (rate: number) => boolean) => {
    const some = reigns.filter((reign) => isKind(winRate(reign)));
    return total(some.map((reign) => reign.lost)) / total(some.map((reign) => reign.met));
  };
  const [dominant, between, weak] = [
    lost((rate) => rate >= DOMINANT),
    lost((rate) => rate >= WEAK && rate < DOMINANT),
    lost((rate) => rate < WEAK),
  ];
  return !(dominant < between && between < weak);
}
