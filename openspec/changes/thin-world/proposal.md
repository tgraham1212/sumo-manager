# Proposal

Ticket: #46

## Why

The parts of the game were decided and tried one at a time, and have never run together. A review found this to be the biggest risk. The owner decided (#36) that version one starts with a thin version of the whole world, before any part is built in depth.

## What Changes

- A simulation in TypeScript, in a new `game/` folder. It runs invented wrestlers through tournaments, ranking lists, growth and retirement for 100 years or more.
- The rules for pairing and ranking are built as decided. The other systems start as simple stand-ins, listed in design.md.
- A report compares the world with real sumo and tells three careers.
- A permanent diary, one list of options for masters, separate luck for each system and one settings file are there from the start, because they are hard to add later.
- GitHub's checks also run the TypeScript tests, type checking and one world of 10 years.

**Not included:** tuning the world until its facts are right (piece 2), absences and injuries (piece 2), real wrestlers (piece 3), stables that open or close (piece 4), move-by-move bouts (piece 5), screens and saves (piece 6), single abilities, training, money and amateurs. Pay plays no part yet.

## For the owner's separate approval

**High criticality requirements added:**

- **World.1** Same seed, same world
- **World.2** The same on Windows and Linux
- **Realism.2** Four answers
- **Realism.4** Broken worlds are caught

**A narrower meaning of High.** Today it covers anything that could "make results wrong". In a game that is nearly every rule, and each one needs separate approval. This plan changes that part to "make a world unrepeatable, let a wrong world pass its checks". Saves and private information stay as they are.

**Two packages from outside:** `typescript`, which checks the code, and `@types/node`, which describes Node to it. Both are free, used only while building, and never reach a player. Node itself is already installed.

**Two new limits,** proposed here:

- **No drift (Realism.3):** 3 points or less over a century, averaged over 8 or more worlds. In a rough model, luck alone moved a single world by about 2.7 points.
- **Retiring after losing a salary (Careers.5):** 65% to 85% within a year from age 33. The real figure is about 75%.

## Capabilities

### New Capabilities
- `world`: time, luck, settings and the choices of masters
- `bouts`: who wins
- `opponents`: who meets whom, and playoffs
- `ranking`: the ranking list and the top ranks
- `careers`: joining, growing, fading and leaving
- `stories`: the diary and the careers told from it
- `realism`: the report and its checks

### Modified Capabilities
- `needs`: seven top-level needs for the game are added. The need Project stays as it is.

## Impact

- New: `game/`, `package.json`, `package-lock.json`, `tsconfig.json`, `docs/calculations.md` and `docs/world.md`
- Changed: `.github/workflows/ci.yml`, `openspec/glossary.md`, `openspec/config.yaml`, `docs/requirements.md` and `AGENTS.md`
- Needs the fix in #44 first, so that a skipped test cannot count as proof
