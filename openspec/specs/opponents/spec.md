# opponents Specification

## Purpose
Chooses who meets whom on each day of a tournament, and settles ties for a title.

## Requirements

### Requirement: Opponents.1 Pairs that are never made
The judges SHALL pair only wrestlers of different stables who have not yet met in that tournament, except in a playoff.

**Traces to:** Opponents@1
**Verified by:** Test: `game/tests/pairing.test.ts::stablemates and repeats are never paired`, `game/tests/playoff.test.ts::a playoff may pair stablemates` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: A full year
- **WHEN** all 6 tournaments of a year are simulated
- **THEN** 0 bouts outside a playoff are between stablemates or repeat an earlier pair

### Requirement: Opponents.2 Number of bouts
The judges SHALL give each fit wrestler 15 bouts in the top 2 divisions, and 7 or 8 bouts in the lower 4 divisions.

**Rationale:** An eighth bout fills a gap when a division has an odd number.
**Traces to:** Opponents@1
**Verified by:** Test: `game/tests/pairing.test.ts::everyone gets the right number of bouts`, `::an eighth bout is rare, and only in the last window`, `game/tests/ranking.test.ts::an eighth bout helps a little when won, and never hurts` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: An odd number
- **WHEN** a lower division has an odd number of wrestlers in the last round
- **THEN** 1 wrestler fights an eighth bout, and losing it does not hurt that wrestler's rank

### Requirement: Opponents.3 Real opponents are found
The pairing rules SHALL find the real opponents of a replayed tournament at the rates in the scenario below.

**Rationale:** The rates were reached in the research for ticket #27.
**Traces to:** Opponents@1
**Verified by:** Demonstration: "Pairing replay" @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: Replay with luck turned off
- **WHEN** the real tournaments of 2023 to 2026 are replayed
- **THEN** the rules get 85% or more of day 1 in the top 2 divisions exactly right, and find 75% or more of opponents in the top 2 divisions for days 1 to 9, 55% or more for days 10 to 15, and 93% or more of bouts in the lower 4 divisions

### Requirement: Opponents.4 Playoffs
The judges SHALL settle each tie for the most wins in a division with a playoff.

**Rationale:** The format depends on how many are tied, as in real sumo.
**Traces to:** Opponents@1
**Verified by:** Test: `game/tests/playoff.test.ts::each number tied has its format`, `::a playoff bout is not in the record` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: Three are tied
- **WHEN** 3 wrestlers of a division finish with the most wins
- **THEN** the first to win 2 playoff bouts in a row takes the title, and all 3 keep their records
