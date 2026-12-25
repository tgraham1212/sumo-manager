# Spec Delta

## Purpose

Turns each tournament's results into the next ranking list, and decides who becomes ozeki and yokozuna, the 2 highest ranks.

## ADDED Requirements

### Requirement: Ranking.1 Size of the divisions
The ranking list SHALL hold 42 wrestlers in the top division, 28 wrestlers in the second, 120 wrestlers in the third and 160 wrestlers in the fourth.

**Rationale:** The lowest 2 divisions take everyone else. Special entrants are extra.
**Traces to:** Ranking@1
**Verified by:** Planned: Test: `game/tests/ranking.test.ts::the divisions have their sizes`
**Criticality:** Medium
**Revision:** 1

#### Scenario: Every list
- **WHEN** 600 wrestlers are ranked
- **THEN** 350 are in the top 4 divisions and 250 are in the lowest 2, with 2 or more sekiwake and 2 or more komusubi at the top

### Requirement: Ranking.2 Close to the real list
The ranking rules SHALL match the real lists at the rates in the scenario below.

**Rationale:** The rates were agreed in ticket #26.
**Traces to:** Ranking@1
**Verified by:** Planned: Demonstration: "Ranking replay"
**Criticality:** Medium
**Revision:** 1

#### Scenario: Replay with luck turned off
- **WHEN** the real results of 2023 to 2026 are ranked, with real promotions given
- **THEN** every yokozuna and ozeki place is right, with 60% or more of sekiwake and komusubi, 50% or more of exact places in the top 2 divisions, and 90% or more within 1 rank

### Requirement: Ranking.3 Becoming an ozeki
The committee SHALL promote a wrestler to ozeki with the chance that the ozeki table gives.

**Rationale:** The table, from ticket #26, uses the wins in 3 tournaments, where the run began, titles, and how many ozeki there are.
**Traces to:** Ranking@1
**Verified by:** Planned: Test: `game/tests/promotion.test.ts::ozeki odds follow the table`
**Criticality:** Medium
**Revision:** 1

#### Scenario: At the lines
- **WHEN** a sekiwake has 34 wins in 3 tournaments as sekiwake, and there are 2 ozeki
- **THEN** the wrestler is always promoted, and with 31 wins never

### Requirement: Ranking.4 Becoming a yokozuna
The committee SHALL promote an ozeki to yokozuna with the chance that the yokozuna table gives.

**Rationale:** The table, from ticket #26, uses the last 2 tournaments, and is kinder when there is no yokozuna.
**Traces to:** Ranking@1
**Verified by:** Planned: Test: `game/tests/promotion.test.ts::yokozuna odds follow the table`
**Criticality:** Medium
**Revision:** 1

#### Scenario: Two titles
- **WHEN** an ozeki wins 2 titles in a row
- **THEN** the ozeki is always promoted

### Requirement: Ranking.5 Losing the ozeki rank
The committee SHALL drop an ozeki to sekiwake after 2 losing records in a row.

**Rationale:** After the first one the ozeki is in danger, and the report shows it.
**Traces to:** Ranking@1
**Verified by:** Planned: Test: `game/tests/ozeki.test.ts::two losing records cost the rank`, `::ten wins restore it at once`, `::after a missed return the run starts again`
**Criticality:** Medium
**Revision:** 1

#### Scenario: The way back
- **WHEN** a dropped ozeki wins 10 or more bouts in the next tournament
- **THEN** the rank is restored at once

#### Scenario: The way back is missed
- **WHEN** a dropped ozeki wins 9 bouts in the next tournament
- **THEN** the wrestler needs a new promotion run

### Requirement: Ranking.6 A yokozuna keeps the rank
The committee SHALL keep a yokozuna at that rank until retirement.

**Traces to:** Ranking@1
**Verified by:** Planned: Test: `game/tests/ozeki.test.ts::a yokozuna is never dropped`
**Criticality:** Medium
**Revision:** 1

#### Scenario: A bad year
- **WHEN** a yokozuna has 6 losing records in a row
- **THEN** the wrestler is still a yokozuna on the next list

### Requirement: Ranking.7 Absences are counted apart
The records SHALL hold wins, losses and absences as 3 separate numbers.

**Rationale:** An absence counts as a loss for rank, but is not the same thing in a career.
**Traces to:** Ranking@1; Stories@1
**Verified by:** Planned: Test: `game/tests/ranking.test.ts::an absence counts as a loss and stays an absence`
**Criticality:** Medium
**Revision:** 1

#### Scenario: Leaving early
- **WHEN** a wrestler has 5 wins and 3 losses, then misses 7 days
- **THEN** the record shows 5 wins, 3 losses and 7 absences, and the rank moves as for 5 wins and 10 losses
