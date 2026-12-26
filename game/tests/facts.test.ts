import assert from "node:assert/strict";
import { test } from "node:test";
import { drift, type FactRow, factRows, mostTitles, START_UP_YEARS } from "../src/realism/facts.ts";
import { type Note, note, type Reign, reigns } from "../src/realism/notes.ts";
import { newWorld } from "../src/world/start.ts";
import type { World } from "../src/world/state.ts";
import { type Rank, type Result, TITLE } from "../src/world/types.ts";
import { type Played, playTournament } from "../src/world/world.ts";
import { settings } from "./help.ts";

/** An invented tournament in which nothing special happens. */
const usual: Note = {
  year: 0,
  month: 1,
  wrestlers: 600,
  recruits: 10,
  topLevel: 150,
  champion: { id: 1, wins: 13, title: TITLE.yokozuna },
  onList: { yokozuna: 0, ozeki: 0 },
  yokozuna: [],
  losingYokozuna: 0,
  absentYokozuna: 0,
  ozeki: 2,
  losingOzeki: 0,
  newYokozuna: 0,
  newOzeki: 0,
  saved: 0,
  dropped: 0,
  restored: 0,
  salariesWon: 0,
  firstSalaries: 0,
  salaried: 70,
  inTopFive: 21,
  stables: 45,
  topDivision: 42,
  topMissing: 0,
  belowOzeki: { bouts: 2000, dropOuts: 0, afterLoss: 0, back: 0 },
  newAbsences: 0,
  neverBack: 0,
};

/** Notes for whole years from the year 2000. Each year repeats the six tournaments given. */
const years = (count: number, change: (index: number, year: number) => Partial<Note>): Note[] =>
  Array.from({ length: 6 * count }, (_, i) => {
    const year = 2000 + Math.floor(i / 6);
    return { ...usual, year, month: 1 + 2 * (i % 6), ...change(i % 6, year) };
  });

const row = (rows: readonly FactRow[], name: string): FactRow => {
  const found = rows.find((one) => one.name === name);
  assert.ok(found, `no fact is called ${name}`);
  return found;
};

/** What the report shows for five equal worlds of two years. */
const shown = (name: string, change: (index: number) => Partial<Note>, yokozuna: Reign[] = []) => {
  const runs = [1, 2, 3, 4, 5].map((seed) => ({ seed, notes: years(2, change), yokozuna }));
  return row(factRows(runs, 0), name);
};

const reign = (change: Partial<Reign>): Reign => ({
  id: 1, since: 2000, left: null, wins: 75, losses: 25, met: 0, lost: 0, afterTen: 0, ...change,
});

