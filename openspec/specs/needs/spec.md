# needs Specification

## Purpose
States the top-level needs of the project. Every other requirement traces to one of them, directly or through its parents.

## Requirements

### Requirement: Project A project the owner can trust and trace
The project SHALL give the owner control over every change from request to merge.

**Rationale:** Agents do much of the work, and the repository is public.
**Verified by:** Children
**Criticality:** High
**Revision:** 1

#### Scenario: A change is requested
- **WHEN** the owner asks for a change
- **THEN** it has a ticket, passes the checks, and reaches `main` only when the owner merges it

### Requirement: World A world that runs by itself
The game SHALL run a world of professional sumo for 100 years or more without a player.

**Rationale:** The owner wants a world that lives on its own, which a player later joins.
**Verified by:** Children
**Criticality:** Medium
**Revision:** 1

#### Scenario: Nobody plays
- **WHEN** a world is left to run for 100 years
- **THEN** it reaches the last tournament with full divisions and working stables

### Requirement: Bouts Believable bouts
The game SHALL decide each bout from the abilities of the 2 wrestlers and a measured amount of luck.

**Rationale:** A manager's choices matter only if ability decides results, and upsets are part of sumo.
**Verified by:** Children
**Criticality:** Medium
**Revision:** 1

#### Scenario: A favorite
- **WHEN** a much stronger wrestler meets a much weaker one 100 times
- **THEN** the stronger one wins most of the bouts and loses some

### Requirement: Opponents Opponents chosen as in real sumo
The game SHALL choose opponents the way real judges do.

**Rationale:** Who meets whom decides titles and promotions.
**Verified by:** Children
**Criticality:** Medium
**Revision:** 1

#### Scenario: The last days
- **WHEN** 2 wrestlers of the top division share the lead late in a tournament
- **THEN** the judges bring them together if the rules allow it

### Requirement: Ranking A believable ranking list
The game SHALL turn the results of each tournament into the next ranking list the way the real committee does.

**Rationale:** Rank decides pay, opponents and status.
**Verified by:** Children
**Criticality:** Medium
**Revision:** 1

#### Scenario: A good tournament
- **WHEN** a wrestler has more wins than losses
- **THEN** the wrestler's place on the next list is the same or better

### Requirement: Careers Believable careers
The game SHALL give each wrestler a career that begins, grows, fades and ends as real careers do.

**Rationale:** Following people for years is the heart of the game.
**Verified by:** Children
**Criticality:** Medium
**Revision:** 1

#### Scenario: A long career
- **WHEN** a recruit joins at 15 years old and stays for 20 years
- **THEN** the career shows a rise, a peak and a decline

### Requirement: Stories Careers worth reading
The game SHALL remember what happened to each wrestler and why.

**Rationale:** Stories of individual wrestlers are the owner's second goal. A cause that was not recorded cannot be added later.
**Verified by:** Children
**Criticality:** Medium
**Revision:** 1

#### Scenario: Looking back
- **WHEN** a wrestler retired 50 years ago
- **THEN** the career can still be read, with the reason for each turn

### Requirement: Realism A world checked against real sumo
The game SHALL show how close its world is to real sumo.

**Rationale:** Realism is the owner's first goal, and code or averages alone cannot show it to the owner.
**Verified by:** Children
**Criticality:** Medium
**Revision:** 1

#### Scenario: After a long run
- **WHEN** a set of worlds has finished
- **THEN** a report compares them with real sumo in numbers the owner can read

### Requirement: Injuries Injuries that cost bouts
The game SHALL make wrestlers miss bouts as often and for as long as in real sumo.

**Rationale:** Absences decide ranks, salaries and the end of many careers.
**Verified by:** Children
**Criticality:** Medium
**Revision:** 1

#### Scenario: A year of tournaments
- **WHEN** a world has run for a year
- **THEN** some wrestlers have dropped out, some have missed whole tournaments, and most of them have come back
