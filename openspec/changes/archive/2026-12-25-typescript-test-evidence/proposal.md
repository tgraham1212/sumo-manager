# Proposal

Ticket: #44

## Why

The game will be written in TypeScript. For any file that is not Python, the requirements check only looks for a test's name somewhere in the text, so a skipped or commented-out test counts as proof. Results from Node, which can run TypeScript tests without extra tools, also never reach a requirement, because its report leaves out which file each test is in.

## What Changes

- The check reads TypeScript and JavaScript files with a real parser. A named test counts only if it is written so that it would run.
- A file in a language the check cannot read no longer counts as proof.
- A small reporter for Node writes each test's file and its groups to `test-results/`, where the requirements tool already looks.
- `docs/requirements.md` says how to name a TypeScript test and how to run them with the report.

**Not included:** choosing the game's test runner, adding TypeScript tests to GitHub's checks, and anything about the game. The first game change does those.

No High criticality requirement is added or changed.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
None. The rule `test-exists` already says "in the repository and not skipped", and Project.4.7 already asks for each named test's result. This makes both true for TypeScript.

## Impact

- `tools/req/rules.py`, a new `tools/req/typescript.py` and a new `tools/req/node-report.mjs`
- `pyproject.toml` names two parser packages, `tree-sitter` and `tree-sitter-typescript`. The project graph already installs both, so nothing new is downloaded
- `docs/requirements.md`