test("the must-pass facts come first, in the order of the table, then the twelve checks", () => {
  const rows = factRows([], START_UP_YEARS);
  assert.equal(rows.filter(({ mustPass }) => mustPass).length, 17);
  assert.deepEqual(rows.map(({ name }) => name), [
    "Champion's average wins",
    "Perfect 15-0 champions",
    "Different champions a year",
    "Champions ranked below ozeki",
    "Yokozuna at once",
    "Ozeki at once",
    "New yokozuna in ten years",
    "New ozeki in ten years",
    "Yokozuna's losses to maegashira",
    "Strength of yokozuna",
    "Wrestlers gaining a salary each tournament",
    "Wrestlers earning their first salary, a year",
    "Top-division wrestlers missing any day",
    "All wrestlers",
    "Recruits a year",
    "Number of stables",
    "Salaried wrestlers in the top five stables",
    "Yokozuna finishing with a losing record",
    "Tournaments from a yokozuna's last ten wins to retirement",
    "Ozeki with a losing record",
    "Ozeki in danger who save the rank",
    "Dropped ozeki who win it straight back",
    "Yokozuna missing any day",
    "Drop-outs in 100 bouts",
    "Drop-outs after a loss",
    "Drop-outs back in the same tournament",
    "Absences that end the career",
    "Fifty years with a new record",
    "Fifty years with a great champion",
  ]);
  // The real numbers and ranges the owner decided, in tickets #25, #31 and #36.
  assert.deepEqual(rows.map(({ today, narrow, wide }) => [today, narrow, wide]), [
    ["12.7", "13.3 to 13.8", "12.6 to 14"],
    ["5%", "11 to 22%", "4 to 31%"],
    ["4.2", "3.2 to 3.8", "2.4 to 4.4"],
    ["49%", "8 to 26%", "0 to 50%"],
    ["1.4", "1.9 to 2.5", "1.4 to 2.8"],
    ["2.4", "3 to 3.7", "2.4 to 4.3"],
    ["4.3", "3.4 to 5.4", "2 to 7"],
    ["11", "9 to 11", "6 to 12"],
    ["24%", "12 to 17%", "6 to 24%"],
    ["–", "10 to 40%", "0 to 50%"],
    ["3.6", "3.5 to 3.8", "3.25 to 4"],
    ["10.4", "10.7 to 12.2", "9.5 to 12.9"],
    ["11%", "7 to 11%", "6 to 13%"],
    ["632, now 594", "–", "500 to 800"],
    ["61", "53 to 70", "judged by all wrestlers"],
    ["44, now 45", "40 to 50", "35 to 55"],
    ["37%", "32 to 38%", "31 to 39%"],
    ["0.4%", "0 to 2%", "only warns"],
    ["3", "2 to 4", "only warns"],
    ["20%", "15 to 25%", "only warns"],
    ["75%", "65 to 85%", "only warns"],
    ["27%", "15 to 45%", "only warns"],
    ["29%", "20 to 40%", "only warns"],
    ["0.34 to 0.46", "0.3 to 0.5", "only warns"],
    ["85%", "80 to 90%", "only warns"],
    ["24%", "20 to 29%", "only warns"],
    ["8%", "5 to 11%", "only warns"],
    ["never so far", "0 to 90%", "only warns"],
    ["always", "90 to 100%", "only warns"],
  ]);
  for (const { name, answer } of rows) {
    assert.equal(answer, name === "Number of stables" ? "not simulated yet" : "not enough evidence", name);
  }
});

test("each fact is measured as the real ones were counted", () => {
  const champion = (id: number, wins: number, title: number) => ({ champion: { id, wins, title } });
  const met = (lost: number) => ({ yokozuna: [{ id: 1, met: 4, lost }, { id: 2, met: 6, lost: 0 }] });
  const once = (index: number) => (index === 0 ? 1 : 0);
  const cases: [name: string, change: (index: number) => Partial<Note>, simulated: string][] = [
    ["Champion's average wins", (i) => champion(1, i < 3 ? 13 : 14, 0), "13.50"],
    ["Perfect 15-0 champions", (i) => champion(1, i < 3 ? 15 : 14, 0), "50.0%"],
    ["Different champions a year", (i) => champion(i < 4 ? 1 : i, 13, 0), "3.00"],
    ["Champions ranked below ozeki", (i) => champion(1, 13, [0, 1, 2, 3, 4, 1][i]), "50.0%"],
    ["Yokozuna at once", (i) => ({ onList: { yokozuna: i, ozeki: 0 } }), "2.50"],
    ["Ozeki at once", (i) => ({ onList: { yokozuna: 0, ozeki: i < 3 ? 3 : 4 } }), "3.50"],
    ["New yokozuna in ten years", (i) => ({ newYokozuna: once(i) }), "10.00"],
    ["New ozeki in ten years", (i) => ({ newOzeki: 2 * once(i) }), "20.00"],
    ["Yokozuna's losses to maegashira", (i) => (i < 3 ? met(2) : {}), "20.0%"],
    ["Wrestlers gaining a salary each tournament", (i) => ({ salariesWon: i }), "2.50"],
    ["Wrestlers earning their first salary, a year", () => ({ firstSalaries: 2 }), "12.00"],
    ["All wrestlers", (i) => ({ wrestlers: 600 + i }), "603"],
    ["Recruits a year", (i) => ({ recruits: 10 + i }), "75.00"],
    ["Salaried wrestlers in the top five stables", (i) => ({ inTopFive: i < 3 ? 21 : 28 }), "35.0%"],
    ["Yokozuna finishing with a losing record", (i) => ({ ...met(1), losingYokozuna: once(i) }), "8.3%"],
    ["Ozeki with a losing record", (i) => ({ losingOzeki: i < 3 ? 1 : 0 }), "25.0%"],
    ["Ozeki in danger who save the rank", (i) => ({ saved: i < 3 ? 1 : 0, dropped: once(i) }), "75.0%"],
    ["Top-division wrestlers missing any day", (i) => ({ topMissing: i < 3 ? 4 : 3 }), "8.3%"],
    ["Yokozuna missing any day", (i) => ({ ...met(1), absentYokozuna: once(i) }), "8.3%"],
    ["Drop-outs in 100 bouts", (i) => ({ belowOzeki: { bouts: 1000 * (i + 1), dropOuts: 14 * once(i), afterLoss: 0, back: 0 } }), "0.07"],
    ["Drop-outs after a loss", (i) => ({ belowOzeki: { bouts: 9, dropOuts: 2, afterLoss: 1 + once(i), back: 0 } }), "58.3%"],
    ["Drop-outs back in the same tournament", (i) => ({ belowOzeki: { bouts: 9, dropOuts: 2, afterLoss: 0, back: once(i) } }), "8.3%"],
    ["Absences that end the career", (i) => ({ newAbsences: 2 * i, neverBack: 3 * once(i) }), "10.0%"],
    ["Dropped ozeki who win it straight back", (i) => ({ dropped: 1, restored: i < 3 ? 1 : 0 }), "50.0%"],
  ];
  for (const [name, change, simulated] of cases) assert.equal(shown(name, change).simulated, simulated, name);
  const ends = [reign({ left: 2001, afterTen: 2 }), reign({ left: 2001, afterTen: 4 }), reign({ left: 2001, afterTen: 9 })];
  const wait = shown("Tournaments from a yokozuna's last ten wins to retirement", () => ({}), ends);
  assert.equal(wait.simulated, "4.00");
});

