# Spec Delta

## Purpose

Starts a world from real sumo: who is there, what they have done, and what must be estimated because nobody can see it.

## ADDED Requirements

### Requirement: Start.1 Everyone on the real list
A real world SHALL start with each wrestler on the real ranking list, at the true rank, age and stable.

**Traces to:** Start@1
**Verified by:** Test: `game/tests/real-start.test.ts::everyone in the file is in the world` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: January 2027
- **WHEN** a world starts from the file of January 2027
- **THEN** its list has the same names in the same places as the real list, and its 45 stables have their real wrestlers

### Requirement: Start.2 True records
A real world SHALL hold the true result of each tournament that its wrestlers fought before it starts.

**Rationale:** "A real world starts from true career records" (#24).
**Traces to:** Start@1; Stories.2@1
**Verified by:** Test: `game/tests/real-start.test.ts::every result in the file is in the world` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: A long career
- **WHEN** a wrestler has been on 60 ranking lists
- **THEN** the world holds 60 results with rank, wins, losses and absences

#### Scenario: A tournament that was not held
- **WHEN** a career spans March 2011 or May 2020, when no tournament was held
- **THEN** it has no result for that month, and nothing counts it as an absence

### Requirement: Start.3 All real or all generated
The game SHALL fill the first ranking list of a world with only real or only generated wrestlers.

**Rationale:** Nobody is swapped partway, and shared copies hold no real people (#24).
**Traces to:** Start@1; World.7@2
**Verified by:** Test: `game/tests/real-start.test.ts::a first list is all real or all generated` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: Later recruits
- **WHEN** a real world has run for 5 years
- **THEN** everyone who joined after its start is generated

### Requirement: Start.4 Marked as real or generated
The world SHALL mark each wrestler and each stable as 1 of 2 kinds: real or generated.

**Rationale:** Anything the game makes up about a real person must be easy to tell from fact.
**Traces to:** Start@1; Start.3@1
**Verified by:** Test: `game/tests/real-start.test.ts::everyone is marked as real or generated` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: A generated recruit in a real stable
- **WHEN** a generated recruit joins a real stable
- **THEN** the recruit is marked as generated and the stable as real

### Requirement: Start.5 Levels from results
The game SHALL estimate the level of real wrestlers with an average miss of 8 points or less.

**Rationale:** Levels come from results against known opponents (#40). Real levels are unknown, so the test hides those of generated worlds. A trial missed by 6.7 points, and the place on the list alone by 10.9.
**Traces to:** Start@1; Bouts@1
**Verified by:** Planned: Test: `game/tests/estimate.test.ts::hidden levels are found from results`
**Criticality:** Medium
**Revision:** 1

#### Scenario: Where the truth is known
- **WHEN** the last 2 years of 4 generated worlds are read as if they were real
- **THEN** the average miss is 8 points or less, and in each division the estimates are too high or too low by 4 points or less

### Requirement: Start.6 What the record leaves open
Each new real world SHALL draw the hidden numbers of its real wrestlers again, within the uncertainty of their record.

**Rationale:** Two games then differ, and nobody can look up a real wrestler's future (#30).
**Traces to:** Start@1; Start.5@1
**Verified by:** Planned: Test: `game/tests/estimate.test.ts::the estimate knows how unsure it is`, `::two seeds draw different hidden numbers`
**Criticality:** Medium
**Revision:** 1

#### Scenario: Two games
- **WHEN** 2 worlds start from the same file with different seeds
- **THEN** their real results are the same and their hidden levels differ

#### Scenario: Honest uncertainty
- **WHEN** levels are estimated in 4 generated worlds
- **THEN** 55% to 75% of the true levels lie within 1 spread of the estimate

### Requirement: Start.7 The situation on the first day
A real world SHALL start each wrestler in the situation that the real record leaves them in.

**Rationale:** The owner's example was an ozeki in danger (#36).
**Traces to:** Start@1; Ranking@1; Careers.6@2
**Verified by:** Test: `game/tests/real-start.test.ts::everyone starts in their real situation`, `::an ozeki in danger can lose the rank`, `::absences put a yokozuna under pressure` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: An ozeki in danger
- **WHEN** an ozeki had a losing record in November 2026
- **THEN** a second losing record in January 2027 costs the rank

#### Scenario: A yokozuna under pressure
- **WHEN** a yokozuna missed most of the last 3 real tournaments
- **THEN** the pressure to retire starts where the rules of Careers.6 put it after those 3

### Requirement: Start.8 A wrong file is refused
The game SHALL refuse a start file with a missing, impossible or contradictory entry, and name the entry.

**Rationale:** A small fault in the data would otherwise become a strange career many years later.
**Traces to:** Start@1; Realism.5@1
**Verified by:** Test: `game/tests/start-file.test.ts::each kind of wrong entry is refused by name` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: Two on one place
- **WHEN** 2 wrestlers hold the same rank on the same side
- **THEN** no world is made, and the message names the 2 wrestlers and the rank

### Requirement: Start.9 One scale for real and generated wrestlers
The levels that the settings give for each part of the ranking list SHALL be within 4 points of those in a settled world.

**Rationale:** The estimate leans on this scale. With the scale of the invented start, a trial set the lower divisions 5 to 11 points too high. Tuning the game later can move it unnoticed.
**Traces to:** Start@1; Start.5@1; World.8@1
**Verified by:** Planned: Test: `game/tests/estimate.test.ts::the scale matches a settled world`
**Criticality:** Medium
**Revision:** 1

#### Scenario: After tuning
- **WHEN** a setting for growth changes and lifts the third division by 6 points
- **THEN** the test fails and prints the new scale

### Requirement: Start.10 The real file is complete
The start file of January 2027 SHALL hold each wrestler on that ranking list, with 0 of their results missing.

**Rationale:** Tests on GitHub use an invented file, because the real one never leaves the owner's PC. So the real one is checked there.
**Traces to:** Start@1; Start.1@1; Start.2@1
**Verified by:** Demonstration: "Real start" @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: Built from the saved lists
- **WHEN** the file is built from the saved ranking lists on the owner's PC
- **THEN** each of the 588 wrestlers has a result for every held tournament from the first ranking list to November 2026, or a stated reason, such as a drop off the list
