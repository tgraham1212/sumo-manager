// The settings file, game/settings.json. Every number we tune is in it. The code itself holds only the
// rules of sumo and choices of words. docs/calculations.md says what the numbers do.

const list = (length: number): number[] => Array.from({ length }, () => 0);

/** What the file must hold. The numbers here only show where a number, or a list of them, goes. */
const SHAPE = {
  start: {
    year: 0,
    stables: 0,
    wrestlers: 0,
    places: list(8),
    levels: list(8),
    levelSpread: 0,
    ages: list(8),
    ageSpread: 0,
  },
  estimate: {
    places: list(14),
    levels: list(14),
    firstSpread: 0,
    belowBest: list(6),
    bestAbove: list(6),
  },
  growth: {
    ages: list(10),
    points: list(10),
    luckAges: list(4),
    luckPoints: list(4),
    timingSpread: 0,
    rareTiming: 0,
    rareTimingTimes: 0,
    speedSpread: 0,
    catchUp: list(5),
    catchUpYears: 0,
    trainingSpread: 0,
    trainingKept: 0,
  },
  recruits: {
    yearly: 0,
    months: list(6),
    routes: list(5),
    ages: list(5),
    ageSpread: 0,
    levels: list(5),
    levelSpreads: list(5),
    adultBar: 0,
    schoolBar: 0,
    barWidth: 0,
  },
  offers: {
    comfortable: 0,
    crowdWeight: 0,
    patience: 0,
    guessSpread: 0,
    nameWeight: 0,
    crowdAvoid: 0,
  },
  leaving: {
    ages: list(10),
    byDivision: Array.from({ length: 5 }, () => list(10)),
    falls: list(4),
    fallTimes: list(4),
    firstYear: list(5),
    salaryAges: list(4),
    salaryAtOnce: list(4),
    salaryLater: list(4),
    willWeight: 0,
    pressureSteps: list(5),
    pressureMore: 0,
    pressureEased: 0,
    hurtAges: list(4),
    hurt: list(4),
  },
  injuries: {
    afterLoss: 0,
    afterWin: 0,
    pronenessSpread: 0,
    before: list(2),
    returns: 0,
    returnsBy: 0,
    daysOut: list(2),
    missed: list(4),
    soreness: 0,
    sorenessKept: 0,
  },
  withdrawing: {
    yokozunaStart: 0,
    yokozunaBehind: 0,
    yokozunaLosses: 0,
    yokozunaLosing: 0,
    yokozunaLost: 0,
    ozekiLosses: 0,
    ozekiBehind: 0,
    ozekiLost: 0,
  },
  fame: { kept: 0, byTitle: list(6), champion: 0 },
  diary: { voices: list(3) },
  bouts: { pointWeight: 0, formSpread: 0, formLimit: 0, formKept: 0, steadinessWeight: 0 },
  opponents: {
    dueDays: [
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
    ],
    due: { base: 0, early: 0, late: 0, lastChance: 0 },
    notDue: { base: 0, place: 0 },
    near: { early: 0, late: 0 },
    winWeight: [
      [0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0],
    ],
    sevenAll: [0, 0],
    contender: [
      [0, 0],
      [0, 0],
    ],
    contenderBelow: 0,
    crossing: { place: 0, win: 0, again: 0, notLosing: 0 },
    chance: { early: 0, late: 0 },
    tests: [0, 0, 0],
    lastDay: 0,
  },
  ranking: {
    sizes: list(4),
    usualJonidan: 0,
    usualJonokuchi: 0,
    winsToReturn: 0,
    ozekiFrom: 0,
    ozekiOdds: [list(3), list(3), list(3)],
    ozekiLowerFrom: 0,
    ozekiLowerOdds: [list(3), list(3), list(3)],
    yokozunaFrom: 0,
    yokozunaOdds: list(4),
    yokozunaOddsWhenNone: list(4),
    komusubiUp: 0,
    jumpKomusubi: 0,
    extraKomusubi: 0,
    highestNewMaegashira: 0,
    lowestNewJuryo: 0,
    graceRanks: 0,
    placesPerWin: 0,
    closeCalls: Array.from({ length: 9 }, () => list(17)),
    extraWin: 0,
    lowerPlaces: list(13),
    lowerMoves: Array.from({ length: 8 }, () => list(13)),
  },
};

export type Settings = typeof SHAPE;

type Part = number | readonly Part[] | { readonly [name: string]: Part };

/** Reads the settings file. It refuses a missing, unknown or unusable setting. */
export const readSettings = (text: string): Settings => check(SHAPE, JSON.parse(text));

/** Returns a value if it has exactly the parts of a shape. */
export function check<Shape extends Part>(shape: Shape, value: unknown, name = ""): Shape {
  const say = name || "the settings";
  if (typeof shape === "number") {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new Error(`Setting ${say} is not a number`);
    }
  } else if (Array.isArray(shape)) {
    if (!Array.isArray(value) || value.length !== shape.length) {
      throw new Error(`Setting ${say} needs ${shape.length} values`);
    }
    shape.forEach((part: Part, index) => check(part, value[index], `${say}[${index}]`));
  } else {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      throw new Error(`Setting ${say} is not a group of settings`);
    }
    const below = (key: string) => (name ? `${name}.${key}` : key);
    for (const key of Object.keys(value)) {
      if (!Object.hasOwn(shape, key)) throw new Error(`Setting unknown: ${below(key)}`);
    }
    for (const [key, part] of Object.entries(shape as { [name: string]: Part })) {
      if (!Object.hasOwn(value, key)) throw new Error(`Setting missing: ${below(key)}`);
      check(part, (value as { [name: string]: unknown })[key], below(key));
    }
  }
  return value as Shape;
}
