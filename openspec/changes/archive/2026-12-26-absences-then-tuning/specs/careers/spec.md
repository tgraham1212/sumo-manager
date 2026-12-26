# Spec Delta

## MODIFIED Requirements

### Requirement: Careers.6 Pressure on a yokozuna
The pressure on a yokozuna to retire SHALL rise after each tournament with fewer than 10 wins.

**Rationale:** It replaces demotion and has no upper limit. Personality decides how long a yokozuna holds out (#36).
**Traces to:** Careers@1; Careers.4@1; Ranking.6@1
**Verified by:** Test: `game/tests/yokozuna.test.ts::pressure rises until the yokozuna retires`, `::ten wins ease it and a title clears it`, `::a tournament missed through injury counts half` @2
**Criticality:** Medium
**Revision:** 2

#### Scenario: Never contending again
- **WHEN** a yokozuna never again wins 10 bouts in a tournament
- **THEN** the yokozuna retires in the end

#### Scenario: A title
- **WHEN** a yokozuna under pressure wins a title
- **THEN** the pressure returns to 0%

#### Scenario: A long recovery
- **WHEN** a yokozuna misses all 15 days of a tournament through injury
- **THEN** the pressure rises by half as much as after a losing record
