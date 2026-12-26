# Tasks

Each group is one ticket and one pull request. Every test should be written first and seen to fail. For groups 2 to 5, most were not: they were written beside the code, and then checked by putting faults into a copy of it. All requirements are new, so there are no children to review.

## 1. A base that repeats exactly

- [x] 1.1 Add `package.json`, `tsconfig.json` and the `game/` folder, with type checking and tests on GitHub, and add the commands to `AGENTS.md`. Verify: a type error, an `any` and a failing test each turn the checks red in a trial branch.
- [x] 1.2 Write the luck streams and our own maths, with Calc entries. Verify: World.3's test, and our maths agrees with known values to 12 digits.
- [x] 1.3 Read the settings file, and refuse a missing or unknown setting. Verify: tests for both.
- [x] 1.4 Build the calendar. Verify: World.4's test, and the announced dates for 2027.
- [x] 1.5 Refuse screens, network, clock and built-in maths in `game/src/`. Verify: tests for World.5 and World.2 fail when one is added.

## 2. A tournament

- [x] 2.1 Make 45 stables and their invented wrestlers. Verify: World.7's test.
- [x] 2.2 Decide bouts, with Calc 1 and 2. Verify: tests for Bouts.1 and Bouts.2.
- [x] 2.3 Pair each day in all six divisions, as in #27. Verify: tests for Opponents.1 and Opponents.2.
- [x] 2.4 Hold playoffs. Verify: Opponents.4's test covers each number tied from 2 to 9.
- [x] 2.5 Replay real tournaments on the owner's PC. Verify: Opponents.3's rates, recorded in the inspection checklist.

## 3. The ranking list

- [x] 3.1 Rank all six divisions, with Calc 5 and separate absences. Verify: tests for Ranking.1 and Ranking.7.
- [x] 3.2 Promote and drop at the top, with Calc 3 and 4. Verify: tests for Ranking.3 to Ranking.6.
- [x] 3.3 Replay the real lists on the owner's PC. Verify: Ranking.2's rates, recorded in the inspection checklist.

## 4. Careers

- [x] 4.1 Grow and fade wrestlers, with Calc 6. Verify: Careers.3's tests.
- [x] 4.2 Bring in recruits, special entry included, with Calc 9. Verify: tests for Careers.1 and Careers.7.
- [x] 4.3 Let masters make offers from one list of options, and recruits choose. Verify: tests for World.9 and Careers.2.
- [x] 4.4 Let wrestlers retire, with Calc 7 and 8. Verify: tests for Careers.4 to Careers.6.

## 5. The diary

- [x] 5.1 Record each turn with its causes, for good, and public comments about a yokozuna who is not contending. Verify: tests for Stories.1 and Stories.2.
- [x] 5.2 Stop at an impossible world. Verify: Realism.5's test covers a broken rule, an impossible number and a missing cause.
- [x] 5.3 Record the fingerprint, and test that every setting matters. Verify: tests for World.1, World.2 and World.8, on the owner's PC and on GitHub.

## 6. The report and the century

- [x] 6.1 Work out the 17 facts and their answers, with Calc 10. Verify: tests for Realism.1, Realism.2 and Realism.6.
- [x] 6.2 Tell three careers. Verify: Stories.3's test, and the owner reads them.
- [x] 6.3 Add the five broken worlds. Verify: Realism.4's test.
- [x] 6.4 Run a 10-year world for each pull request. Verify: World.6's test, and Realism.7's inspection.
- [x] 6.5 Run eight worlds for 140 years on the owner's PC. Verify: Realism.3's limits, recorded in the inspection checklist.
- [x] 6.6 Write `docs/world.md` with its diagram, the register and its check. Verify: the check fails when a listed file changes alone.
- [x] 6.7 Show the owner the report, with what looks wrong and what piece 2 should tune first. Verify: the owner has read it.
