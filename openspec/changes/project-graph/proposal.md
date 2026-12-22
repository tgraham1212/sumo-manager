# Proposal

Ticket: #4

## Why

Requirements are now objects, but nothing connects them to the code. An agent has to search for what a function is for, and the owner cannot follow a need down to the code that meets it. A graph that keeps itself current answers both, and it is best in place before game code arrives.

## What Changes

- Build a Graphify graph of the project on this PC, and add the links that Graphify does not make itself: all of those between requirements, and some of those to tests.
- Refresh it in the background after every commit, merge, rebase and branch switch.
- Add a command with three parts:

  | Command | Answers |
  |---|---|
  | `trace NAME` | What proves this requirement, and which code it reaches; or which requirements this function serves |
  | `status` | Does the graph match the files I have now? |
  | `refresh` | Rebuild it now, for example before asking about uncommitted work |

- `trace` of a need will look like this. The path is real, from the trial:

  ```
  Project.1  Private information stays out
    Project.1.2  Email addresses are blocked
      test_email_addresses()    tests/test_private_info.py
        scan_text()             tools/checks/private_info.py
  ```

- Leave out what would only add noise: archived changes, which repeat every requirement, and the installed skills.
- Pin Graphify in the project, at the version already in use, so every helper and GitHub run the same one.

**Not included:** wiki pages (#5), the hosted Graphify service, and Graphify's full mode, which reads documents with a paid AI model.

**High criticality requirement for the owner's approval:** Project.5.8, that a refresh sends no project files to outside services. Graphify can send documents to an AI service when it finds a key for one, so this change removes that possibility and tests it.

## Capabilities

### New Capabilities
- `project-graph`: a current, local graph that connects needs, requirements, tests and code

### Modified Capabilities
None.

## Impact

- New Python package `tools/graph/` and its tests
- One new development package, `graphifyy` 0.9.132, which brings about 30 others. It downloads in about 3 s.
- New git hooks, so `uv run python -m tools.graph hooks` must be run once on each PC
- `.graphifyignore`, `AGENTS.md` and `README.md`
- No existing requirement changes
