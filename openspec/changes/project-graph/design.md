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

### Rebuild in full, every time
A refresh runs four steps: `graphify update . --force`, add the missing links, `graphify cluster-only . --no-label` so that the picture (`graph.html`) and groups include them, then write the stamp. If the files match the stamp, it does nothing. *Alternative:* the step-by-step update, which is about 1 s quicker but drifts. *Alternative:* build without groups, then group once; rejected because it gave different links.

### Links run from parent to child
Each has the relation `derives`. Graphify already points from a requirement to its test and from a test to the code, so one direction leads from a need to code, and the reverse leads back. A requirement is matched to its place in the graph by file and ID.

Where a named test has no link, one is added with Graphify's own relation, `references`. The graph holds one link for each pair, so existing ones are left alone. A test in a language whose tests Graphify does not list by name is linked to its file.

If a requirement or an existing test cannot be matched at all, the refresh fails and names it, because a missing link would look like a requirement with no parent or no proof.

### Our own hook, through pre-commit
Graphify's hook ignores changes to documents, and requirements are documents. The hook runs at `post-commit`, `post-merge`, `post-checkout` and `post-rewrite` (rebase). It starts a separate background process and returns. Git's own settings are removed from that process, or it could act on the wrong repository.

### One refresh at a time
A refresh holds a lock that the operating system releases if it stops. A second request leaves a marker and exits; the running refresh sees the marker when it finishes and starts again. *Alternative:* queue every request; rejected because only the last one matters.

### Status compares files, not commits
Before it starts, a refresh takes a fingerprint of the content of every file that git does not ignore. Status works it out again and compares. An edit made during a refresh therefore shows as out of date, and committing work that is already in the graph does not. *Changed during the build:* the plan also counted the commit, which would have rebuilt the same graph after every commit. The stamp also holds the time taken and any error. States: current, out of date, refreshing, failed, not built.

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
| `tools/graph/links.py` | Adds the links between requirements, and the missing ones to tests |
| `tools/graph/state.py` | Fingerprint, stamp and status |
| `tools/graph/refresh.py` | The four steps, the lock and the background start |
| `tools/graph/trace.py` | Follows a requirement down or a function up |
| `tools/graph/__main__.py` | The commands: `uv run python -m tools.graph <command>` |

### Interfaces

```python
# links.py
def add_links(graph: dict, view: View) -> int: ...       # changes graph; how many; raises LinkError

# state.py
class Stamp(NamedTuple):  fingerprint: str; seconds: float; error: str | None
State = Literal["current", "out of date", "refreshing", "failed", "not built"]
def fingerprint(root: Path) -> str: ...
def read_stamp(root: Path) -> Stamp | None: ...
def write_stamp(root: Path, stamp: Stamp) -> None: ...
def status(root: Path) -> tuple[State, str]: ...         # and a sentence about it

# refresh.py
def refresh(root: Path) -> bool: ...                     # False when a running one will repeat
def start(root: Path) -> None: ...                       # in the background

# trace.py
class Step(NamedTuple):   depth: int; label: str; where: str
def find(graph: dict, name: str) -> list[dict]: ...      # an ID, a function, or path::name
def down(graph: dict, node: str) -> list[Step]: ...      # requirements, tests, code they call
def up(graph: dict, node: str, calls: int = 3) -> list[Step]: ...
```

`trace` prints a caution first when the status is not current.

## Risks / Trade-offs

- [A refresh gets slower as the game grows] → Git never waits for it, and `status` shows how long the last one took. If that passes 60 s, open a ticket.
- [For about 2 s of each refresh, the graph lacks its requirement links] → Status says refreshing until the stamp is written, and `trace` repeats that caution.
- [The game may use another language] → Graphify reads about 30. The one chosen in #6 is checked against that list.
- [A new Graphify version could change the graph's format] → The version is pinned, and the tests build real graphs, so an upgrade that breaks something fails its own pull request.
- [About 30 more packages could each carry a fault] → `uv.lock` fixes the exact contents of each, and GitHub runs them with read-only access.
- [Tests that build real graphs take a few seconds each] → They use small projects and share one build where they can.

## Migration Plan

After the merge, run `uv sync` and `pre-commit install` once on each PC. To undo it, remove the hook and delete `graphify-out/`; nothing else depends on the graph.
