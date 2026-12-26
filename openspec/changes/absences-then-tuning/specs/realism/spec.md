# Spec Delta

## ADDED Requirements

### Requirement: Realism.8 A tuned world
The simulated worlds SHALL have 0 must-pass facts that fail or lack enough evidence without a reason the owner has accepted.

**Rationale:** The owner decides when a version is good enough. A failed fact may stay, but never unnoticed (#25).
**Traces to:** Realism@1; Realism.2@1
**Verified by:** Planned: Demonstration: "Tuned world"
**Criticality:** Medium
**Revision:** 1

#### Scenario: New seeds
- **WHEN** 20 worlds run for 140 years from seeds that no tuning has used
- **THEN** each simulated must-pass fact passes or gives a warning, or has a written reason that the owner has accepted

### Requirement: Realism.9 Tuned to or judged by
The world report SHALL mark each must-pass fact as 1 of 2 kinds: tuned to, or judged by.

**Rationale:** A fact we tune to will come right by itself. Only the others show whether the world is right for the right reasons (#25).
**Traces to:** Realism@1; Realism.1@2
**Verified by:** Planned: Test: `game/tests/report.test.ts::each fact is tuned to or judged by`
**Criticality:** Medium
**Revision:** 1

#### Scenario: Reading the report
- **WHEN** the owner reads a report
- **THEN** each of the 17 facts carries its mark

## MODIFIED Requirements

### Requirement: Realism.1 The world report
The world report SHALL list the 17 must-pass facts with the real number, the accepted range, the number in the simulated worlds and its change since the last version.

**Rationale:** The facts, the ranges and the change since the last version were agreed in ticket #25.
**Traces to:** Realism@1
**Verified by:** Planned: Test: `game/tests/report.test.ts::all seventeen facts are listed`, `::a fact that is not simulated says so`, `::the change since the last version is shown`
**Criticality:** Medium
**Revision:** 2

#### Scenario: Something is not simulated yet
- **WHEN** the report is written before stables can open and close
- **THEN** the number of stables is listed as not simulated yet

#### Scenario: A setting has changed
- **WHEN** a report is written after the settings changed
- **THEN** each simulated fact shows how far it moved from the last recorded version

### Requirement: Realism.2 Four answers
The world report SHALL give each fact 1 of 4 answers: pass, warning, fail or not enough evidence.

**Rationale:** The answer depends on the average and on its margin for luck, as agreed in ticket #25. A wrong answer would let a wrong world through.
**Traces to:** Realism@1; Realism.1@2
**Verified by:** Test: `game/tests/verdict.test.ts::the margin decides between the four answers` @1
**Criticality:** High
**Revision:** 1

#### Scenario: The margin crosses a limit
- **WHEN** the average is inside the wide range, and its margin for luck reaches outside
- **THEN** the answer is not enough evidence

### Requirement: Realism.4 Broken worlds are caught
The realism tests SHALL tell each of the 6 worlds that are broken on purpose from the working world.

**Rationale:** It shows that a system matters, and that the tests would notice if it stopped working.
**Traces to:** Realism@1; Realism.2@1
**Verified by:** Planned: Test: `game/tests/broken.test.ts::each broken world is told from the working one`
**Criticality:** High
**Revision:** 2

#### Scenario: One system is switched off
- **WHEN** a world runs without growth, without luck in bouts, without retirement, without promotion to yokozuna, without absences, or with twice the recruits
- **THEN** a named fact moves the expected way by more than its margin for luck

### Requirement: Realism.6 Start-up years are left out
The world report SHALL leave out the first 40 years of a generated world.

**Rationale:** An invented start needs time to settle into careers that grew by themselves.
**Traces to:** Realism@1; Realism.1@2
**Verified by:** Test: `game/tests/report.test.ts::the first forty years are left out` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: A long run
- **WHEN** a world runs for 140 years
- **THEN** the report covers the last 100 years
