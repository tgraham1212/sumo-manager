# Design

## Context

There is no game code yet. The rules come from tickets #24 to #43, and #36 says what version one holds. Rough, throwaway models show that a world like this can work: they ran a year in about 0.02 s and held steady for a century. They are not reused as code.

Trials on 2026-12-25:

| Question | Result |
|---|---|
| Does a steady world drift? | 20 rough worlds with 61 recruits a year: the top division's average moved by -0.1 points between years 11-30 and 81-100. Single worlds moved by about 2.7 points either way, and 7 at most |
| How many wrestlers does it hold? | 527 on average, inside the agreed 500 to 800 |
| Can Node run TypeScript tests alone? | Yes, version 22.18, with no extra package |

**Calculations:** the first ones, listed below, create `docs/calculations.md`. **Feature docs:** `docs/world.md` is the first, with a diagram of a year. It creates the register `docs/feature-docs.toml` and its check.

## Goals / Non-Goals

**Goals:** find out whether the parts work together; a base that later pieces deepen without a rewrite; a report the owner can judge.

**Non-Goals:** passing all 17 must-pass facts, which is piece 2; anything to look at beyond the report; speed beyond the agreed limit.

## Decisions

### What is real and what is a stand-in

| System | In this piece | Replaced in |
|---|---|---|
| Pairing, playoffs (#27) | As decided, except close relatives and absences | – |
| Ranking and promotion (#26) | As decided | – |
| Bouts (#28) | Odds from two levels, with form | Piece 5 |
| Abilities (#40) | One level for each wrestler, on the decided scale | Piece 5 |
| Growth (#30) | One curve by age, with hidden timing and speed for each wrestler | With training, later |
| Training (#29) | A small growth bonus or loss for each stable | Later |
| Personality (#34) | Two traits: steadiness, and the will to continue | Later |
| Injuries (#31) | None. Records already hold absences as a separate number | Piece 2 |
| Recruits (#32) | Ready-made, with a short invented past | Later |
| Masters | One kind of choice: which recruit to make an offer to, or none | Grows with each system |
| Stables (#33) | 45, which never open or close. A stable's name grows with its results | Piece 4 |
| Calendar (#41) | Real tournament dates. The weeks between tournaments pass in one step | With training, later |
| Money (#42), politics (#43) | None | Later |

### Layout

`game/src/` holds one folder for each system, and `game/tests/` holds the tests. Each system is a set of plain functions that take the world and its own luck. Only `world` knows the order in which they run. A test fails if anything in `game/src/` uses a screen, the network or the clock.

### The order of a year

For each of the six tournaments: recruits arrive, 15 days are paired and fought, playoffs are held, records are written, the ranking list is made, then wrestlers grow, and some retire. Those who retire leave before the next list. This follows the decided order with the weeks folded together, so that weeks can be added inside it.

### Luck

One seed makes a separate stream for each system. A stream's start depends on the seed, the system's name and the tournament, so extra draws never spill into another system or a later tournament. We write the generator ourselves, in whole-number maths.

### Our own maths

Languages allow `Math.exp`, `Math.log` and similar functions to differ slightly between computers. The simulation uses our own versions, built from plus, minus, times and divide, which are exact everywhere. A test refuses the built-in ones. The repository records a fingerprint of one small world, and both the owner's PC and GitHub must reach it. A change that means to alter the world updates the fingerprint in the same pull request, so no change of results goes unseen. *Alternative:* rounding results. It only makes differences rarer.

### Tests and checks

Tests use Node's own runner and our report from #44. TypeScript only checks types, and Node runs the code directly. The type `any` is refused, because it switches checking off. *Alternatives:* Vitest or Jest, which add hundreds of packages for features we do not need.

### Tests against real results stay on the owner's PC

The pairing and ranking replays need real results, which never enter this repository. A command takes the folder of results, and prints only totals. Its outcome becomes a row in the inspection checklist. The century run is also done there, because eight worlds are too long for GitHub's checks.

### The report

One web page, written to `test-results/world/`, which Git ignores. It lists the must-pass facts first, then three careers. The game's numbers are shown, whether right or wrong. A fact in piece 1 may fail without blocking it. Impossible worlds always do.

### Calculations

Starting values, all in the settings file and tuned in piece 2:

| Calc | What | Starting value |
|---|---|---|
| 1 | Chance to win | 1 / (1 + e^(-0.0497 × gap in level)). A gap of 20 gives 73% |
| 2 | Form | Drifts between tournaments, with a spread of about 3 points and a limit of 5.6, which is 7 percentage points |
| 3, 4 | Ozeki and yokozuna odds | The tables below |
| 5 | Moves on the ranking list | About 2 ranks for each extra win, with the grace and close-call chances from #26 |
| 6 | Growth a year by age | 8.5 points at 16-17, 3 at 22-24, 0 at about 28, -1.6 at 30, -3.4 at 36. Yearly luck comes on top |
| 7 | Leaving | Real yearly rates by age and division, moved by the will to continue |
| 8 | Pressure on a yokozuna | Chance to retire after each tournament in a row under 10 wins: 5%, 8%, 16%, 20%, 25%, then 5 more percentage points each time. Ten wins take back three steps, and a title takes back all |
| 9 | Recruits' level and age | Five routes, from junior high school to university and abroad, with the shares of 2022 to 2026 |
| 10 | Margin for luck | Twice the standard error between worlds, or between ten-year stretches of one world |

**Ozeki odds**, by wins in three tournaments and the ozeki already in place. A run that started lower also needs a title below 36 wins.

| Wins | All three as sekiwake or komusubi: 0-2 / 3 / 4+ ozeki | Started lower: 0-2 / 3 / 4+ ozeki |
|---|---|---|
| 31 or fewer | 0 / 0 / 0% | 0 / 0 / 0% |
| 32 | 50 / 25 / 10% | 0 / 0 / 0% |
| 33 | 80 / 60 / 35% | 35 / 15 / 5% |
| 34 | 100 / 100 / 65% | 65 / 40 / 20% |
| 35 | 100 / 100 / 100% | 90 / 75 / 50% |
| 36 or more | 100 / 100 / 100% | 100 / 100 / 100% |

**Yokozuna odds**, from the last two tournaments, both as ozeki.

| Result | Usual | No yokozuna in place |
|---|---|---|
| Two titles, or one title and 28 or more wins | 100% | 100% |
| One title, 26 or 27 wins | 80% | 90% |
| One title, 25 wins | 35% | 60% |
| One title, 24 wins | 5% | 15% |
| Anything less | 0% | 0% |

### Built in six parts

Each part has its own ticket and pull request, and leaves something that runs. The change is archived with the last one.

## Risks / Trade-offs

- **The world looks wrong at first.** Without absences, some facts cannot be right yet, such as yokozuna finishing with losing records. The report says so, and piece 2 tunes it.
- **Too few ozeki.** Both rough models had this. The report shows it from the start, and the ranking replay tells us whether the rules or the world cause it.
- **Stand-ins become permanent.** Each sits in its own folder behind the functions that its replacement will use.
- **Invented names could match a real wrestler by chance.** Names are put together from common word parts. A check against real names needs the private list, and comes with the real start in piece 3.
- **The settings grow out of hand.** A test changes each one and expects a different world, so a number that does nothing is found.

## Open Questions

None that stop the build. The owner's approval points are in proposal.md.
