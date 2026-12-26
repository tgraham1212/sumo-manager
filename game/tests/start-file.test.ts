import assert from "node:assert/strict";
import { test } from "node:test";
import { readStart, type StartFile } from "../src/start/file.ts";
import { MARK } from "../src/start/mark.ts";

/** Four invented wrestlers in two stables, with a cancelled tournament and someone off the list. */
const small = (): StartFile => ({
  mark: MARK,
  format: 1,
  source: "Invented for a test",
  month: 202101,
  notHeld: [202005],
  stables: [
    { name: "Fujimi", master: "Fujimi" },
    { name: "Inaba", master: "Inaba" },
  ],
  wrestlers: [
    {
      name: "Umibeyama",
      born: 199003,
      abroad: false,
      joined: 201001,
      stable: 0,
      rank: [0, 1, 0],
      offList: [],
      results: [
        { month: 202009, rank: [0, 1, 0], wins: 13, losses: 2, absences: 0, champion: true, tied: 2 },
        { month: 202011, rank: [0, 1, 0], wins: 0, losses: 2, absences: 13 },
      ],
    },
    {
      name: "Kasumitani",
      born: 199511,
      abroad: true,
      joined: 201901,
      stable: 1,
      rank: [4, 1, 0],
      offList: [],
      results: [
        { month: 202009, rank: [4, 2, 0], wins: 13, losses: 2, absences: 0, tied: 2 },
        { month: 202011, rank: [4, 1, 0], wins: 8, losses: 7, absences: 0 },
      ],
    },
    {
      name: "Sorahana",
      born: 200212,
      abroad: false,
      joined: 201901,
      stable: 1,
      rank: [9, 1, 0],
      offList: [202007, 202009, 202011],
      results: [
        { month: 201903, rank: [9, 3, 1], wins: 6, losses: 1, absences: 0, extra: "won" },
        ...[201905, 201907, 201909, 201911, 202001, 202003].map((month): StartFile["wrestlers"][0]["results"][0] => ({
          month,
          rank: [8, 60, 0],
          wins: 3,
          losses: 4,
          absences: 0,
        })),
      ],
    },
    { name: "Yoakeiwa", born: 200510, abroad: false, joined: 202011, stable: 0, rank: [9, 1, 1], offList: [], results: [] },
  ],
  others: [
    {
      born: 198805,
      joined: 200603,
      stable: null,
      results: [{ month: 202011, rank: [4, 1, 1], wins: 9, losses: 6, absences: 0 }],
    },
  ],
  bouts: [{ month: 202011, won: [[1, 1, 0], [2, 4, 0]] }],
  champions: [{ name: "Tsukimiryu", won: [201001, 201003] }],
});

test("a good start file is read as it is", () => {
  assert.deepEqual(readStart(JSON.stringify(small())), small());
});

type Change = (file: StartFile) => unknown;

