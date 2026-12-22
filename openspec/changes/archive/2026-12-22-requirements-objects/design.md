# Design

## Context

There are 11 requirements in `openspec/specs/`, written to the format in `openspec/config.yaml` and checked by hand. OpenSpec owns those files: a change holds its edits in `openspec/changes/<name>/specs/`, and archiving merges them. The Fantasy Football App has a tested parser for a similar format, and its ideas are reused; its number-only IDs, shrinking exceptions list and dated reviews are not.

A scratch trial on 2026-12-22 confirmed that OpenSpec accepts and archives a change that updates only a link's `@` number, one that raises a revision, and one that renames a requirement (its new text goes under the new name).

No calculations or feature docs are affected. `docs/requirements.md` is the standard itself, not a feature doc.

## Goals / Non-Goals

**Goals:** one parser that every command uses; results that are the same on the PC and on GitHub; no outside packages.

**Non-Goals:** judging whether a requirement is wise, or whether a tolerance is right. Reviewers do that.

## Decisions

### Views
The tool never edits specs. It loads them in **views**:
- **Main view:** `openspec/specs/` alone. Every rule applies.
- **Change view:** the main specs with one active change applied: added, modified, removed and renamed requirements. Suspect links, re-opened evidence and planned evidence are listed but do not fail.
- **Working view:** all active changes applied. `show`, `impact`, `list` and `export` use it.

The check runs the main view and each change view, and fails if two active changes add the same ID. *Alternative:* check only the working view; rejected because one change could hide another's mistake.

### Revisions
`openspec/requirements.lock.json` holds each main-spec requirement's revision and a fingerprint of its statement and scenarios, with spacing ignored. A requirement whose fingerprint differs from the lock needs a revision exactly 1 higher; one whose fingerprint is the same needs the same revision. `lock` rewrites the file after an archive, and refuses while any other rule is broken. *Alternative:* compare with git history; rejected because it fails on partial copies of the repository.

### State and history
Both come from `origin/main`, read through git without switching branches. The tool finds the merge that first brought in each revision and takes the pull request's number from the merge message. With no `origin/main`, it says "state unknown". `check` never needs it.

### Test results
The tool reads every JUnit XML file in `test-results/`, which git ignores. Most languages' test tools can write this format. `uv run pytest` writes it by default from now on. Cases of one test are combined: any failure is a failure, and a test with only skipped cases counts as not run.

### Existence of a named test
For a Python file, the named function must be in it. For any other language, the name must appear in the file. This is loose, but the test report shows whether it really ran.

### Rules checked

| Group | Rules |
|---|---|
| Statement | exactly one SHALL; no SHALL NOT; no banned term; a unit after every number; at least one scenario with WHEN and THEN |
| ID | well formed; unique; not retired; sits under its primary parent; a removed ID is listed as retired |
| Links | parents separated by semicolons; every parent exists; primary first; no loops; reviewed revision given and not above the parent's |
| Evidence | known method; revision given and not above the requirement's; named test exists; checklist row exists, names this requirement and revision, and has a date; a need says Children and has at least one |
| Open items | a Gap has a TBR line with a date that has not passed |
| Fields | criticality is High, Medium or Low; revision is a whole number from 1 |
| Lock | text and revision agree with the lock |
| Approval | every High requirement an active change adds or revises is named in its proposal |

### Files

| File | Job |
|---|---|
| `tools/req/model.py` | Data types, and the parser for specs and changes |
| `tools/req/views.py` | Builds the main, change and working views |
| `tools/req/status.py` | Suspect links, upstream suspects, re-opened evidence, families |
| `tools/req/rules.py` | The rules in the table above |
| `tools/req/lock.py` | Fingerprints and the lock file |
| `tools/req/records.py` | Reads the glossary, retired list and checklist |
| `tools/req/results.py` | Reads test reports |
| `tools/req/history.py` | State and history from git |
| `tools/req/facts.py` | Brings together everything known about one requirement |
| `tools/req/cards.py` | Text for `show`, `impact` and `list` |
| `tools/req/export.py` | The JSON document |
| `tools/req/__main__.py` | The commands: `uv run python -m tools.req <command>` |