test("a fact far out fails, but the twelve checks and the number of recruits only warn", () => {
  const stables = shown("Number of stables", () => ({}));
  assert.deepEqual([stables.simulated, stables.answer], ["45", "not simulated yet"]); // it never changes
  assert.equal(shown("All wrestlers", () => ({ wrestlers: 900 })).answer, "fail");
  assert.equal(shown("All wrestlers", () => ({ wrestlers: 799 })).answer, "pass");
  assert.equal(shown("Recruits a year", () => ({ recruits: 40 })).answer, "warning");
  assert.equal(shown("Ozeki with a losing record", () => ({ losingOzeki: 2 })).answer, "warning");
  // A share cannot be below 0, so 0% is not an edge that a margin can cross: here 1.7%, give or take 3.3.
  const runs = [1, 2, 3, 4, 5].map((seed) => ({
    seed,
    notes: years(2, (i, year) => (seed + i + year === 2001 ? { champion: { id: 1, wins: 13, title: 4 } } : {})),
    yokozuna: [],
  }));
  const rare = row(factRows(runs, 0), "Champions ranked below ozeki");
  assert.deepEqual([rare.simulated, rare.margin, rare.answer], ["1.7%", "± 3.3 points", "warning"]);
});

test("both dominant and weak yokozuna count, and their upsets must fit", () => {
  const name = "Strength of yokozuna";
  const strong = reign({ wins: 80, losses: 20, met: 50, lost: 4 });
  const middle = reign({ wins: 70, losses: 30, met: 50, lost: 8 });
  const weak = reign({ wins: 69, losses: 31, met: 50, lost: 14 });
  const real = shown(name, () => ({}), [strong, middle, middle, weak]);
  assert.deepEqual([real.simulated, real.answer], ["25.0% dominant, 25.0% weak", "pass"]);
  assert.equal(shown(name, () => ({}), [strong, middle, middle]).answer, "warning"); // nobody is weak
  assert.equal(shown(name, () => ({}), [strong, weak, weak, weak]).answer, "fail");
  assert.equal(shown(name, () => ({}), [strong, strong, strong, weak]).answer, "fail");
  // The dominant ones lose to maegashira most often here.
  assert.equal(shown(name, () => ({}), [{ ...strong, lost: 20 }, middle, middle, weak]).answer, "warning");
  // Fewer than 60 bouts as yokozuna say too little, and so does a reign from the start-up years.
  const few = reign({ wins: 59, losses: 0 });
  const early = reign({ since: 1999, wins: 100, losses: 0 });
  assert.equal(shown(name, () => ({}), [strong, middle, middle, weak, few, early]).simulated, real.simulated);
});

