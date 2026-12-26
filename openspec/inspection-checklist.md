# Inspection Checklist

Some requirements are about settings, or about something a person watches happen. Each has a row here. Check a row again when the thing it covers changes.

## Inspections

| Row | Requirement | How to check | Last checked | Result |
|---|---|---|---|---|
| Outside contributors | Project.2.1@1 | `gh api repos/{owner}/{repo}/actions/permissions/fork-pr-contributor-approval` gives `all_external_contributors` | 2026-12-22 | Passed: reads back `all_external_contributors` |
| World on every change | Realism.7@1 | `.github/workflows/ci.yml` runs `node game/tools/run.ts --worlds 1 --years 10` in the job Checks, which must pass before a merge | 2026-12-25 | Passed: the step is there and runs for every pull request. The command ends with an error when a world stops |

## Demonstrations

| Row | Requirement | What was done | Last done | Result |
|---|---|---|---|---|
| Secret refused | Project.1.1@1 | On a scratch branch, a file with an invented key shaped like a GitHub token was staged and committed | 2026-12-22 | Passed: the secret scan reported 1 leak, the commit was refused, the branch did not move, and the message did not show the key. The branch was then deleted. Repeated the same day for a commit message holding the key: refused in the same way |
| Direct push refused | Project.2@1 | With the owner's account, an empty commit was pushed straight to `main` | 2026-12-22 | Passed: GitHub refused it (GH006), asking for a pull request and the checks Checks, Secret scan and Ticket link, and `main` did not move |
| Graph follows git | Project.5.4@1 | In a scratch clone with the hooks installed: a commit, a branch switch, a merge, a rebase of 3 commits, and a commit in a separate worktree, each adding a function. Then removing a worktree during its refresh, and switching to a commit that lacks the tools | 2026-12-22 | Passed: a refresh followed each one, and the finished graph held the new function. After the switch it no longer held one from the other branch. The worktree's commit changed only the worktree's graph. The removal and the last switch gave no error. The clone was then deleted |
| Git does not wait | Project.5.6@1 | In the same clone, 5 commits, 5 switches and 5 merges with the hook, and 5 of each without it, on the owner's PC | 2026-12-22 | Passed: the largest difference was 0.34 s for a commit, 0.33 s for a switch and 0.34 s for a merge. Measured again the same day with the wiki update started too: 0.26 s, 0.25 s and 0.27 s |
| Wiki follows the project | Project.6.4@1 | In a scratch clone with a scratch wiki and a stand-in for GitHub: `main` moved on the stand-in, as after a merge on the website, before each of a commit, switch, merge, rebase, worktree commit, and session start in the main folder and in a worktree | 2026-12-22 | Passed: after each one, the page for the newly merged document appeared within 3.3 s. The session start returned within 0.6 s and printed nothing. The clone was then deleted |
| Wiki is browsable | Project.6@1 | In Obsidian 1.15.1, on the owner's real wiki: open the home page, then follow its links to a note, the requirements table, a requirement, its child, its second parent and a project document | 2026-12-22 | Passed: each link opened its page, and the table listed all 41 requirements. None of the 287 links in the wiki was dead. The card has the rows and colors of the owner's reference image |
| Pairing replay | Opponents.3@1 | On the owner's PC: `node game/tools/replay-pairing.ts FOLDER`, with the real results of the 24 tournaments held from January 2023 to November 2026 and luck switched off | 2026-12-25 | Passed: day 1 of the top 2 divisions 91.8% exactly right, opponents in the top 2 divisions 79.0% for days 1 to 9 and 57.0% for days 10 to 15, in any order within each block, and 96.2% of bouts in the lower 4 divisions. The settings were chosen mainly on 2023 and 2024, and 2025 and 2026 alone also pass. Run again after the cards learned to leave out absent wrestlers (#64), with the same result |
| Ranking replay | Ranking.2@1 | On the owner's PC: `node game/tools/replay-ranking.ts FOLDER`, with the same 24 tournaments, real promotions given and luck switched off | 2026-12-25 | Passed: every yokozuna and ozeki place right, 79.4% of sekiwake and komusubi, 54.0% of exact places in the top 2 divisions, and 92.5% within 1 rank. The close-call table was counted from the same years, so this is not a test on unseen lists |
| Century run | Realism.3@1 | On the owner's PC: `node game/tools/run.ts --seed 1 --worlds 8 --years 140` | 2026-12-25 | Passed: the top division's average level changed by -0.9 points on average, between -5.1 and +2.0 in the 8 worlds, and 577 wrestlers were active on average. No world stopped. It took 43 s |
