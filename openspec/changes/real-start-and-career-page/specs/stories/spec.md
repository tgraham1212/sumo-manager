# Spec Delta

## ADDED Requirements

### Requirement: Stories.5 The career page
The game SHALL write a page for a wrestler with the career in sentences, each rank, each turn with its causes, and each result.

**Rationale:** #36 asks for a career page the owner enjoys reading. It is the first page about a person, not about numbers.
**Traces to:** Stories@1; Stories.1@1; Stories.2@1
**Verified by:** Planned: Test: `game/tests/career-page.test.ts::the page holds the whole career`
**Criticality:** Medium
**Revision:** 1

#### Scenario: Thirty tournaments
- **WHEN** a wrestler has fought 30 tournaments and the diary has 12 entries
- **THEN** the page shows 30 results, a line through 30 ranks and 12 turns, and says nothing about hidden numbers

### Requirement: Stories.6 Where the game begins
The page of a real wrestler SHALL show which results are real and which the game made.

**Traces to:** Stories@1; Stories.5@1; Start.4@1
**Verified by:** Planned: Test: `game/tests/career-page.test.ts::real and made-up results are told apart`
**Criticality:** Medium
**Revision:** 1

#### Scenario: A career across the start
- **WHEN** a wrestler has 20 real tournaments and 15 in the game
- **THEN** the line of ranks, the table and the sentences each show where January 2027 falls

### Requirement: Stories.7 The real past in the diary
A real world SHALL begin the diary of each real wrestler with the turns of the real career and what caused them.

**Rationale:** Later turns refer back to earlier ones. Causes that the results do not show, such as why someone was absent, are written as unknown and never guessed.
**Traces to:** Stories@1; Stories.1@1; Start.2@1
**Verified by:** Planned: Test: `game/tests/real-start.test.ts::the real career is in the diary`
**Criticality:** Medium
**Revision:** 1

#### Scenario: Promotion before the start
- **WHEN** a real wrestler became ozeki in 2024 after 33 wins in 3 tournaments
- **THEN** the diary holds the promotion with its date, the age and the 33 wins

#### Scenario: An absence without a known reason
- **WHEN** a real wrestler missed 15 days in 2025
- **THEN** the entry says that the reason is not in the record

### Requirement: Stories.8 The source is named
Each page that shows real results SHALL name Sumo-API as their source.

**Rationale:** Its terms allow use in games with a visible credit: https://www.sumo-api.com
**Traces to:** Stories@1; Stories.5@1
**Verified by:** Planned: Test: `game/tests/career-page.test.ts::the source is named where real results are shown`
**Criticality:** Medium
**Revision:** 1

#### Scenario: Two worlds
- **WHEN** a page is written for a real wrestler and another for a wrestler of a generated world
- **THEN** the first names the source and the second does not

### Requirement: Stories.9 Ten different careers
The game SHALL pick 10 careers of 10 different kinds from a world for the owner to read.

**Rationale:** Picking only great careers would hide dull ones. The kinds are listed in the design.
**Traces to:** Stories@1; Stories.3@1
**Verified by:** Planned: Test: `game/tests/career-page.test.ts::ten careers of ten kinds are picked`
**Criticality:** Medium
**Revision:** 1

#### Scenario: Someone ordinary
- **WHEN** 10 careers are picked from a world of 30 years
- **THEN** 1 of them never earned a salary and 1 was drawn by lot

### Requirement: Stories.10 Worth reading
At least 7 of the 10 careers that the game picks SHALL be ones that the owner enjoyed reading.

**Rationale:** Only a reader can judge a story. #36 makes this the test of the career page.
**Traces to:** Stories@1; Stories.9@1
**Verified by:** Planned: Demonstration: "Ten careers"
**Criticality:** Medium
**Revision:** 1

#### Scenario: The owner reads
- **WHEN** the owner has read the 10 careers of 1 real world
- **THEN** the owner says for each whether it was a pleasure to read, and what was missing or repeated
