# Spec Delta

## ADDED Requirements

### Requirement: Realism.10 Better than nobody moves
Worlds started from January 2020 SHALL miss the real places of November 2026 by 85% or less of the miss of a forecast in which nobody moves.

**Rationale:** #36 asks for better than "nobody moves". It is the only test in which real careers judge the game one by one. A trial reached 73%.
**Traces to:** Realism@1; Start.5@1
**Verified by:** Planned: Demonstration: "Forecast"
**Criticality:** Medium
**Revision:** 1

#### Scenario: Everyone still there
- **WHEN** 40 worlds run from January 2020, and each wrestler's middle place is compared with the real place of those still on the list
- **THEN** the average miss, in points of level, is 85% or less of the miss when each keeps the place of January 2020

#### Scenario: Salaried wrestlers
- **WHEN** only those with a salary in January 2020 are compared
- **THEN** the game's average miss is smaller than that of "nobody moves"

#### Scenario: Years no trial has looked at
- **WHEN** the same is done once from January 2016 to January 2022, after the method is fixed
- **THEN** the game's average miss is smaller than that of "nobody moves"

### Requirement: Realism.11 The first ten years of a real world
The world report SHALL judge the first 10 years of a real world by the ranges that ticket #25 gives for those years.

**Rationale:** A real world starts like the sumo of 2020 to 2026, which was unusually open. A fact fails only outside both its first-years range and its wide range (#25).
**Traces to:** Realism@1; Realism.1@2; Realism.2@1
**Verified by:** Planned: Test: `game/tests/report.test.ts::the first ten years have their own ranges`
**Criticality:** Medium
**Revision:** 1

#### Scenario: Two ranges
- **WHEN** champions of a real world average 12.5 wins in its first 10 years, with a margin of 0.1
- **THEN** the answer is pass, where the same number in a generated world is a fail or not enough evidence

#### Scenario: One strong stable
- **WHEN** 1 stable starts with 10 of the 70 salaried wrestlers
- **THEN** the limits on strong stables are judged only from year 11 (#36)

### Requirement: Realism.12 A believable first ten years
Real worlds SHALL have 0 must-pass facts that fail in their first 10 years without a reason the owner has accepted.

**Traces to:** Realism@1; Realism.11@1
**Verified by:** Planned: Demonstration: "Real worlds"
**Criticality:** Medium
**Revision:** 1

#### Scenario: Sixteen beginnings
- **WHEN** 16 worlds run for 10 years from January 2027
- **THEN** each simulated must-pass fact passes or gives a warning, or has a written reason that the owner has accepted
