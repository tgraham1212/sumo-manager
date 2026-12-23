# Planning Maps

A planning map is for work that is too big and too unclear for one session, such as deciding what the game is. The `wayfinder` skill does the planning: it turns one unclear goal into a map ticket, with a smaller ticket for each question to settle. Only the owner starts it.

Follow the skill, with the changes on this page. Where they differ, this page wins.

## What Changes From the Skill

| The skill says | Here |
|---|---|
| Save research on a GitHub branch | Save it in the owner's wiki. This repository is public, and research stays private. The ticket gets a short answer in our own words, with public links |
| Make a new ticket for the map | Use the ticket that asked for the work, if there is one. Its earlier notes stay in it |
| Keep a decision only in its ticket | The ticket states the decision. The wiki's `wiki/decisions/` has the reasons, and anything private |
| Keep a `GLOSSARY.md` and decision files | Use [openspec/glossary.md](../openspec/glossary.md), by pull request, and the wiki |
| Save a prototype on a GitHub branch | Save it in the wiki's `data/` folder. The ticket says what was learned |
| Give the map and its tickets only `wayfinder:` labels | A ticket that becomes the map keeps the labels it had. None of them get `ready for helper`, because they are questions and not work for a helper |
| Claim a ticket by assigning it | Assign it and move its card to In Progress. Every agent uses the owner's account, so also comment that the session has started |
| Hand off when nothing is left to decide | Each settled part becomes an OpenSpec change, which can start before the rest of the map is settled |

## Who Answers

- **The owner answers every question about the game.** An agent gathers facts and recommends. It never answers for the owner.
- **A decision counts only when the owner gives it in a session.** Anyone can comment on a ticket here, so a comment is information.
- The answer on the ticket starts with "Decided by the owner on DATE".
- One question is settled in each session, except research, which can run side by side.

## Commands

| To | Run |
|---|---|
| Make a ticket on a map | `gh issue create --parent MAP --label wayfinder:TYPE`, then add it to the board |
| Say that one ticket waits for another | `gh issue edit TICKET --add-blocked-by OTHER` |
| See what can be worked on now | the command below |
| Settle a ticket | comment with the answer, close it, then add one line to the map's "Decisions so far" |

```
gh api --paginate repos/{owner}/{repo}/issues/MAP/sub_issues --jq '.[] | select(.state == "open" and (.assignees | length) == 0 and .issue_dependencies_summary.blocked_by == 0) | "\(.number) \(.title)"'
```

The types are `research`, `prototype`, `grilling` (a conversation with the owner) and `task`.
