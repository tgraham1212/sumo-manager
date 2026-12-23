# Proposal

Ticket: #6

## Why

Planning the game is too big for one session. The owner chose the `wayfinder` skill to break it into questions that can be settled one at a time. The skill saves research and prototypes on GitHub branches, which would publish what must stay in the owner's private wiki. It also has its own glossary and decision files, which would duplicate ours.

## What Changes

- Add `docs/wayfinder.md`, which says where this project does something different from the skill, and who answers questions.
- Point to it from the skills table in `AGENTS.md`.
- Record the skill's source in `skills-lock.json`.

**Not included:** the map and its tickets, which are made on GitHub, and any decision about the game.

No High criticality requirement is added or changed.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
None. This change is about how agents work, so it changes no requirement.

## Impact

- `docs/wayfinder.md`, `AGENTS.md` and `skills-lock.json`
- The skill itself stays as its author wrote it, installed in the owner's account and not copied here
