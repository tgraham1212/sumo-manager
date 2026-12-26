# Design

## Context

Pieces 1 and 2 built and tuned a world of invented people. The rules for real people come from #24 (all real or all generated), #30 and #40 (hidden numbers), #35 (where real data may be), #36 (what this piece must prove) and #25 (how a real world is judged).

A throwaway copy of the game was started from real lists, to see whether the goal can be reached. Its code is not reused. All figures here are totals. The results come from [Sumo-API](https://www.sumo-api.com).

**Forecasts.** The average miss in points of level, over wrestlers still on the list at the end. The forecast is each wrestler's middle place in 24 worlds.

| How hidden levels were set | Jan 2013 to Nov 2019 | Jan 2020 to Nov 2026 |
|---|---|---|
| Nobody moves | 22.7 | 24.2 |
| From the place on the list alone | 19.1 | 19.7 |
| **From the bouts of the last two years (chosen)** | **17.4** | **17.6** |

- That is 73% of the miss of "nobody moves" from 2020, and 77% from 2013. For those with a salary in January 2020 it is 72%, or 13.4 points against 18.6.
- The game had 64% leave by November 2026, and in reality 60% did.
- One world alone misses by 24.3, no better than "nobody moves". A single game is one possible future. Only many together are a forecast.
- A rule of thumb learnt from real lists since 2003, with age and place only, does about as well as the game after six years and worse after one and three. So the game knows about as much as those lists do, and "nobody moves" is an easy opponent.

**Where the truth is known.** The same method read the last two years of eight generated worlds. It missed the true level by 6.7 points on average, and the place alone by 10.9. Of the true levels, 62% lay within one spread of the estimate and 92% within two.

**The first ten years from January 2027,** 16 worlds:

| Must-pass fact | Today | Warning outside, first ten years | Failure outside both ranges | Trial |
|---|---|---|---|---|
| **Champion's average wins** | 12.7 | 12.4-13.0 | 12.4-14.0 | **13.03** |
| Perfect 15-0 champions | 5% | 1-16% | 1-31% | 8% |
| Different champions a year | 4.2 | 3.5-5.0 | 2.4-5.0 | 3.7 |
| **Champions ranked below ozeki** | 49% | 34-64% | 0-64% | **27%** |
| **Yokozuna at once** | 1.4 | 1.1-1.7 | 1.1-2.8 | **2.1** |
| Ozeki at once | 2.4 | 2.0-2.8 | 2.0-4.3 | 2.3 |
| Yokozuna's losses to maegashira | 24% | 17-29% | 6-29% | 21% |
| Gaining a salary each tournament | 3.6 | 3.1-3.9 | 3.1-4.0 | 3.9 |
| First salaries a year | 10.4 | 8-12 | 8-12.9 | 11.7 |
| Top division missing any day | 11% | 9-13% | 6-13% | 9.1% |
| All wrestlers | 594 | – | 500-800 | 555 |

Bold gives a warning, the first one only just, and nothing fails.

**Calculations:** new are Calc 19 (a real wrestler's level), 20 (their other hidden numbers) and 21 (the miss of a forecast). **Feature docs:** new is `docs/real-start.md`, with a diagram of the way from saved lists to a world. `docs/world.md` changes, because a world can now start in two ways.

## Goals / Non-Goals

**Goals:** a real world that starts with true facts and honest guesses; a forecast that beats "nobody moves"; a career page the owner enjoys; nothing about real people in this repository.

**Non-Goals:** the best possible forecast; body, techniques and personality of real people beyond what results show; a look for the whole game; downloads from inside the game.

## Decisions

### One file on the owner's PC

`node game/tools/build-start.ts FOLDER 2027-01` reads saved ranking lists and writes one start file next to them, in the owner's wiki. It downloads nothing. It refuses to write inside a git repository. The game reads the file through `game/src/start/file.ts`, which checks it and names what is wrong. As now, only the tools touch the disk.

| Part of the file | Holds |
|---|---|
| Mark | That it holds real people, its format and its month |
| Wrestlers | Name, month of birth, from abroad or not, first tournament, stable, rank, and each result |
| Stables | Name, and the master. A stable bears its master's name in the Association, with few exceptions |
| Bouts | Who beat whom in the last two years. People who have left since appear by number, with age and results but no name. So do those whose results with a salary still count for the fame of a stable |
| Past champions | Name and championships of those who have left, so that a page never calls someone the greatest wrongly |

GitHub's tests use an invented file, made from a generated world by `game/tests/`. *Alternative:* the game asks the website when a real world starts. Then the simulation would need a network, and a world could change when the website does.

### A mark that the checks can see

Every file with real people in it carries the same short text: the saved lists, the start file, the career pages, reports from real worlds and later saved games. `tools/checks/real_people.py` looks for it in every commit on a branch and in the commit being made, as the check for private information does. *Alternative:* a list of real names to look for. The list itself would then be in the repository, and some generated names are bound to match real ones.

### Levels from results (Calc 19)

The estimate reads the last 12 tournaments with the game's own rules, oldest first:

1. Someone seen for the first time gets the usual level of their place, give or take 18 points. Someone on their first list gets the usual level of a recruit who came the same way (Calc 9), and has grown since. This was added while building: without it, those with one result or none were set 8 points too low.
2. Each tournament moves everyone to the levels that explain its bouts best, given what was believed before. The odds are those of Calc 1. Part of a surprise is put down to form (Calc 2).
3. Between tournaments each level moves by the growth of Calc 6 for that age, and becomes a little less certain.

The result is a level and a spread for each wrestler. At the top the spread is about 6 points, and in the lowest divisions 8 to 10. A new world draws the level from that. *Alternatives:* the place alone, which is clearly worse. Or rules learnt from thousands of generated wrestlers, which was no better in the trial and would have to be learnt again after each tuning.

**One scale.** The usual level of each place comes from settled worlds and is kept in the settings. The invented start has its own list, which is too high in the lower divisions, and a trial that used it was wrong by 5 to 11 points there. A test compares the scale with a settled world, so that later tuning cannot move it unnoticed.

### The other hidden numbers (Calc 20)

- **Timing, speed, form, steadiness and will:** drawn as for anyone. In generated worlds the record says almost nothing about them.
- **Best level so far:** from the best place ever held, on a line fitted in settled worlds. It is a line through six points, because a small fall says little and a large one a lot. It decides who thinks about leaving. Set too high, 16% left in the first year where 10% really did.
- **Proneness to injury:** from the number of absences against the number expected, pulled towards the average. Someone often hurt in reality stays more easily hurt.
- **Where they came from:** abroad or not is known. School is not in the results, so it is taken from the age at the first tournament.
- **Still hurt:** those absent at the end of the last tournament draw what is left of it by Calc 17. The injury is dated to the first day of the game, so that nothing is made up about the real past.

### The first day

Danger, a dropped ozeki's way back, the pressure on a yokozuna, a lost salary and the fame of a stable all follow from results. The start runs the real results through the same functions the game uses each tournament, so nothing is decided twice. The diary is written the same way. Two causes are new: "really happened" for joining, and "not in the record" for an absence. Two real stables have more than one wrestler born abroad, where the game allows one. They stay, and the stable gets no other until all have left.

### The forecast

`node game/tools/forecast.ts FILE LIST` runs 40 worlds and compares the middle place of each wrestler still on the real list (Calc 21). It prints totals only, so its output can go into a pull request. For older lists the saved data gives each wrestler's last stable and not the one of that day, which changes only who may meet whom. Places are turned into points of level, because ten places mean far more at the top than at the bottom.

January 2020 served to compare methods, so it is no longer an unseen test. January 2013 is for work on the method. **January 2016 to January 2022 is run once, at the end.** The settings of the game itself were tuned to averages of many years and never to single careers.

### How a real world is judged

`run.ts --start FILE` writes the same report with the first-years ranges of #25. It counts from the first tournament and covers ten years. A fact fails only outside both that range and the wide one. The limits on strong stables count from year 11, as #36 says. New yokozuna, new ozeki and the strength of yokozuna are shown without an answer, because #25 found them too few to judge in ten years.

### The career page

`node game/tools/careers.ts` writes one page, `test-results/careers/index.html`, that opens in a browser without a network. It starts with the ten careers. `--who NAME` adds anyone else. Each career has:

1. Name, stable, age, highest rank, and whether the person is real or generated.
2. The story in sentences, told by `stories/tell.ts`. It is extended with injuries, comebacks, rivals for a title and the first years, and it varies its words more.
3. A line of ranks over the years, with titles and absences marked and a clear border where the game begins.
4. The turns from the diary, each with its cause.
5. Every result, folded away until asked for.

It uses the plain style of the world report. The three looks in the interface sample are still open, and a page of text and one line can take any of them later.

**The ten careers,** from a real world of 30 years:

| # | Kind | # | Kind |
|---|---|---|---|
| 1 | The most championships | 6 | The youngest real wrestler of 2027 who reached the top division |
| 2 | The greatest surprise | 7 | A long career that never earned a salary |
| 3 | Middling success | 8 | A comeback after a long absence |
| 4 | The highest-ranked real wrestler of 2027 | 9 | Someone from abroad who reached the top division |
| 5 | An ozeki who lost the rank | 10 | Drawn by lot from everyone with five years or more |

In a generated world, 4 and 6 take the same kinds of people from its first list. If a world has nobody of a kind, the page says so and draws by lot instead.

### Four parts

1. **Read a real start.** The file, its builder, the check that refuses it here, true records and diaries, and everyone's situation. Levels come from the place alone for now.
2. **Estimate and forecast.** Calc 19 to 21, the test on generated worlds and the forecast.
3. **Judge a real world.** The report for the first ten years.
4. **The career page,** and the owner reads ten.

## Risks / Trade-offs

- **Real names in the repository.** The worst fault here, because a public history cannot be taken back. The builder refuses to write inside a repository, everything is marked, the mark is checked at each commit and on GitHub, and `test-results/` is ignored by git.
- **Somebody forgets the mark in a new kind of file.** A test makes one of each kind of file and looks for the mark.
- **Tuned to the forecast by accident.** Only the method and its settings may change, on 2013 and on generated worlds. January 2016 is looked at once.
- **A real world moves towards the long run.** Within ten years it had more yokozuna than today. #25 expects this and gives a warning. Correcting it would mean different rules for real and generated worlds.
- **Real people get invented futures.** Results, injuries and retirement are ordinary parts of sumo, and each page says where the game begins. Deaths and scandals do not exist in the game yet. When they come, the setting of #24 covers them.
- **The lists have gaps or mistakes.** The lists saved on the owner's PC cover each tournament since 1992, longer than anyone active has been in sumo. They hold about 26,500 results of the 588 wrestlers. In 161 more cases, for 64 wrestlers, someone was not on a list, and 4 results do not add up to 15 days. The builder reports each gap. A gap gets a stated reason or is corrected from a second source, and is never filled with a guess.
- **Stories feel alike.** Sentences come from patterns. The owner's reading decides, and part 4 has one round of improvement after it.

## Open Questions

None that stop the build. The owner's approval points are in proposal.md.
