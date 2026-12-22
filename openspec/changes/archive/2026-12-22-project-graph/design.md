# Design

## Context

Graphify 0.9.132 is installed on the owner's PC, outside the project, and its skill is in the repository at the same version. `tools/req` gives every requirement as an object with its file, line and parents. See proposal.md for why.

Trials on 2026-12-22, in scratch copies of this repository:

| Question | Result |
|---|---|
| How long does a refresh take? | First build 4.0 s, forced rebuild 2.4 s, no change 0.8 s |
| And at 1,000 files and 128,000 lines? | First build 23 s, forced rebuild 26 s, picture 4 s, graph file 17 MB |
| Does a requirement link to its tests? | To the exact function for 20 of 27 named tests. The other 7 use the short form `::name`, which Graphify does not follow |
| Does a refresh use the network? | No connection was tried with false AI keys set, and a note that git ignores stayed out |
| Can a need be followed to code? | Yes, once parent links are added: need, requirement, test, function |
| Does a step-by-step update stay right? | No. After files were deleted and restored it kept 2 old entries and missed a link. A forced rebuild matched a fresh one |
| How long does git wait for a background start? | 0.6 s for a commit or switch, 1.8 s for a new worktree |

No calculations or feature docs are affected.

## Goals / Non-Goals

**Goals:** a graph that is right or says it is not; one command for people and agents; the same Graphify version everywhere.

**Non-Goals:** a graph that updates on every keystroke; doubt or test results in the graph, since `tools.req` always has the live answer; a graph on GitHub.

## Decisions

### Rebuild in full, from a copy
A refresh copies every file that git does not ignore to a temporary folder and builds there: `graphify update .`, add our links, then `graphify cluster-only . --no-label` so that the picture (`graph.html`) and groups include them. The finished files replace the old ones, and the stamp is written. If the files already match the stamp, it does nothing. *Alternative:* the step-by-step update, which is about 1 s quicker but drifts.

*Changed after the review:* the plan built in the project folder. A file that changed and changed back during a refresh, as `git stash` does, could then leave a wrong graph marked current. A copy holds exactly the files the stamp describes, and the old graph stays usable until the new one is ready.

### Links run from requirement to code
All of ours are marked as such, and there are four kinds:

| Relation | From | To |
|---|---|---|
| `derives` | Parent | Child |
| `verified_by` | Requirement | Test named as its evidence |
| `planned_by` | Requirement | Test it only plans |
| `uses_fixture` | Test or fixture | pytest fixture it asks for |

*Changed after the review:* the plan reused Graphify's `references`, which it also makes for a test that the text only mentions. Such a test looked like proof. Graphify does not follow fixtures at all, so code reached only through one looked untested.

The graph holds one link for each pair, so ours replace Graphify's between the same two entries. A requirement is matched to its entry by file and line, because a change can rename one without repeating its text. Older text of a requirement keeps its entry but has no links to tests. A test in a language whose tests Graphify does not list by name is linked to its file.

If a requirement or an existing test cannot be matched at all, the refresh fails and names it, because a missing link would look like a requirement with no parent or no proof.

### Our own git hooks
Graphify's hook ignores changes to documents, and requirements are documents. `tools.graph hooks` installs ours at `post-commit`, `post-merge`, `post-checkout` and `post-rewrite` (rebase). Each starts a background process and always reports success. If another tool's hook is already there, it installs nothing and says so.

*Changed after the review:* the plan ran them through pre-commit, which can stop with an error on a commit that lacks the tools, and which moves unstaged edits aside while it works.

The hooks use the tools in the main folder, even for a worktree, and the lock is kept inside `.git`. Windows will not delete a folder that a program is using, so a refresh would otherwise stop git from removing the worktree.

### One refresh at a time
A refresh holds a lock that the operating system releases if it stops. A second request leaves a marker and exits; the running refresh sees the marker when it finishes and starts again. *Alternative:* queue every request; rejected because only the last one matters.

