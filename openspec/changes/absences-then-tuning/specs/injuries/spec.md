# Spec Delta

## Purpose

Decides who misses bouts, for how long, and what an absence costs a wrestler.

## ADDED Requirements

### Requirement: Injuries.1 Dropping out
Wrestlers below ozeki SHALL drop out 0.3 to 0.5 times in 100 bouts, in each of the top 5 divisions.

**Rationale:** It was 0.34 to 0.46 in real sumo, much the same in each division. The risk belongs to the bout, so those with 15 bouts drop out about twice as often in a tournament as those with 7.
**Traces to:** Injuries@1
**Verified by:** Planned: Test: `game/tests/injuries.test.ts::wrestlers drop out at the real rate`
**Criticality:** Medium
**Revision:** 1

#### Scenario: After a loss
- **WHEN** the drop-outs of many years are counted
- **THEN** 80% to 90% of them follow a lost bout

### Requirement: Injuries.2 One loss by default
A wrestler who drops out with bouts still to come SHALL lose 1 bout by default.

**Rationale:** The next card is already out. After it, the wrestler is left off the card and the days count as absences (#27).
**Traces to:** Injuries@1; Opponents@1
**Verified by:** Planned: Test: `game/tests/absences.test.ts::dropping out costs one bout by default`, `::nobody waits for an opponent who is absent`
**Criticality:** Medium
**Revision:** 1

#### Scenario: Hurt on day 5
- **WHEN** a top-division wrestler drops out after day 5 and does not return
- **THEN** the opponent on day 6 wins by default, and days 7 to 15 are 9 absences

#### Scenario: Out before it begins
- **WHEN** a wrestler withdraws before the first cards are made
- **THEN** the tournament is 0 wins, 0 losses and 15 absences

### Requirement: Injuries.3 Back in the same tournament
The share of drop-outs below ozeki who return in the same tournament SHALL be 20% to 29%.

**Rationale:** It was 24% in real sumo, mostly after 3 or 4 missed days. Yokozuna and ozeki almost never do.
**Traces to:** Injuries@1; Injuries.1@1
**Verified by:** Planned: Test: `game/tests/injuries.test.ts::about one in four returns in the same tournament`
**Criticality:** Medium
**Revision:** 1

#### Scenario: Four days out
- **WHEN** a wrestler loses by default on day 5 and is fit again on day 8
- **THEN** the wrestler is on the card for day 8, and days 6 and 7 are absences

### Requirement: Injuries.4 Never fighting again
The share of absences after which the wrestler never fights again SHALL be 5% to 11%.

**Rationale:** It was 8% in real sumo: about 3% up to the age of 30, and about half above 36.
**Traces to:** Injuries@1; Careers.4@1
**Verified by:** Planned: Test: `game/tests/injuries.test.ts::some never fight again, and most of them are older`
**Criticality:** Medium
**Revision:** 1

#### Scenario: Two ages
- **WHEN** the absences of wrestlers under 30 years are compared with those of wrestlers over 36 years
- **THEN** the older ones end in retirement at least 5 times as often

### Requirement: Injuries.5 Weaker for a while
A wrestler back from an absence SHALL win 1 to 5 percentage points fewer bouts in the first 2 tournaments.

**Rationale:** It was about 3 in real sumo, and too small to measure after a year.
**Traces to:** Injuries@1; Bouts@1
**Verified by:** Planned: Test: `game/tests/injuries.test.ts::a wrestler is weaker after an absence, and recovers in a year`
**Criticality:** Medium
**Revision:** 1

#### Scenario: A year later
- **WHEN** a wrestler has fought 6 full tournaments since the absence
- **THEN** less than 1 percentage point of the loss remains

### Requirement: Injuries.6 Some are hurt more often
Wrestlers with 4 or more earlier absences SHALL miss bouts at least 2 times as often as wrestlers with 0 earlier absences.

**Rationale:** Earlier absences predict the next one better than age or weight. In real sumo it was 15% to 20% of tournaments against 4%.
**Traces to:** Injuries@1; Injuries.1@1
**Verified by:** Planned: Test: `game/tests/injuries.test.ts::those often absent before are absent more often`
**Criticality:** Low
**Revision:** 1

#### Scenario: Two histories
- **WHEN** the salaried wrestlers of many years are grouped by their earlier absences
- **THEN** the share who miss bouts rises from the group with 0 to the group with 4 or more

### Requirement: Injuries.7 A yokozuna withdraws
A yokozuna SHALL miss 1 day or more in 20% to 40% of tournaments.

**Rationale:** It was 29% in real sumo. A yokozuna cannot lose the rank and is expected to contend, so one who cannot withdraws rather than finish with a losing record (#36).
**Traces to:** Injuries@1; Ranking.6@1
**Verified by:** Planned: Test: `game/tests/absences.test.ts::a yokozuna misses days as often as real ones`, `::a losing yokozuna withdraws`
**Criticality:** Medium
**Revision:** 1

#### Scenario: Losing early
- **WHEN** a yokozuna has more losses than wins after day 5
- **THEN** the yokozuna is more likely than not to withdraw before the last day

### Requirement: Injuries.8 An ozeki in danger fights on
An ozeki in danger who is not hurt SHALL fight on while a winning record is possible.

**Rationale:** A second losing record costs the rank. An ozeki who is not in danger has less to lose, and 62% of their losing records in real sumo included missed days (#36).
**Traces to:** Injuries@1; Ranking.5@1
**Verified by:** Planned: Test: `game/tests/absences.test.ts::an ozeki in danger fights on`, `::an ozeki who is safe often withdraws`
**Criticality:** Medium
**Revision:** 1

#### Scenario: In danger
- **WHEN** an ozeki in danger has 5 wins and 7 losses after day 12 and is not hurt
- **THEN** the ozeki fights on day 13

#### Scenario: Not in danger
- **WHEN** ozeki who are not in danger have losing records over many years
- **THEN** 50% to 75% of those records include missed days
