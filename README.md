# Sumo Manager

A sumo management game. The first piece is being built: a simulated world of sumo that runs by itself.

- `game/` holds the simulation, its tests and its settings. `npm test` runs the tests.
- `docs/world.md` shows how the simulated world runs, and `docs/calculations.md` explains each formula.
- `node game/tools/run.ts` runs worlds and compares them with real sumo in a web page, `test-results/world/report.html`.
- `openspec/` holds the requirements and the plan for each change.
- `docs/requirements.md` explains how requirements are written and followed.
- `tools/checks/` holds the checks that every change must pass.
- `tools/req/` reads each requirement as an object, and shows what a change puts in doubt.
- `tools/wiki/` fills the owner's local Obsidian wiki with readable pages for each requirement and document, and backs up the owner's notes privately.
- `tools/graph/` keeps a local graph that follows a need down to its tests and code, and back.

No licence is granted at this time.
