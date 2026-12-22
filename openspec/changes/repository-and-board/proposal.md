# Proposal

Ticket: #2

## Why

The game needs a safe public home and one place to track work before any planning or code is added. Setting up the protections first means nothing private can slip in, and every later change has a ticket, a pull request and checks.

## What Changes

- Create the public GitHub repository `sumo-manager`, with a protected `main` branch.
- Add checks that stop secrets, email addresses and personal folder paths from being committed or merged.
- Create a private project board, labels and ticket templates, including one with everything a helper agent needs.
- Add the project rules to OpenSpec's config and to the agent instructions.
- Install the `github-issues` and `graphify` skills in the project at fixed versions.
- Create the foundation epic (#1), with one ticket for each of its five steps.

**Not included:** the requirements tool, graph refresh, the wiki, and anything about the game.

**High criticality requirements for the owner's approval:** Project, the need above all the others, and Project.1 to Project.1.5, which keep private information out of the public repository. Project.1.5 was added on 2026-12-22, after a review showed that commit messages and deleted files were not checked.

## Capabilities

### New Capabilities
- `needs`: the top-level needs that every other requirement traces to
- `repository-protection`: keeping private information out and unreviewed changes off `main`
- `work-tracking`: linking work to tickets, and making tickets complete enough for helpers

### Modified Capabilities
None.

## Impact

- A new public repository and a new private board on the owner's GitHub account
- New Python development tools (uv, pytest, ruff) for the checks; the game's language stays undecided
- Git hooks on the owner's PC, for this project only
