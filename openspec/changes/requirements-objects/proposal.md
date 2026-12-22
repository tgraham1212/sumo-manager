# Proposal

Ticket: #3

## Why

Requirements are written with links, evidence and revisions, but nothing reads them yet, so every rule is checked by hand and a changed requirement warns no one. This change adds the tool that turns each requirement into an object, before game planning adds many more of them.

## What Changes

- Add a requirements tool with five commands: `show`, `impact`, `list`, `check` and `export`, plus `lock`, which records revisions.
- `show` prints one requirement as a card. This is what it will look like for a requirement that already exists:

  ```
  THE REQUIREMENT, STRUCTURED

  id         Project.1.2
  text       The checks SHALL reject a tracked file that contains an email
             address outside the allowed no-reply and example addresses.
  parent     Project.1    derives · reviewed at rev 1
  children   none
  verify     Test: test_email_addresses    pass · re-opens on change
  critical   High    change needs the owner's approval
  history    rev 1 · In force · 2026-12-22, pull request #7
  ```

- When a requirement changes, mark the links below it as suspect and re-open its evidence, until each is reviewed.
- Run the rule check before every commit and on GitHub.
- Add `docs/requirements.md`, the standard in full with a worked example.

**Not included:** links in the project graph (#4), wiki pages (#5), and any game requirement. No existing requirement's text changes.

**High criticality requirements for the owner's approval:** none. A fault in this tool could mislead a reviewer, but it could not expose private information or affect the game.

## Capabilities

### New Capabilities
- `requirements-traceability`: requirements as objects, the rules they follow, and what a change to one puts in doubt

### Modified Capabilities
None.

## Impact

- New Python package `tools/req/` and its tests; no new outside packages
- `openspec/requirements.lock.json`, a small generated record that is committed
- One more commit hook and one more step in the `Checks` job
- `openspec/config.yaml` and `AGENTS.md` point to the tool in place of the hand check
