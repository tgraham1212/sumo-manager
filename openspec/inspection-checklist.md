# Inspection Checklist

Some requirements are about settings, or about something a person watches happen. Each has a row here. Check a row again when the thing it covers changes.

## Inspections

| Row | Requirement | How to check | Last checked | Result |
|---|---|---|---|---|
| Outside contributors | Project.2.1@1 | `gh api repos/{owner}/{repo}/actions/permissions/fork-pr-contributor-approval` gives `all_external_contributors` | 2026-12-22 | Passed: reads back `all_external_contributors` |

## Demonstrations

| Row | Requirement | What was done | Last done | Result |
|---|---|---|---|---|
| Secret refused | Project.1.1@1 | On a scratch branch, a file with an invented key shaped like a GitHub token was staged and committed | 2026-12-22 | Passed: the secret scan reported 1 leak, the commit was refused, the branch did not move, and the message did not show the key. The branch was then deleted |
