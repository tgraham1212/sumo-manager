# How a Real World Starts

A world can start from the real ranking list of a January, such as January 2027. This page shows where the facts come from, what the game works out from them, and what it has to draw by lot. How the world runs after that is in [world.md](world.md).

**Real names and results never enter this repository.** They stay in a folder on the owner's PC. The saved lists and every file the game writes with real people in it carry the same short mark, and a check refuses any commit, past ones included, that holds a file with the mark. The check knows a file by its mark alone and does not open compressed files, so the downloads behind the lists have only their place outside the repository to protect them.

```mermaid
flowchart TD
    A[(Saved ranking lists<br>and people, on the<br>owner's PC, marked)] --> B[build-start.ts<br>stops at anything missing<br>or unmarked, and inside<br>a repository]
    B --> C[(Start file,<br>with the mark)]
    C --> D[file.ts<br>refuses a wrong entry<br>by name]
    D --> E[Who is there: name, age,<br>stable, rank, results]
    E --> F[The real past runs through<br>the game's own functions]
    F --> G[Danger, pressure, a lost<br>salary, fame, the diary]
    D --> L[Bouts of the last two years,<br>read with the game's own<br>rules for odds and growth]
    L --> M[For each wrestler a level<br>and how unsure it is]
    H[Luck, from the seed] --> I[Hidden numbers, drawn<br>within what the<br>results say]
    M & E --> I
    G & I --> J[A world, ready for its<br>first tournament]
    J --> N[forecast.ts<br>many worlds against<br>a later real list]
    A & C -.-> K{{real_people.py<br>refuses the mark<br>in any commit}}
```

## Fact, Worked Out or Drawn

| What | Where it comes from |
|---|---|
| Name, month of birth, from abroad or not, first tournament, stable, rank, every result | **Fact**, from the file |
| Danger and the way back of an ozeki, pressure on a yokozuna, tournaments since a lost salary, fame of a stable, the diary | **Worked out** from the results, by the same functions that the game uses after each tournament ([record.ts](../game/src/world/record.ts)) |
| Why someone was absent | **Unknown.** The diary says "not in the record" |
| Level | **Drawn** from an estimate that reads the bouts of the last two years (Calc 19) |
| Best level so far, proneness to injury, soreness, who is still hurt | **Drawn or worked out** from the record: the best rank, the number of absences and how long ago they were, an absence at the end of the last tournament (Calc 20) |
| School | **Guessed** from the age at the first tournament. A story about a real person must not state it as a fact |
| Form, steadiness, will, timing and speed of growth | **Drawn** as for anyone, because the results say almost nothing about them |

Everyone in the file is marked as real, and so is each stable. Everyone who joins later is generated and marked so. Nobody is swapped partway.

The hidden numbers differ in each new game, so nobody can look up a real wrestler's future.

**Where the results leave a question:**

- Someone absent at the end of the last real tournament may miss the first one of the game as well. The record does not say why they were absent. So the game dates that injury to its own first day and claims nothing about the time before.
- A yokozuna who missed a whole tournament counts as hurt, which adds half a step of pressure and not a whole one (Calc 8). A real yokozuna needs a doctor's note to stay away.
- When the real list kept an ozeki whom the rules would drop, the list is right, and the ozeki is still in danger. The Association can leave the rank to someone who could not help losing.
- The lists give only the latest stable. After a transfer or a merger, the new stable therefore gets the fame of all earlier results too.
- Two real stables have more than one wrestler born abroad, where the game allows one. They stay, and nobody from abroad joins them until all have left.

## The Tool

`node game/tools/build-start.ts FOLDER 2027-01` reads a folder of saved lists and writes `start-202701.json` into it. It downloads nothing, and it never writes inside a git repository. When all is well it prints totals and no names. It stops at a file without the mark, a missing list, a division without its champion, or an unknown person. **The message then names the entry, which can be a real person, so keep it out of tickets and pull requests.**

Every file in the folder has the `mark`. It holds:

| File | Holds |
|---|---|
| `people.json` | `people`, with `id`, `name`, `born`, `joined`, `abroad` and the latest `stable` for each. Months are numbers such as 199905. `joined` is the first tournament, which newcomers fight off the ranking list. They are on it one tournament later, unless they had a special entry |
| `202611.json` and so on, one for each tournament | `list`, with `id`, `rank`, `wins`, `losses` and `absences` for each wrestler, and `special`, `extra` or `champion` where they apply. The last 12 also need `bouts`, each as day, winner, loser |
| `202701.json` | The same for the month of the start, without results |

A rank is three numbers. The first counts from 0 for yokozuna to 9 for jonokuchi, the second is the number of the rank, and the third is 0 for east and 1 for west. `extra` is an eighth bout in the lower divisions. Lists from before all six divisions were saved may hold the top division only. They serve just to find past champions.

**The results come from [Sumo-API](https://www.sumo-api.com).** Its terms allow use in games, with its name shown wherever its data is.

## The Start File

| Part | Holds |
|---|---|
| `mark`, `format`, `source`, `month` | What the file is, and who the results come from |
| `notHeld` | Cancelled tournaments: March 2011 and May 2020 |
| `stables` | Name and master. A stable bears the name that its master has in the Association |
| `wrestlers` | Everyone on the list, from the top, with every result. After the tournament they joined in, each one has a result or stands in `offList`, for those they missed because they were not on the list |
| `others` | People who have left, by number and without a name, as far as the fame of today's stables and the last 12 tournaments need them |
| `bouts` | Who beat whom in the last 12 tournaments, for the estimate of levels |
| `champions` | Champions who have left, and when they won, so that no story calls someone the greatest wrongly |

[file.ts](../game/src/start/file.ts) refuses a file with a missing, impossible or contradictory entry, and names the entry: two wrestlers on one place, a result of 14 days, a career with an unexplained hole or without its first years, a tournament with two champions or none, a pair that meets twice. [Its test](../game/tests/start-file.test.ts) lists every kind.

## The Forecast

`node game/tools/forecast.ts FOLDER/start-202001.json FOLDER/202611.json` starts 40 worlds from a real list and compares where everyone ends with a later real list (Calc 21). Its answer is totals only and it writes no file, so the answer may go into a pull request. **When it stops at a faulty file, the message can name a real person, so keep that out of tickets.** `people.json` must be in the same folder as the later list. The tool finds people by name, birth and first tournament, and stops if it cannot find someone.

It is the only test in which real careers judge the game one by one. Three starts have three jobs:

| Start | Used for |
|---|---|
| January 2013 | Work on the method. Any change to Calc 19 or 20 is tried here |
| January 2020 | The requirement: a miss of 85% or less of that of "nobody moves" |
| January 2016 | Years that no work had looked at. It was run once, after the method was fixed. So it is no longer unseen, and a later change needs another start |

The results are in the [inspection checklist](../openspec/inspection-checklist.md). In older start files each wrestler has the latest stable and not the one of that day. That changes who may meet whom, how many stables there are, whose training someone shares and which stables attract recruits. It says nothing about how a career went on.

## Tests Without Real People

GitHub never sees the real file. The tests make their own: they run a generated world for eight years, save its results in the shape of the real lists ([invented.ts](../game/tests/invented.ts)), and build a start file from those. Since the truth about such a world is known, a test can check that the game finds the same situation and the same diary for everyone from the results alone.

The levels are tested in the same way, on worlds that have run for 60 years ([settled.ts](../game/tests/settled.ts)): the game reads their last two years as if they were real, and the test compares its guesses with the hidden truth.

The real file is checked on the owner's PC, and only totals are written down, in the [inspection checklist](../openspec/inspection-checklist.md).
