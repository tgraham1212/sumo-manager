# Proposal

Ticket: #62

## Why

Nobody in the world of piece 1 is ever hurt. That alone keeps some facts wrong: too few wrestlers gain a salary, and a losing yokozuna fights on to a losing record. The owner decided (#36) that piece 2 adds absences first and then tunes the world, because tuning before absences would have to be done twice.

## What Changes

- Wrestlers drop out, miss whole tournaments, come back weaker for a while, and sometimes never return, at the rates counted from real sumo in #31.
- A yokozuna who cannot contend, and an ozeki heading for a losing record, may withdraw, as decided in #36.
- An opponent left without a bout wins by default, and the cards stay even.
- The diary gives each absence and its cause.
- The world report covers missed days, shows what changed since the last version, and marks each fact as one we tune to or one we only judge by.
- The world is tuned until its must-pass facts are inside their limits.

**Not included:** body areas, kinds of injury, treatment, hiding an injury, injuries in training or on tour, and anything a master or player decides about them (later, with training); extra effort on 7 wins and 7 losses, which belongs to the Big Matches trait (piece 5); stables that open or close (piece 4).

## For the owner's separate approval

**High criticality requirement changed:**

- **Realism.4** Broken worlds are caught: a sixth broken world, without absences.

**A change to a decided rule: the ozeki table (#26).** With 2 or fewer ozeki in place, all 21 real runs of 32 wins or more as sekiwake or komusubi since 1960 led to promotion. The table gives 50% at 32 wins and 80% at 33. The plan raises those chances, as shown in design.md. The odds for runs that started lower stay.

**Finishing with one fact short.** In every trial, the number of ozeki at once stayed near its lower limit of 2.4, between 2.0 and 2.4. If honest tuning cannot bring it inside, piece 2 finishes with that fact shown as failing and the reason written down, as #25 allows. Its range does not change, and a new ticket keeps looking for the cause.

**Three new limits,** proposed here from the counts behind #31:

- **Back from an absence (Injuries.5):** 1 to 5 percentage points fewer wins in the first 2 tournaments. The real figure is about 3.
- **Often hurt (Injuries.6):** wrestlers with 4 or more earlier absences miss bouts at least 2 times as often as those with none. In real sumo it is 3 to 5 times.
- **Ozeki who are not in danger (Injuries.8):** 50% to 75% of their losing records include missed days. The real figure is 62%.

## Capabilities

### New Capabilities
- `injuries`: who misses bouts, for how long, and what it costs

### Modified Capabilities
- `needs`: the top-level need Injuries is added
- `realism`: the report, the broken worlds, and what counts as a tuned world
- `careers`: a yokozuna who misses a whole tournament through injury
- `stories`: absences in the diary

## Impact

- New: `game/src/injuries/`
- Changed: `game/src/opponents/`, `careers/`, `realism/`, `stories/` and `world/`, `game/settings.json`, `game/tools/`, `docs/calculations.md` and `docs/world.md`
- The same seed gives a different world after this. The recorded fingerprint changes with it.
- Builds on the requirements that the pull request "Close out piece 1" records.
