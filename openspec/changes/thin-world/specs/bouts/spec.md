# Spec Delta

## Purpose

Decides who wins each bout. In this version it uses the odds between 2 wrestlers, and later the bout is played move by move.

## ADDED Requirements

### Requirement: Bouts.1 What a gap in level means
The bout odds SHALL give a wrestler whose level is 20 points higher a chance of 72% to 74% to win.

**Rationale:** This fixes the meaning of the hidden scale from 1 to 250, so that eras and divisions can be compared.
**Traces to:** Bouts@1
**Verified by:** Planned: Test: `game/tests/bout.test.ts::twenty points win 73 percent at every level`
**Criticality:** Medium
**Revision:** 1

#### Scenario: At the top and the bottom
- **WHEN** wrestlers at 180 and 160 points meet many times, and so do wrestlers at 60 and 40 points
- **THEN** the stronger one wins 72% to 74% of the bouts in both cases

### Requirement: Bouts.2 Form has a limit
The bout odds SHALL limit the effect of a wrestler's form to 7 percentage points.

**Rationale:** Form takes the place of luck, and does not add to it.
**Traces to:** Bouts@1
**Verified by:** Planned: Test: `game/tests/bout.test.ts::form moves a bout by seven points at most`
**Criticality:** Medium
**Revision:** 1

#### Scenario: The worst form
- **WHEN** 2 equal wrestlers meet, and 1 of them is in the worst possible form
- **THEN** that wrestler's chance to win is 43% or more