test("the best wrestler of each fifty years is counted", () => {
  // Made-up careers: who wins how many titles in the first fifty years, and who in the next.
  const world = (...halves: number[][]) =>
    halves.flatMap((titles, half) => {
      const winners = titles.flatMap((count, id) => Array.from({ length: count }, () => id));
      return years(50, () => ({})).map((one, i) => ({
        ...one,
        year: one.year + 50 * half,
        champion: { id: winners[i] ?? 1000 + 300 * half + i, wins: 13, title: TITLE.ozeki },
      }));
    });
  const runs = [
    world([45, 30], [46, 45]), // the record is equalled, then broken
    world([19, 19, 19], [20]),
    world([25, 25], [25, 25]), // 50 titles, but only 25 in each half
    world([60], [3]),
    world([20], [21]),
  ].map((notes, seed) => ({ seed, notes, yokozuna: [] }));
  assert.deepEqual(mostTitles(runs, 0), [45, 46, 19, 20, 25, 25, 60, 3, 20, 21]);
  const rows = factRows(runs, 0);
  const [record, great] = ["new record", "great champion"].map((name) => row(rows, `Fifty years with a ${name}`));
  assert.deepEqual([record!.simulated, record!.answer], ["20.0%", "pass"]);
  assert.deepEqual([great!.simulated, great!.answer], ["80.0%", "warning"]);

  // Too many records only warn too, and years that do not make up fifty are left out.
  const often = Array.from({ length: 5 }, (_, seed) => ({ seed, notes: world([50], [50]).slice(0, -1), yokozuna: [] }));
  assert.deepEqual(mostTitles(often, 0), [50, 50, 50, 50, 50]);
  assert.equal(row(factRows(often, 0), "Fifty years with a new record").answer, "warning");
  const short = often.map((run) => ({ ...run, notes: run.notes.slice(0, 6 * 50) }));
  assert.deepEqual([mostTitles(short, 0).length, mostTitles(short, 1).length], [5, 0], "the start-up years do not count");
  assert.equal(row(factRows(short, 1), "Fifty years with a new record").answer, "not enough evidence");
});

test("a world with more bouts weighs more", () => {
  const run = (seed: number, met: number, lost: number) => ({
    seed, notes: years(1, () => ({ yokozuna: [{ id: 1, met, lost }] })), yokozuna: [],
  });
  const rows = factRows([run(1, 10, 5), run(2, 30, 3), run(3, 20, 4), run(4, 20, 4), run(5, 20, 4)], 0);
  assert.equal(row(rows, "Yokozuna's losses to maegashira").simulated, "20.0%");
});

test("the start-up years are left out", () => {
  const notes = years(100, (_, year) => ({ wrestlers: year < 2040 ? 5000 : 600 }));
  const facts = row(factRows([{ seed: 1, notes, yokozuna: [] }], START_UP_YEARS), "All wrestlers");
  assert.deepEqual([facts.simulated, facts.answer], ["600", "pass"]);
});

test("one world is judged by its ten-year stretches", () => {
  const rows = (count: number) =>
    factRows([{ seed: 1, notes: years(count, (_, year) => ({ wrestlers: 600 + Math.floor((year - 2000) / 10) })), yokozuna: [] }], 0);
  const five = row(rows(50), "All wrestlers");
  assert.deepEqual([five.simulated, five.margin, five.answer], ["602", "± 1", "pass"]);
  assert.equal(row(rows(49), "All wrestlers").answer, "not enough evidence"); // four whole stretches
});

test("drift compares years 11 to 30 with years 81 to 100 after the start", () => {
  const level = (year: number) => (year >= 2050 && year < 2070 ? 150 : year >= 2120 && year < 2140 ? 152 : 0);
  const notes = years(140, (_, year) => ({ topLevel: level(year) }));
  assert.equal(drift(notes, START_UP_YEARS), 2);
  assert.equal(drift(notes.slice(0, -1), START_UP_YEARS), null);
});

