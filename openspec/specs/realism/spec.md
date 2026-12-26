# realism Specification

## Purpose
Compares simulated worlds with real sumo, and says when they are wrong.

## Requirements

### Requirement: Realism.1 The world report
The world report SHALL list the 17 must-pass facts with the real number, the accepted range, the number in the simulated worlds and its change since the last version.

**Rationale:** Ticket #25 agreed the facts, the ranges and this comparison.
**Traces to:** Realism@1
**Verified by:** Test: `game/tests/report.test.ts::all seventeen facts are listed`, `::a fact that is not simulated says so`, `::the change since the last version is shown` @2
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

### Requirement: Realism.3 No drift over a century
The average level of the top division SHALL change by 3 points or less from its 11-30 year average to its 81-100 year average, over 8 or more worlds.

**Rationale:** Years are counted after the start-up years. Eras may differ, but sumo must not keep getting stronger or weaker. In a rough model, luck alone moved one world by about 3 points.
**Traces to:** Realism@1; World@1
**Verified by:** Demonstration: "Century run" @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: Eight centuries
- **WHEN** 8 worlds run for 100 years after their start-up years
- **THEN** the average change is 3 points or less, and the worlds hold 500 to 800 wrestlers on average

### Requirement: Realism.4 Broken worlds are caught
The realism tests SHALL tell each of the 6 worlds that are broken on purpose from the working world.

**Rationale:** It shows that a system matters, and that the tests would notice if it stopped working.
**Traces to:** Realism@1; Realism.2@1
**Verified by:** Test: `game/tests/broken.test.ts::each broken world is told from the working one` @2
**Criticality:** High
**Revision:** 2

#### Scenario: One system is switched off
- **WHEN** a world runs without growth, without luck in bouts, without retirement, without promotion to yokozuna, without absences, or with twice the recruits
- **THEN** a named fact moves the expected way by more than its margin for luck

### Requirement: Realism.5 Impossible worlds stop
The simulation SHALL stop at the first broken rule of sumo, impossible number or diary entry without a cause.

**Rationale:** These are faults, and never a matter of tuning.
**Traces to:** Realism@1; Stories.1@1
**Verified by:** Test: `game/tests/guard.test.ts::an impossible world stops with its seed and date`, `::a run stops at an impossible world, and says where` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: A fault in the rules
- **WHEN** 2 stablemates are paired outside a playoff
- **THEN** the run stops and names the seed, the date and the 2 wrestlers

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

### Requirement: Realism.7 A world on every change
GitHub's checks SHALL run 1 world of 10 years for each pull request.

**Traces to:** Realism@1; Project@1
**Verified by:** Inspection: "World on every change" @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: A pull request opens
- **WHEN** a pull request changes the game
- **THEN** its checks run the world, and fail if it stops

### Requirement: Realism.8 A tuned world
The simulated worlds SHALL have 0 must-pass facts that fail or lack enough evidence without a reason the owner has accepted.

**Rationale:** The owner decides when a version is good enough. A failed fact may stay, but never unnoticed (#25).
**Traces to:** Realism@1; Realism.2@1
**Verified by:** Demonstration: "Tuned world" @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: New seeds
- **WHEN** 20 worlds run for 140 years from seeds that no tuning has used
- **THEN** each simulated must-pass fact passes or gives a warning, or has a written reason that the owner has accepted

### Requirement: Realism.9 Tuned to or judged by
The world report SHALL mark each must-pass fact as 1 of 2 kinds: tuned to, or judged by.

**Rationale:** A fact we tune to will come right by itself. Only the others show whether the world is right for the right reasons (#25).
**Traces to:** Realism@1; Realism.1@2
**Verified by:** Test: `game/tests/report.test.ts::each fact is tuned to or judged by` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: Reading the report
- **WHEN** the owner reads a report
- **THEN** each of the 17 facts carries its mark