### Interfaces

```python
# model.py
class Link(NamedTuple):       parent: str; reviewed: int | None
class Evidence(NamedTuple):   method: str; text: str; tests: tuple[str, ...]; row: str | None
                              confirmed: int | None; planned: bool      # tests: "path::name"
class Scenario(NamedTuple):   name: str; text: str
@dataclass(frozen=True)
class Requirement:
    id: str; title: str; statement: str; rationale: str; links: tuple[Link, ...]
    evidence: Evidence | None; criticality: str; revision: int | None; tbr: str
    scenarios: tuple[Scenario, ...]; capability: str; path: str; line: int; change: str | None
@dataclass(frozen=True)
class Delta:
    change: str; added: tuple[Requirement, ...]; modified: tuple[Requirement, ...]
    removed: tuple[str, ...]; renamed: tuple[tuple[str, str], ...]      # headings
def parse_spec(text: str, capability: str, path: str) -> list[Requirement]: ...
def parse_delta(text: str, capability: str, path: str, change: str) -> Delta: ...

# views.py
Source = Callable[[], dict[str, str]]                       # path -> text, from disk or a git revision
def disk_source(root: Path) -> Source: ...
def git_source(root: Path, revision: str) -> Source: ...
@dataclass(frozen=True)
class View:  requirements: dict[str, Requirement]; duplicates: tuple[Requirement, ...]; change: str | None
def main_view(source: Source) -> View: ...
def change_views(source: Source) -> list[View]: ...
def working_view(source: Source) -> View: ...

# status.py
def children(view: View, id: str) -> list[Requirement]: ...            # every parent link counts
def ancestors(view: View, id: str) -> list[tuple[int, Requirement]]: ...
def descendants(view: View, id: str) -> list[tuple[int, Requirement]]: ...
def suspect_parents(view: View, id: str) -> list[str]: ...
def is_upstream_suspect(view: View, id: str) -> bool: ...
def is_reopened(view: View, id: str) -> bool: ...

# rules.py
class Break(NamedTuple):  id: str; path: str; line: int; rule: str; message: str; blocking: bool
def check(root: Path, today: date) -> list[Break]: ...

# lock.py
def fingerprint(requirement: Requirement) -> str: ...
def read_lock(root: Path) -> dict[str, tuple[int, str]]: ...
def write_lock(root: Path) -> None: ...

# results.py
Result = Literal["pass", "fail", "not run"]
def read_results(root: Path) -> dict[str, Result]: ...                 # keyed "path::name"

# history.py
class Event(NamedTuple):  revision: int; date: str; pull_request: int | None
def state(root: Path, requirement: Requirement) -> str: ...
def events(root: Path) -> dict[str, list[Event]]: ...
```

### The card
Rows and columns follow the owner's reference image. In a terminal, field names are purple, values bright and notes grey; color is left out when the output goes to a file or `NO_COLOR` is set. The wiki step gives the same card its full look.

## Risks / Trade-offs

- [The "unit after every number" rule could flag fair wording] → It accepts any word or symbol after a number, and ignores numbers inside IDs, dates and code. It catches only a bare number.
- [A Gap's date can pass and fail an unrelated pull request] → Intended: an overdue promise should stop work. The message says which one, and moving the date is a visible edit.
- [Reading history gets slower as the project grows] → Only merges that touched specs are read, in one pass, and only by the commands that show history.
- [Someone could edit the lock by hand] → The edit is visible in the pull request, and the tool rejects a lock that does not match the text.

## Migration Plan

The 11 existing requirements are checked first. Any that break a rule are fixed in this change if only a field is wrong; if a statement would have to change, work stops and the owner is asked. The first lock is then written.