const rank = (title: number): Rank => ({ title, number: 1, side: 0 });
const result = (title: number, wins: number, losses: number, champion = false): Result => ({
  date: { year: 2001, month: 1, day: 14 }, rank: rank(title), special: false, wins, losses,
  absences: (title < TITLE.makushita ? 15 : 7) - wins - losses, extra: "", champion, playoff: false,
});

test("a note counts what happened in one tournament", () => {
  // Ten invented wrestlers: their results so far, the last one from this tournament.
  const { yokozuna, ozeki, sekiwake, maegashira, juryo, makushita, sandanme } = TITLE;
  const people: { results: Result[]; next: number; level: number; stable: number }[] = [
    { results: [result(ozeki, 13, 2), result(yokozuna, 14, 1, true)], next: yokozuna, level: 200, stable: 0 },
    { results: [result(yokozuna, 10, 5), result(yokozuna, 7, 8)], next: yokozuna, level: 190, stable: 0 },
    { results: [result(ozeki, 7, 8), result(ozeki, 5, 4)], next: sekiwake, level: 180, stable: 1 },
    { results: [result(ozeki, 9, 6), result(sekiwake, 12, 3)], next: ozeki, level: 170, stable: 2 }, // was ozeki before
    { results: [result(sekiwake, 12, 3)], next: ozeki, level: 160, stable: 3 },
    { results: [result(maegashira, 8, 7)], next: maegashira, level: 150, stable: 4 },
    { results: [result(juryo, 6, 9), result(makushita, 6, 1)], next: juryo, level: 100, stable: 5 }, // back again
    { results: [result(makushita, 7, 0)], next: juryo, level: 90, stable: 6 }, // the first time
    { results: [result(juryo, 3, 12)], next: makushita, level: 80, stable: 6 },
    { results: [result(makushita, 2, 2), result(makushita, 0, 0)], next: sandanme, level: 70, stable: 6 }, // still out
  ];
  const wrestlers = people.map(({ results, level, stable }, id) => ({ id, results, level, stable }));
  const world = { wrestlers, stables: people.slice(0, 7) } as unknown as World;
  const bout = (east: number, west: number, winner: number, day = 1, byDefault = false) =>
    ({ day, east, west, winner, extraFor: -1, byDefault });
  const played = {
    date: { year: 2001, month: 1, day: 14 },
    entrants: people.map(({ results, stable }, id) => ({ id, stable, rank: results.at(-1)!.rank, special: false })),
    outcome: {
      // One leaves after a win and one after a loss, who comes back; an ozeki does not count.
      bouts: [
        bout(0, 5, 0), bout(6, 7, 6), bout(5, 1, 5, 2), bout(5, 6, 6, 3, true), bout(6, 8, 8, 4), bout(1, 3, 3, 3),
        bout(2, 3, 3, 4, true), bout(7, 6, 7, 5, true), bout(1, 8, 8, 4), bout(6, 4, 4, 8),
      ],
      spells: [{ id: 5, from: 3, back: 16 }, { id: 6, from: 5, back: 8 }, { id: 2, from: 4, back: 16 }, { id: 9, from: 0, back: 16 }],
      playoffs: [{ division: 0, tied: [0, 5], bouts: [{ east: 0, west: 5, winner: 0, byDefault: false }], champion: 0 }],
      tallies: new Map(people.map(({ results }, id) => [id, results.at(-1)!])),
    },
    decisions: [
      { id: 2, kind: "dropped", chance: 1 },
      { id: 3, kind: "ozeki", chance: 1 },
      { id: 4, kind: "ozeki", chance: 1 },
    ],
    list: people.map(({ next }, id) => ({ id, rank: rank(next), special: false })),
    joined: [20, 21],
    left: [5, 6, 8],
  } as unknown as Played;
  assert.deepEqual(note(world, played), {
    year: 2001,
    month: 1,
    recruits: 2,
    wrestlers: 10,
    topLevel: 175, // the first six
    onList: { yokozuna: 2, ozeki: 2 },
    salaried: 8, // all but the last two
    inTopFive: 6, // two from the first stable
    stables: 7,
    champion: { id: 0, wins: 14, title: yokozuna },
    yokozuna: [{ id: 0, met: 1, lost: 0 }, { id: 1, met: 1, lost: 1 }],
    losingYokozuna: 1,
    absentYokozuna: 0,
    ozeki: 1,
    losingOzeki: 1, // more losses and missed days than wins
    newYokozuna: 0,
    newOzeki: 1, // only the one who had never been ozeki
    saved: 0,
    dropped: 1,
    restored: 0,
    salariesWon: 2,
    firstSalaries: 1,
    topDivision: 6,
    topMissing: 1, // the ozeki, who fought nine times
    belowOzeki: { bouts: 10, dropOuts: 2, afterLoss: 1, back: 1 },
    newAbsences: 3, // not the one who was out before
    neverBack: 1, // not the one who came back, nor the one who was never away
  } satisfies Note);
});

