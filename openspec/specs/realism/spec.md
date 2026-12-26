# realism Specification

## Purpose
Compares simulated worlds with real sumo, and says when they are wrong.

## Requirements

### Requirement: Realism.1 The world report
The world report SHALL list the 17 must-pass facts with the real number, the accepted range and the number in the simulated worlds.

**Rationale:** The facts and ranges were agreed in ticket #25. This piece shows them, and the next one tunes the world to them.
**Traces to:** Realism@1
**Verified by:** Test: `game/tests/report.test.ts::all seventeen facts are listed`, `::a fact that is not simulated says so` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: Something is not simulated yet
- **WHEN** the report is written before absences exist
- **THEN** the fact about missed days is listed as not simulated yet

### Requirement: Realism.2 Four answers
The world report SHALL give each fact 1 of 4 answers: pass, warning, fail or not enough evidence.

**Rationale:** The answer depends on the average and on its margin for luck, as agreed in ticket #25. A wrong answer would let a wrong world through.
**Traces to:** Realism@1; Realism.1@1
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
The realism tests SHALL tell each of the 5 worlds that are broken on purpose from the working world.

**Rationale:** It shows that a system matters, and that the tests would notice if it stopped working.
**Traces to:** Realism@1; Realism.2@1
**Verified by:** Test: `game/tests/broken.test.ts::each broken world is told from the working one` @1
**Criticality:** High
**Revision:** 1

#### Scenario: One system is switched off
- **WHEN** a world runs without growth, without luck in bouts, without retirement, without promotion to yokozuna, or with twice the recruits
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
**Traces to:** Realism@1; Realism.1@1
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