### Status compares files, not commits
The stamp holds a fingerprint of the content of every file that was copied, and one of the graph itself. Status works both out again and compares. If files change during a refresh, it builds again, up to 3 times, and otherwise shows as out of date. Committing work that is already in the graph changes nothing. *Changed during the build:* the plan also counted the commit, which would have rebuilt the same graph after every commit. The stamp also holds the time taken and any error. States: current, out of date, refreshing, failed, not built.

### Nothing leaves the PC
Only the two Graphify commands above are used. Settings whose names mark them as an AI service's key or address are removed from their environment. The test sets false keys and replaces the network functions in every process with ones that fail. Graphify follows `.gitignore`, so private notes are left out.

### Graphify becomes a pinned development package
It goes in `pyproject.toml` at exactly 0.9.132 and runs as `uv run python -m graphify`. *Alternative:* use the copy on the PC; rejected because GitHub could not test it and helpers elsewhere would not have it. A test compares the version with the one recorded for the skill in `skills-lock.json`.

### What the graph leaves out
`.graphifyignore` lists `openspec/changes/archive/`, `.agents/skills/` and `.claude/skills/`. This took the trial graph from 1,193 to 769 entries, and each requirement then appears once unless a change is editing it.

### Files

| File | Job |
|---|---|
| `tools/graph/index.py` | Finds entries and links in the graph |
| `tools/graph/links.py` | Marks the current requirements and adds our links |
| `tools/graph/fixtures.py` | Finds which pytest fixtures each test asks for |
| `tools/graph/state.py` | Copy, fingerprints, stamp, lock and status |
| `tools/graph/refresh.py` | The build, the swap and the background start |
| `tools/graph/hooks.py` | Installs the git hooks |
| `tools/graph/trace.py` | Follows a requirement down or a function up |
| `tools/graph/__main__.py` | The commands: `uv run python -m tools.graph <command>` |

### Interfaces

```python
# links.py
def add_links(graph: dict, view: View, root: Path | None = None) -> int: ...  # raises LinkError

# state.py
class Stamp(NamedTuple):  files: str; graph: str; seconds: float; error: str | None
State = Literal["current", "out of date", "refreshing", "failed", "not built"]
def fingerprint(root: Path) -> str: ...
def snapshot(root: Path, folder: Path) -> str: ...       # copies; the copy's fingerprint
def read_stamp(root: Path) -> Stamp | None: ...
def write_stamp(root: Path, stamp: Stamp) -> None: ...
def status(root: Path) -> tuple[State, str]: ...         # and a sentence about it

# refresh.py
def refresh(root: Path) -> bool: ...                     # False when a running one will repeat
def start(root: Path) -> None: ...                       # in the background

# hooks.py
def install(root: Path) -> list[Path]: ...               # raises HookError

# trace.py
class Step(NamedTuple):   depth: int; label: str; where: str
def find(graph: dict, name: str) -> list[dict]: ...      # an ID, a function, or path::name
def down(graph: dict, node: str) -> list[Step]: ...      # requirements, tests, code they call
def up(graph: dict, node: str, calls: int = 3) -> list[Step]: ...
```

`trace` prints a caution first when the status is not current.

## Risks / Trade-offs

- [A refresh gets slower as the game grows] → Git never waits for it, and `status` shows how long the last one took. If that passes 60 s, open a ticket.
- [Code that runs without a plain call, such as a property or a setup method, can be missed] → `trace` says so under its results.
- [Graphify skips folders with some names, such as `build`] → The folders chosen in #6 are checked against that list.
- [The picture loads a drawing library from the internet when it is opened] → It sends no project files. The refresh itself opens no connection.
- [The game may use another language] → Graphify reads about 30. The one chosen in #6 is checked against that list.
- [A new Graphify version could change the graph's format] → The version is pinned, and the tests build real graphs, so an upgrade that breaks something fails its own pull request.
- [About 30 more packages could each carry a fault] → `uv.lock` fixes the exact contents of each, and GitHub runs them with read-only access.
- [Tests that build real graphs take a few seconds each] → They use small projects and share one build where they can.

## Migration Plan

After the merge, run `uv sync` and `uv run python -m tools.graph hooks` once on each PC. To undo it, delete the four hooks and `graphify-out/`; nothing else depends on the graph.
