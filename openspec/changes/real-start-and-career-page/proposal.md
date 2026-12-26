# Proposal

Ticket: #75

## Why

Every world so far is made of invented people and needs 40 years to settle. The owner decided (#24, #36) that a game can also start from real sumo in January 2027, and that anyone's career can be read. Starting from the past also gives the hardest test so far: what the game predicts can be compared with what happened.

## What Changes

- A real world starts from a file with everyone on the ranking list of January 2027 and their true results. The file stays on the owner's PC.
- Levels, which nobody can see, are estimated from the bouts of the last two years. What the record leaves open is drawn anew in each world.
- Everyone starts in their real situation, such as an ozeki in danger of losing the rank.
- The first ten years of a real world are judged by their own ranges, already agreed in #25.
- A forecast from January 2020 is compared with the real list of November 2026.
- Anyone's career gets a page: the story in sentences, a line of ranks, each turn with its cause, and each result. The game picks ten different careers for the owner to read.
- The checks refuse any file that holds real wrestlers.

**Not included:** stables that open, close or change masters (piece 4); downloading data from inside the game; body, technique and personality of real people beyond what results show, which wait for the systems that use them (piece 5 and later); deaths, scandals and punishments, which the game does not have yet, so the setting for risky events (#24) has nothing to switch; the program's own screens (piece 6).

## For the owner's separate approval

**High criticality requirements:**

- **Project.1.6** Files with real wrestlers are blocked (new).
- **World.1** Same seed, same world (changed): the start now counts too, because a real world depends on its file.

**Five new limits,** proposed from the trials in design.md:

- **The forecast (Realism.10):** it misses real places by at most 85% of what "nobody moves" misses. The trial reached 73%. #36 asks only for better.
- **Estimated levels (Start.5):** wrong by 8 points or less on average, tested where the truth is known. The trial reached 6.7. The place on the list alone gives 10.9.
- **How sure the estimate is (Start.6):** 55% to 75% of true levels lie within one spread of it. Perfect would be 68%, and the trial had 62%.
- **Worth reading (Stories.10):** the owner enjoys at least 7 of the 10 careers.
- **The scale (Start.9):** the average level that the settings give for each part of the list is within 4 points of a settled world.

**A result to expect.** Today sumo is unusually open. In the trial, a real world moved towards the long run of #25 within its first ten years: 2.1 yokozuna at once against 1.4 today, and 27% of champions ranked below ozeki against 49%. That gives warnings and no failure. The plan does not tune it away, because the same settings run the world for the next hundred years.

## Capabilities

### New Capabilities
- `start`: a world that starts from real sumo, and what is estimated about real wrestlers

### Modified Capabilities
- `needs`: the top-level need Start is added
- `world`: the start counts for "same seed, same world", and World.7 covers only generated worlds
- `realism`: the forecast, and how the first years of a real world are judged
- `stories`: the career page, and the real past in the diary
- `repository-protection`: files with real wrestlers are blocked

## Impact

- New: `game/src/start/`, `game/src/stories/page.ts`, `game/tools/build-start.ts`, `forecast.ts` and `careers.ts`, `tools/checks/real_people.py`, `docs/real-start.md`
- Changed: `game/src/world/`, `careers/person.ts`, `realism/` and `stories/`, `game/settings.json`, `game/tools/run.ts` and `worker.ts`, `docs/calculations.md` and `docs/world.md`
- Generated worlds stay exactly the same, and so does their recorded fingerprint.
- Builds on the requirements that the pull request "Close out piece 2" records.
