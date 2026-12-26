# Tasks

Each group is one ticket and one pull request. Write each test first and see it fail. Realism.1 is edited, and its three children (Realism.2, Realism.6 and Stories.3) were reviewed with this plan: they still hold. Careers.6 and Realism.4 have no children.

## 1. Ready for absences

- [ ] 1.1 Make a new wrestler in one place, for the start and the recruits. Verify: the tests for World.7 and Careers.1 pass, and the fingerprint is unchanged.
- [ ] 1.2 Let a bout be won by default, and let the guard accept it only after a drop-out. Verify: `guard.test.ts` refuses a default win without one, and a fit wrestler without a bout.
- [ ] 1.3 Ask each day who is fit when making cards, and fill an odd number as in #27. Verify: with wrestlers taken out by hand on each day, every fit wrestler has an opponent, Opponents.1's tests pass, and the fingerprint is unchanged when nobody is out.
- [ ] 1.4 Run the pairing replay again on the owner's PC. Verify: Opponents.3's rates hold, recorded in the inspection checklist.

## 2. Absences

- [ ] 2.1 Hurt wrestlers after bouts and before tournaments, with Calc 16. Verify: tests for Injuries.1 and Injuries.6.
- [ ] 2.2 Take them off the cards, and bring them back, with Calc 17. Verify: tests for Injuries.2 to Injuries.5.
- [ ] 2.3 Let yokozuna and ozeki withdraw, with Calc 18, and slow the pressure of a recovery, in Calc 8. Verify: tests for Injuries.7, Injuries.8 and Careers.6.
- [ ] 2.4 Write each absence and its cause in the diary, and tell it in the careers. Verify: Stories.4's test, and Realism.5's test for a missing cause.
- [ ] 2.5 Show missed days in the report, with the checks from #31 as lines that only warn, and add the broken world without absences. Verify: tests for Realism.1 and Realism.4.
- [ ] 2.6 Update `docs/world.md`, its diagram and the fingerprint. Verify: the feature docs check, and World.1 and World.2's tests on the owner's PC and on GitHub.

## 3. A report to tune by

- [ ] 3.1 Record a version of each fact's result, and show the change since then. Verify: Realism.1's test.
- [ ] 3.2 Mark each fact as tuned to or judged by, as listed in design.md. Verify: Realism.9's test.
- [ ] 3.3 Count the titles of the best wrestler in each 50 years, with the limits of #25 rule 6. Verify: a test with made-up careers.
- [ ] 3.4 Record the world with absences and before tuning as the first version. Verify: a second run on the same seeds shows no change.

## 4. Tuning

- [ ] 4.1 Tune absences until their checks are inside the limits of #31 and #25. Verify: before and after for every fact in the pull request, on seeds 1 to 8.
- [ ] 4.2 Tune how much stables, recruits and growth differ, one step at a time. Verify: as in 4.1, and Careers.3 to Careers.5's tests pass.
- [ ] 4.3 Put in the ozeki table from design.md, with Calc 3 and a comment on #26. Verify: as in 4.1, Ranking.3's test holds the new chances, and the ranking replay on the owner's PC keeps Ranking.2's rates.
- [ ] 4.4 Look at how fast the best wrestlers rise, against real careers, and correct it if it is wrong. Verify: the finding and its counts are in the pull request, whether or not ozeki come inside.
- [ ] 4.5 Find why the lowest division has too many playoffs. Verify: the cause is fixed, or written in a new ticket.
- [ ] 4.6 Run 20 worlds of 140 years on seeds 1001 to 1020, once. Verify: Realism.3's limits and Realism.8, recorded in the inspection checklist, with a reason for each fact that fails. If ozeki at once is one of them, a new ticket carries on the search with what 4.4 found.
- [ ] 4.7 Show the owner the report and three careers. Verify: the owner has read them, and has accepted or refused each reason.
