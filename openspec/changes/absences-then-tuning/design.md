# Design

## Context

Piece 1 built the whole world with nobody ever absent. Its records already hold absences as a separate number, and its tournament assumes that everyone is fit each day. The rules come from #31 (injuries), #27 (cards and absences), #36 (yokozuna, ozeki, version one) and #25 (what must be right, and how to tune).

A throwaway copy of the game was given absences and tuned, to see whether the goal can be reached. Its code is not reused. Each column is 8 worlds of 140 years on the same new seeds, 101 to 108.

| Must-pass fact | Warning outside | Failure outside | Kind | Piece 1 | With absences | And tuned |
|---|---|---|---|---|---|---|
| Champion's average wins | 13.3-13.8 | 12.6-14.0 | tune | 12.9 | 12.9 | 13.3 |
| Perfect 15-0 champions | 11-22% | 4-31% | judge | 9% | 8% | 17% |
| Different champions a year | 3.2-3.8 | 2.4-4.4 | judge | 3.3 | 3.7 | 3.2 |
| Champions ranked below ozeki | 8-26% | 0-50% | judge | 27% | 33% | 20% |
| Yokozuna at once | 1.9-2.5 | 1.4-2.8 | tune | 1.6 | 1.7 | 1.9 |
| **Ozeki at once** | 3.0-3.7 | 2.4-4.3 | tune | **1.8** | **1.9** | **2.1** |
| New yokozuna in ten years | 3.4-5.4 | 2-7 | judge | 2.9 | 3.8 | 3.8 |
| New ozeki in ten years | 9-11 | 6-12 | judge | 6.3 | 7.5 | 7.7 |
| Yokozuna's losses to maegashira | 12-17% | 6-24% | judge | 20% | 20% | 15% |
| Yokozuna: dominant / weak | 10-40% | over 50% | judge | 19 / 39% | 18 / 39% | 34 / 24% |
| Gaining a salary each tournament | 3.5-3.8 | 3.25-4.0 | tune | **2.9** | 3.4 | 3.5 |
| First salaries a year | 10.7-12.2 | 9.5-12.9 | judge | 11.5 | 12.4 | 11.9 |
| Top division missing any day | 7-11% | 6-13% | tune | – | 7.8% | 7.8% |
| All wrestlers | – | 500-800 | judge | 576 | 571 | 575 |
| Recruits a year | 53-70 | – | tune | 60 | 60 | 61 |
| Salaried in the top five stables | 32-38% | 31-39% | tune | **28%** | **28%** | 32% |

Bold fails. The 17th fact, the number of stables, waits for piece 4. The trials looked at every fact, so "judge" is not untouched evidence yet. It counts from the final run, on seeds nobody has used.

**Calculations:** new are Calc 16 (getting hurt), 17 (staying out and coming back) and 18 (withdrawing by choice). Changed are Calc 1 (a wrestler back from an absence), 3 (the ozeki table) and 8 (pressure after a recovery). Tuning may also change values in Calc 6, 9 and 15. **Feature docs:** `docs/world.md` and its diagram of a year gain who is fit.

## Goals / Non-Goals

**Goals:** absences at real rates; a world whose must-pass facts are inside their limits, or whose exceptions the owner has accepted; a written trail for each setting that changed.

**Non-Goals:** kinds of injury, body areas and treatment; injuries outside tournaments; choices by masters about injuries; the checks from #25 that only warn, beyond showing the ones that absences bring.

## Decisions

### Injuries are their own system

`game/src/injuries/` holds plain functions with their own luck, as every system does. It answers three questions: who misses this tournament from the start, who drops out after a bout, and when someone is fit again. The tournament asks them and knows nothing about why. When bouts are simulated move by move and training is added, only this folder's inside changes.

Each wrestler gains a hidden proneness for life, how long they are still out, and a soreness that lowers their level and fades. *Alternative:* fixed odds for everyone. Then earlier absences would not predict the next one, and in real sumo they do so better than age or weight.

### Starting values

From the counts behind #31, made with [Sumo-API](https://www.sumo-api.com), and the trials. All go in the settings file.

| What | Starting value | Real |
|---|---|---|
| Hurt after a bout | 0.61% after a loss, 0.12% after a win, times proneness | the same |
| Hurt before a tournament | 1.3% in the top two divisions, 3.6% below | Missing all: 1.2-2.4%, and 4-9% |
| Back in the same tournament | 36% of those hurt by day 8, after 3 to 5 days | 24% of all, median 3 days |
| Next tournaments missed | None 76%, one 17%, two 3.5%, three to six 3.5% | 53% of drop-outs return at the next, 15% miss one, 3% two, 3% more |
| Soreness | 2.4 points of level, keeping 72% each tournament | About 3 percentage points, gone in a year |
| Never fighting again | Rises with age, through the reasons for leaving in Calc 7 | 3% to age 30, 50% above 36 |
| Yokozuna withdraws after a loss | 50% if not ahead, 15% with four losses, always with seven | 20% of days while losing |
| Yokozuna sits out from the start | 3.5% on top | 12.7% miss all 15 days |
| Ozeki withdraws after a loss | 60% if behind with four losses and not in danger, 90% with eight | 62% of such losing records |

