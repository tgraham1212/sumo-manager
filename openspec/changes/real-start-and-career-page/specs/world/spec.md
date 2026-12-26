# Spec Delta

## MODIFIED Requirements

### Requirement: World.1 Same seed, same world
The simulation SHALL produce an identical world each time it runs with the same start, seed, settings and version.

**Rationale:** A problem can be replayed exactly, and a change can be compared with the version before it. The start is generated, or a file.
**Traces to:** World@1
**Verified by:** Test: `game/tests/repeat.test.ts::the same seed gives the same world`, `::another seed gives another world`, `::the same start file gives the same world` @2
**Criticality:** High
**Revision:** 2

#### Scenario: Run twice
- **WHEN** 2 runs of 10 years use seed 7 and the same settings
- **THEN** every wrestler, result, ranking list and diary entry is the same

#### Scenario: Run twice from a file
- **WHEN** 2 runs of 5 years use the same start file, seed 7 and the same settings
- **THEN** every wrestler, result, ranking list and diary entry is the same

### Requirement: World.2 The same on Windows and Linux
The simulation SHALL give the same world on Windows and on Linux.

**Rationale:** The owner's PC runs Windows, and GitHub's checks run Linux. Computers may differ in the last digit of some built-in maths.
**Traces to:** World@1; World.1@2
**Verified by:** Test: `game/tests/repeat.test.ts::a world matches its recorded fingerprint`, `::only our own maths is used` @1
**Criticality:** High
**Revision:** 1

#### Scenario: Checked in both places
- **WHEN** the same version and seed run on the owner's PC and on GitHub
- **THEN** both give the fingerprint recorded in the repository

### Requirement: World.3 Separate luck for each system
The simulation SHALL give each system its own source of luck.

**Rationale:** With shared luck, adding one news item would change every later bout.
**Traces to:** World@1; World.1@2
**Verified by:** Test: `game/tests/luck.test.ts::an extra draw in one system leaves the others alone` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: One system draws more
- **WHEN** the diary system draws 1 extra number before the first tournament
- **THEN** every bout of that tournament is unchanged

### Requirement: World.7 An invented start
The simulation SHALL start each generated world with 45 stables and 560 to 640 generated wrestlers.

**Rationale:** Shared copies of the game hold only generated worlds (#24). Tests can use them on GitHub, because no real person is in them.
**Traces to:** World@1
**Verified by:** Test: `game/tests/start.test.ts::a new world has its stables and wrestlers` @2
**Criticality:** Medium
**Revision:** 2

#### Scenario: A new world
- **WHEN** a generated world is made with seed 1
- **THEN** it has 45 stables, each with a master and 1 or more wrestlers
