# Spec Delta

## Purpose

Runs the simulated world of professional sumo: time, luck, settings, and the choices of its stable masters.

## ADDED Requirements

### Requirement: World.1 Same seed, same world
The simulation SHALL produce an identical world each time it runs with the same seed, settings and version.

**Rationale:** A problem can be replayed exactly, and a change can be compared with the version before it.
**Traces to:** World@1
**Verified by:** Planned: Test: `game/tests/repeat.test.ts::the same seed gives the same world`, `::another seed gives another world`
**Criticality:** High
**Revision:** 1

#### Scenario: Run twice
- **WHEN** 2 runs of 10 years use seed 7 and the same settings
- **THEN** every wrestler, result, ranking list and diary entry is the same

### Requirement: World.2 The same on Windows and Linux
The simulation SHALL give the same world on Windows and on Linux.

**Rationale:** The owner's PC runs Windows, and GitHub's checks run Linux. Computers may differ in the last digit of some built-in maths.
**Traces to:** World@1; World.1@1
**Verified by:** Planned: Test: `game/tests/repeat.test.ts::a world matches its recorded fingerprint`, `::only our own maths is used`
**Criticality:** High
**Revision:** 1

#### Scenario: Checked in both places
- **WHEN** the same version and seed run on the owner's PC and on GitHub
- **THEN** both give the fingerprint recorded in the repository

### Requirement: World.3 Separate luck for each system
The simulation SHALL give each system its own source of luck.

**Rationale:** With shared luck, adding one news item would change every later bout.
**Traces to:** World@1; World.1@1
**Verified by:** Planned: Test: `game/tests/luck.test.ts::an extra draw in one system leaves the others alone`
**Criticality:** Medium
**Revision:** 1

#### Scenario: One system draws more
- **WHEN** the diary system draws 1 extra number before the first tournament
- **THEN** every bout of that tournament is unchanged

### Requirement: World.4 The tournament year
The simulation SHALL hold 6 tournaments of 15 days in each year, starting on the second Sunday of each odd month.

**Traces to:** World@1
**Verified by:** Planned: Test: `game/tests/calendar.test.ts::six tournaments start on second Sundays`
**Criticality:** Medium
**Revision:** 1

#### Scenario: January 2027
- **WHEN** the year 2027 is simulated
- **THEN** its first tournament starts on January 10 and ends on January 24

### Requirement: World.5 No screens needed
The simulation SHALL run from start to finish without a screen, a network connection or a player.

**Rationale:** The screens can then be replaced without touching the simulation.
**Traces to:** World@1
**Verified by:** Planned: Test: `game/tests/separate.test.ts::the simulation uses nothing outside itself`
**Criticality:** Medium
**Revision:** 1

#### Scenario: Run alone
- **WHEN** the simulation is started as its own program
- **THEN** it finishes and writes its report

### Requirement: World.6 Short test runs
The simulation SHALL take 3 s or less for each simulated year on the owner's PC.

**Rationale:** Tests need hundreds of long worlds. The owner's limit for play stays 30 s a year.
**Traces to:** World@1
**Verified by:** Planned: Test: `game/tests/speed.test.ts::ten years take thirty seconds at most`
**Criticality:** Medium
**Revision:** 1

#### Scenario: Ten years
- **WHEN** a world runs for 10 years
- **THEN** it finishes in 30 s or less

### Requirement: World.7 An invented start
The simulation SHALL start each world with 45 stables and 560 to 640 generated wrestlers.

**Rationale:** No real names or data are needed yet, so none can reach this public repository.
**Traces to:** World@1
**Verified by:** Planned: Test: `game/tests/start.test.ts::a new world has its stables and wrestlers`
**Criticality:** Medium
**Revision:** 1

#### Scenario: A new world
- **WHEN** a world is made with seed 1
- **THEN** it has 45 stables, each with a master and 1 or more wrestlers

### Requirement: World.8 One settings file
The simulation SHALL read every tuned number from 1 settings file.

**Rationale:** Tuning then changes numbers in one place, and the owner can see each change.
**Traces to:** World@1
**Verified by:** Planned: Test: `game/tests/settings.test.ts::changing any setting changes the world`
**Criticality:** Medium
**Revision:** 1

#### Scenario: Every number matters
- **WHEN** each setting is changed in turn and a world is run
- **THEN** each of those worlds differs from the original

### Requirement: World.9 One list of options for every master
The simulation SHALL record each choice a master makes, with the options that were open.

**Rationale:** A player will later choose from the same list, and a world can be repeated from its choices.
**Traces to:** World@1; Stories@1
**Verified by:** Planned: Test: `game/tests/masters.test.ts::a choice is recorded with its options`
**Criticality:** Medium
**Revision:** 1

#### Scenario: Two good prospects
- **WHEN** a master may make an offer to 1 of 2 recruits
- **THEN** the record holds both options and the one chosen
