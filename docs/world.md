# How the World Runs

The simulation plays one tournament at a time, six times a year. This page shows what happens in each, in which order, and where the code is. The formulas are in [calculations.md](calculations.md), and every tuned number is in [game/settings.json](../game/settings.json).

A world starts in one of two ways: with invented people, which this repository can share, or with the real ones of a January, which stay on the owner's PC. [real-start.md](real-start.md) explains the second. After the start both run by the same rules.

```mermaid
flowchart TD
    A[Recruits arrive<br>and choose a stable] --> K[Who can fight?<br>Some are hurt or sit out]
    K --> B[15 days: pair, fight,<br>and see who drops out]
    B --> C[Playoffs for<br>each division's title]
    C --> D[Records, titles, fame<br>and public comments]
    D --> E[The committee decides on<br>ozeki and yokozuna]
    E --> F[The next ranking list]
    F --> G[Levels and form change]
    G --> H[Some wrestlers retire]
    H -->|next tournament,<br>six times a year| A
    H -.->|after November| I[Each stable's<br>training drifts]
    I -.-> A
    K & B & C & D & E & F & H -.-> J[(Diary: each turn<br>with its causes)]
    A -.-> J
```

## The Steps

| Step | What happens | Code | Formula |
|---|---|---|---|
| Recruits | A random number arrives by five routes, most in March. Each master may make one offer in each round, and recruits choose. | `careers/recruits.ts`, `careers/offers.ts` | Calc 9 |
| Who can fight | Some are still recovering, and some have been hurt since the last tournament. A yokozuna may also sit one out. | `injuries/` | Calc 16, 17, 18 |
| 15 days | Each day is paired from the records so far. Stablemates never meet, and nobody meets twice. Someone who drops out loses the next bout by default, and is then left off the cards. | `opponents/` | Calc 13 |
| Bouts | Two levels, the form of both and luck decide. Someone just back from an injury is a little weaker. | `bouts/odds.ts` | Calc 1, 2 |
| After each bout | Either wrestler may be hurt, a loser more often. A few come back in the same tournament. A yokozuna or an ozeki who is losing may withdraw. | `injuries/` | Calc 16, 17, 18 |
| Playoffs | Everyone tied for the best record of a division fights on. Here stablemates may meet. | `opponents/playoff.ts` | Calc 1 |
| Records | Each result is stored for good. Good ranks and titles add to a stable's fame, which slowly fades. Each absence goes into the diary with its cause. A yokozuna with fewer than ten wins draws comments, and pressure. | `world/world.ts`, `world/record.ts` | Calc 8, 14 |
| Ranking list | Yokozuna and ozeki first, then everyone else by their record. | `ranking/` | Calc 3, 4, 5 |
| Growth | Levels move with age, training and luck. Form drifts. | `careers/growth.ts` | Calc 2, 6 |
| Retiring | Each wrestler may leave, for reasons such as age, an injury or a lost salary. Their place stays empty in the next tournament, as it does after a late retirement in real sumo. | `careers/leaving.ts` | Calc 7, 8 |

## What the World Keeps

A world is plain data: its seed, its settings, every wrestler who was ever in sumo, the stables, the next ranking list, and every choice a master made. Each wrestler and each stable is marked as real or generated. Nothing is removed when a wrestler retires, so an old career can always be read. [game/src/world/state.ts](../game/src/world/state.ts) lists every field.

## Three Promises

- **The same start and the same seed give the same world.** Each system draws from its own luck, so one system never disturbs another. A recorded fingerprint shows any change of results.
- **Nothing happens without a cause.** Each diary entry names what led to it.
- **An impossible world stops.** After each tournament [guard.ts](../game/src/realism/guard.ts) checks the rules of sumo, and stops with the seed and the date.

## Is It Like Real Sumo?

`node game/tools/run.ts --worlds 8 --years 140` runs eight worlds at once and writes `test-results/world/report.html`. The report compares them with 17 facts about real sumo, and tells three careers. The first 40 years are left out, because an invented start needs time to settle.

Each fact gets one of four answers: pass, warning, fail, or not enough evidence. One fact says "not simulated yet": the number of stables, which never changes. A fact may still fail while the game is being built, but the report always says so. Twelve more checks, from tickets #25, #31 and #36, stand below the facts, and can only warn. Two of them count the titles of the best wrestler in each 50 years, because great wrestlers should appear, but should not break the record of 45 nearly every time. Six worlds that are broken on purpose show that the report would notice real faults. The one without growth shows in the average level of the top division, and the other five in the facts themselves.

**Tuned to or judged by.** We change the settings until some facts fit, so those come right by themselves. The report marks them as tuned to. The others are judged by, and only they show whether the world is right for the right reasons.

**The change since the last version.** [game/last-version.json](../game/last-version.json) holds the result of every fact in the last recorded version. The report shows how far each has moved since, and in bold when luck alone does not explain it: when the change is larger than both margins (Calc 10) together. To record a new version, add `--record` and a name:

`node game/tools/run.ts --worlds 8 --years 140 --record "Absences, before tuning"`

Compare worlds with the same seeds and years. With others, part of each change is luck, and the report says so. A run with fewer than 8 worlds or 140 years, or one that stops or drifts, is not recorded.

## Not Here Yet

Kinds of injury and their treatment, tactics, weight, training by day, money, and stables that open or close. Until they arrive, simple stand-ins take their place: one level for each wrestler, one kind of injury, growth by age, and a small training bonus for each stable.