test("the notes of a real run agree with the diaries and the results", () => {
  const notes: Note[] = [];
  const world = newWorld(3, settings());
  for (let i = 0; i < 6 * 4; i++) notes.push(note(world, playTournament(world)));
  const sum = (count: (one: Note) => number) => notes.reduce((all, one) => all + count(one), 0);
  const turns = world.wrestlers.flatMap(({ diary }) => diary);
  const count = (turn: string) => turns.filter((entry) => entry.turn === turn).length;
  assert.equal(sum((one) => one.salariesWon), count("salary won"));
  assert.equal(sum((one) => one.dropped), count("dropped"));
  assert.equal(sum((one) => one.restored), count("restored"));
  assert.equal(sum((one) => one.saved), count("saved"));
  assert.equal(sum((one) => one.recruits), world.wrestlers.length - world.settings.start.wrestlers);
  const results = world.wrestlers.flatMap((who) => who.results);
  assert.equal(sum((one) => one.salaried), 70 * notes.length);
  assert.equal(sum((one) => one.firstSalaries), turns.filter(({ turn, rank }) => turn === "new division" && rank?.title === TITLE.juryo).length);
  const inTitle = (title: number) => results.filter((one) => one.rank.title === title).length;
  assert.equal(sum((one) => one.yokozuna.length), inTitle(TITLE.yokozuna));
  assert.equal(sum((one) => one.ozeki), inTitle(TITLE.ozeki));
  const absent = results.filter(({ absences }) => absences > 0);
  assert.equal(sum((one) => one.topDivision), results.filter(({ rank }) => rank.title <= TITLE.maegashira).length);
  assert.equal(sum((one) => one.topMissing), absent.filter(({ rank }) => rank.title <= TITLE.maegashira).length);
  assert.equal(sum((one) => one.absentYokozuna), absent.filter(({ rank }) => rank.title === TITLE.yokozuna).length);
  assert.ok(sum((one) => one.newAbsences) <= count("absent") && sum((one) => one.newAbsences) > count("absent") / 2);
  assert.ok(sum((one) => one.neverBack) > 0);

  const all = reigns(world, notes);
  assert.equal(all.length, world.wrestlers.filter((who) => who.results.some((one) => one.rank.title === 0)).length);
  assert.equal(all.reduce((total, one) => total + one.wins + one.losses, 0), 15 * inTitle(TITLE.yokozuna) -
    results.filter(({ rank }) => rank.title === TITLE.yokozuna).reduce((total, { absences }) => total + absences, 0));
  assert.equal(all.reduce((total, one) => total + one.met, 0), sum((one) => one.yokozuna.reduce((n, { met }) => n + met, 0)));
});

test("a reign remembers how long a yokozuna went on after the last ten wins", () => {
  const { yokozuna, ozeki } = TITLE;
  const results = [result(ozeki, 14, 1), result(yokozuna, 11, 4), result(yokozuna, 10, 5), result(yokozuna, 9, 6), result(yokozuna, 4, 11)];
  const left = { date: { year: 2003, month: 5, day: 22 }, reason: "pressure" };
  const world = { wrestlers: [{ id: 0, results, left }, { id: 1, results: [result(ozeki, 14, 1)], left: null }] };
  const notes = [{ ...usual, yokozuna: [{ id: 0, met: 4, lost: 1 }] }, { ...usual, yokozuna: [{ id: 0, met: 3, lost: 2 }] }];
  assert.deepEqual(reigns(world as unknown as World, notes), [
    { id: 0, since: 2001, left: 2003, wins: 34, losses: 26, met: 7, lost: 3, afterTen: 2 },
  ]);
});
