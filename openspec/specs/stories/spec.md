# stories Specification

## Purpose
Keeps a permanent diary for each wrestler, and tells careers from it.

## Requirements

### Requirement: Stories.1 A diary with causes
The world SHALL record each turn in a wrestler's career with 1 or more causes.

**Rationale:** A turn is joining, a new division, a salary won or lost, a new top rank, a title, danger, a drop or retirement.
**Traces to:** Stories@1
**Verified by:** Test: `game/tests/diary.test.ts::every turn has a cause`, `::a cause names something that happened`, `::no turn is left out` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: A lost salary
- **WHEN** a wrestler drops out of the second division
- **THEN** the entry gives the date, the record that caused it and the wrestler's age

### Requirement: Stories.2 Nothing is forgotten
The world SHALL keep each diary entry for as long as the world exists.

**Traces to:** Stories@1
**Verified by:** Test: `game/tests/report.test.ts::a career can still be read a century later` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: A century later
- **WHEN** a wrestler joined in the first year of a world that has run for 100 years
- **THEN** the wrestler's first and last entries are still there

### Requirement: Stories.3 Three careers in the report
The world report SHALL tell the careers of 3 wrestlers in sentences.

**Rationale:** The owner can judge the stories from the first piece on, long before there is a screen.
**Traces to:** Stories@1; Realism.1@1
**Verified by:** Test: `game/tests/report.test.ts::three careers are told` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: Different kinds of career
- **WHEN** a report is written
- **THEN** it tells the career with the most titles, 1 of middling success and 1 that surprised