/** A change to the file, and what the message must then say. */
const WRONG: Record<string, [change: Change, message: RegExp]> = {
  "no mark": [(file) => (file.mark = "something else"), /does not have the mark/],
  "another format": [(file) => (file.format = 2), /format 2/],
  "no source": [(file) => (file.source = ""), /source is empty/],
  "a start in the middle of a year": [(file) => (file.month = 202103), /2021-03.*January/],
  "nobody in it": [(file) => (file.wrestlers = []), /no wrestlers/],
  "a missing entry": [(file) => Reflect.deleteProperty(file.wrestlers[1]!, "born"), /Kasumitani has no born/],
  "an unknown entry": [(file) => Object.assign(file.wrestlers[1]!, { weight: 150 }), /Kasumitani.*weight/],
  "a word for a number": [(file) => Object.assign(file.wrestlers[1]!, { joined: "2019-01" }), /Kasumitani.*joined is not a whole number/],
  "half a win": [(file) => (file.wrestlers[1]!.results[0]!.wins = 7.5), /Kasumitani, 2020-09.*wins is not a whole number/],
  "a missing result entry": [(file) => Reflect.deleteProperty(file.wrestlers[0]!.results[1]!, "losses"), /Umibeyama, 2020-11 has no losses/],

  "two stables with one name": [(file) => (file.stables[1]!.name = "Fujimi"), /two stables.*Fujimi/],
  "a stable without a master": [(file) => (file.stables[1]!.master = ""), /master.*Inaba|Inaba.*master/],
  "an unknown stable": [(file) => (file.wrestlers[2]!.stable = 2), /Sorahana.*stable 2/],
  "no stable": [(file) => (file.wrestlers[2]!.stable = null), /Sorahana.*stable/],
  "no name": [(file) => (file.wrestlers[3]!.name = ""), /jonokuchi 1 west.*name/],
  "two wrestlers with one name": [(file) => (file.wrestlers[2]!.name = "Kasumitani"), /two wrestlers.*Kasumitani/],

  "a month 13": [(file) => (file.wrestlers[0]!.born = 199013), /Umibeyama.*1990-13/],
  "joining at 14": [(file) => (file.wrestlers[2]!.born = 200402), /Sorahana.*at 14/],
  "an age of 61": [(file) => (file.wrestlers[0]!.born = 195912), /Umibeyama.*61/],
  "joining between tournaments": [(file) => (file.wrestlers[1]!.joined = 201902), /Kasumitani.*2019-02/],
  "joining after a result": [(file) => (file.wrestlers[1]!.joined = 202011), /Kasumitani.*2020-09.*before/],
  "joining after the start": [(file) => (file.wrestlers[3]!.joined = 202103), /Yoakeiwa.*2021-03/],

  "two on one place": [(file) => (file.wrestlers[3]!.rank = [9, 1, 0]), /Sorahana and Yoakeiwa both hold jonokuchi 1 east/],
  "a rank that does not exist": [(file) => (file.wrestlers[3]!.rank = [10, 1, 0]), /Yoakeiwa.*rank/],
  "a list out of order": [(file) => file.wrestlers.reverse(), /Sorahana.*out of order/],
  "a place that nobody holds": [(file) => (file.wrestlers[3]!.rank = [9, 3, 1]), /nobody.*jonokuchi 2/],
  "nobody at the top": [(file) => (file.wrestlers[0]!.rank = [0, 2, 0]), /nobody.*yokozuna 1/],

  "a tournament missing": [(file) => file.wrestlers[2]!.results.splice(3, 1), /Sorahana.*2019-09.*missing/],
  "a result and an absence from the list": [(file) => file.wrestlers[2]!.offList.unshift(202003), /Sorahana.*2020-03/],
  "a result of a cancelled tournament": [(file) => (file.notHeld = [202003]), /Sorahana.*2020-03.*not held/],
  "results out of order": [(file) => file.wrestlers[0]!.results.reverse(), /Umibeyama.*2020-09.*order/],
  "a result after the start": [(file) => (file.wrestlers[0]!.results[1]!.month = 202101), /Umibeyama.*2021-01/],
  "14 days": [(file) => (file.wrestlers[1]!.results[1]!.wins = 7), /Kasumitani, 2020-11.*7-7-0.*15/],
  "8 bouts in a lower division": [(file) => (file.wrestlers[2]!.results[1]!.wins = 4), /Sorahana, 2019-05.*4-4-0.*7/],
  "fewer than no wins": [
    (file) => Object.assign(file.wrestlers[1]!.results[1]!, { wins: -1, losses: 16 }),
    /Kasumitani, 2020-11.*-1-16-0/,
  ],
  "an eighth bout with a salary": [(file) => (file.wrestlers[0]!.results[0]!.extra = "won"), /Umibeyama, 2020-09.*eighth/],
  "an eighth bout without a winner": [(file) => Object.assign(file.wrestlers[2]!.results[0]!, { extra: "drawn" }), /Sorahana, 2019-03.*drawn/],
  "two at one rank in the past": [(file) => (file.others[0]!.results[0]!.rank = [4, 1, 0]), /2020-11.*Kasumitani and.*maegashira 1 east/],
  "two champions": [(file) => (file.wrestlers[1]!.results[0]!.champion = true), /2020-09.*Umibeyama and Kasumitani.*the top division/],
  "a playoff alone": [(file) => (file.wrestlers[1]!.results[0]!.tied = 1), /Kasumitani, 2020-09.*playoff/],

  "a bout on day 16": [(file) => (file.bouts[0]!.won[0]![0] = 16), /2020-11.*day 16/],
  "a bout with nobody": [(file) => (file.bouts[0]!.won[0]![1] = 9), /2020-11.*person 9/],
  "a bout against oneself": [(file) => (file.bouts[0]!.won[0]![1] = 0), /2020-11.*Umibeyama.*themselves/],
  "a bout without a result": [(file) => (file.bouts[0]!.won[0]![1] = 2), /2020-11.*Sorahana.*no result/],
  "two bouts in a day": [(file) => (file.bouts[0]!.won[1]![0] = 1), /2020-11.*Umibeyama.*day 1/],
  "more losses than the record": [(file) => file.bouts[0]!.won.push([3, 1, 0]), /2020-11.*Umibeyama.*losses/],
  "a champion without titles": [(file) => (file.champions[0]!.won = []), /Tsukimiryu.*no championship/],
};

test("something else is no start file", () => {
  for (const text of ["", "{", "[]", "null", "7", "{}"]) assert.throws(() => readStart(text), /^Error: Start file: /, text);
});

test("each kind of wrong entry is refused by name", () => {
  for (const [kind, [change, message]] of Object.entries(WRONG)) {
    const file = small();
    change(file);
    assert.throws(() => readStart(JSON.stringify(file)), message, kind);
  }
});

test("a special entrant may share a rank, and nobody else", () => {
  const file = small();
  file.wrestlers[3]!.rank = [9, 1, 0];
  file.wrestlers[3]!.special = true;
  file.wrestlers[3]!.joined = 202101; // and starts in the first tournament of the world
  assert.equal(readStart(JSON.stringify(file)).wrestlers.length, 4);
});