### What a drop-out does to the cards

Cards for the top two divisions come out a day ahead, and those below for two or three days at once. So the opponent on the next card wins by default, and from then on the wrestler is left off.

- **Who is fit is asked each day.** Today the lower cards decide once, for two or three days, whether the second division is a wrestler short.
- **An odd number** is filled as #27 decided: someone from the division below moves up for the day. When a drop-out leaves an odd number after the cards below are out, the visitor is a third-division wrestler with no bout that day. On day 15 it is an eighth bout.
- **A bout says when it was won by default.** The world guard accepts such a bout only against someone who has dropped out, and only once for each time. If both have, both lose.
- **Playoffs** keep everyone who is tied. Someone who cannot fight loses that bout by default, as #27 decided. If neither can, the higher on the ranking list goes on.

### Yokozuna and ozeki who withdraw

Withdrawing by choice is a decision of the wrestler, with a cause in the diary, and never an injury. It follows #36: a yokozuna who cannot contend withdraws, and an ozeki who is not in danger often does. An ozeki in danger fights on until a winning record is out of reach. A full tournament missed through injury adds half a step of pressure on a yokozuna, and a withdrawal adds a full one.

### No change of results until absences are switched on

The first part prepares the code: one place that makes a new wrestler, bouts that can be won by default, and cards that ask who is fit. Nobody is ever unfit yet, so the recorded fingerprint must stay the same. That proves the preparation broke nothing.

### How tuning is done

1. Each fact is marked before tuning starts, as in the table above, and the report shows the mark.
2. A recorded version of each fact's result sits in the repository. The report shows the change since then. It holds only simulated numbers.
3. One step at a time, in this order: absences, how much stables differ in training, how much recruits and growth differ, then the ozeki table. After each, the before and after go into the pull request and `docs/calculations.md`.
4. Tuning uses seeds 1 to 8. The final run uses 20 worlds on seeds from 1001 that no tuning has used, and those seeds are never tuned on.
5. No range, real number or decided rule changes. If a fact cannot be reached honestly, work stops and the owner decides.

The tuned column used these settings, which are a start and not a target: `growth.trainingSpread` 0.7 to 1.5; `recruits.levelSpreads` up by about 60%; `growth.points` a little higher from 28 to 33 years and lower at 36; and the ozeki table below.

### The ozeki table

Runs of three tournaments, all as sekiwake or komusubi, counted since 1960:

| Wins | Real, by ozeki in place: 0-2 / 3 / 4+ | Now | Proposed |
|---|---|---|---|
| 32 | 5 of 5 / 2 of 5 / 2 of 4 | 50 / 25 / 10% | 90 / 40 / 30% |
| 33 | 6 of 6 / 6 of 7 / 4 of 6 | 80 / 60 / 35% | 95 / 80 / 60% |
| 34 | 6 of 6 / 4 of 4 / 2 of 3 | 100 / 100 / 65% | 100 / 100 / 80% |

The table in force came from a model of runs since 2004. The proposal follows the real shares, and stays below them where 4 or more ozeki are in place, because those cases are few. It matters because a world with few ozeki sits in the first column most of the time. Runs that started lower stay as they are, since their counts fit.

*Alternative:* leave the table. The world then has about 0.1 fewer ozeki at once, a gap no bigger than the margin for luck, and turns away wrestlers whom real sumo has promoted every time.

### Why ozeki are still too few

What the trials ruled out: longer good and bad spells, extra effort when a winning record is at stake, and wider talent each left the number at about 2.0 to 2.2. The highest single trial reached 2.4, with odds kinder than the real shares, so it is not proposed.

What is known: spells as ozeki last as long as real ones since 2011, about 12 tournaments, but fewer begin, about 11 in ten years against 14. Wrestlers just below ozeki win too often, 7.9 bouts against 7.3, and make too many runs of exactly 32 wins and too few of 34 or more. This points at how fast the best rise. Part 4 looks there first, and stops after the listed steps.

One more thing makes the real number hard to reach. From 1960 to 1989, top-division wrestlers finished on 8 wins 2.2 times as often as on 7. Since 2011 it is 1.2 times. Close records used to fall the wrestler's way far more often than strength explains, and that probably kept some ozeki in their rank. The game does not copy it.

## Risks / Trade-offs

- **Ozeki stay too few.** Likely, on the evidence above. The report shows it, and proposal.md asks the owner about finishing with it.
- **Tuning one fact breaks another.** Most settings move several facts. Each step reports all of them, and only the marked ones are aimed at.
- **Too many great champions.** In the trials the most titles won by one wrestler in 100 years were 37 to 79. #25 warns only if more than 9 in 10 worlds of 50 years pass 45. The final run counts them.
- **Drift.** Wider differences between stables moved single worlds by up to 7 points in a century, though only 1.3 on average. The limit of 3 on the average stays.
- **Absences hide faults in the cards.** A missing bout could pass as an absence. The guard therefore checks that each fit wrestler has a bout.
- **The lowest division** has twice the real share of playoffs (44% of tournaments against 21%). This was so before absences. Part 4 looks for the cause, and a cause outside this plan becomes its own ticket.

## Open Questions

None that stop the build. The owner's approval points are in proposal.md.
