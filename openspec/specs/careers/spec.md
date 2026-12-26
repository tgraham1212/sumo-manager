# careers Specification

## Purpose
Brings recruits into the world, and decides how wrestlers grow, fade and retire.

## Requirements

### Requirement: Careers.1 New recruits
The world SHALL gain 58 to 64 recruits a year on average.

**Rationale:** About 61 a year join today. They arrive ready-made, with an age, a level and a short invented past, until amateurs are simulated.
**Traces to:** Careers@1; Realism@1
**Verified by:** Test: `game/tests/recruits.test.ts::about sixty-one join each year`, `::a recruit has a past` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: Twenty years
- **WHEN** a world runs for 20 years
- **THEN** 1160 to 1280 recruits have joined

### Requirement: Careers.2 Choosing a stable
Each recruit SHALL join 1 of the stables that made an offer.

**Rationale:** Masters choose whom to pursue, and recruits choose among them. Stables with a better name attract more.
**Traces to:** Careers@1; World.9@1
**Verified by:** Test: `game/tests/recruits.test.ts::a recruit joins a stable that made an offer` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: Three offers
- **WHEN** 3 masters make an offer to the same recruit
- **THEN** the recruit joins 1 of the 3, and the diary says why

### Requirement: Careers.3 Growing and fading
The level of an average wrestler SHALL rise by 7-10 points a year at the age of 16 to 17 years, and by 2-4 points a year at the age of 22 to 24 years.

**Rationale:** Counted from real results. Wrestlers level off at 25 to 28 years and slip from 29.
**Traces to:** Careers@1
**Verified by:** Test: `game/tests/growth.test.ts::average growth follows age`, `::timing differs between wrestlers` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: After the peak
- **WHEN** the average of all wrestlers aged 30 to 35 years is followed for a year
- **THEN** it falls

#### Scenario: A late bloomer
- **WHEN** a wrestler's growth runs 3 years late
- **THEN** the wrestler peaks later than an average wrestler of the same age

### Requirement: Careers.4 Leaving sumo
The share of wrestlers who leave in a year SHALL be 10% to 13% on average.

**Rationale:** It was 10.5% to 12.6% in real sumo from 2004 to 2026.
**Traces to:** Careers@1; Realism@1
**Verified by:** Test: `game/tests/leaving.test.ts::about one in nine leaves each year` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: Each one has a reason
- **WHEN** a wrestler leaves
- **THEN** the diary gives the reason, such as age, a lost salary or never settling in

### Requirement: Careers.5 Losing a salary late
The share of wrestlers aged 33 years or older who retire within a year of losing their salary SHALL be 65% to 85%.

**Rationale:** About 75% did in real sumo, against about 10% of those under 25 years.
**Traces to:** Careers@1; Careers.4@1
**Verified by:** Test: `game/tests/leaving.test.ts::older wrestlers rarely stay after losing a salary` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: Two ages
- **WHEN** wrestlers aged 24 and 34 years lose their salary
- **THEN** the older one is much more likely to retire within a year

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

### Requirement: Careers.7 Special entry
A recruit who qualifies for special entry SHALL start in an extra place at the bottom of the third or fourth division.

**Rationale:** It lets the best amateurs reach a salary within a year or two, as they do in real sumo.
**Traces to:** Careers@1; Careers.1@1; Ranking@1
**Verified by:** Test: `game/tests/recruits.test.ts::a qualified recruit starts higher` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: A student champion
- **WHEN** a recruit's past holds a result that the rules of September 2023 accept
- **THEN** the recruit starts level with makushita 60 or sandanme 80, and takes no other wrestler's place
