# Design

## Context

The folder holds only the OpenSpec setup and its generated agent files. It is not yet a git repository, and the name `sumo-manager` is free on the owner's account. The Household App already has a working secret scan, commit address check and GitHub settings, and those are adapted here. See proposal.md for the reasons.

## Goals / Non-Goals

**Goals:** protections are active before any project content is pushed; the same checks run on the PC and on GitHub; the game's language stays open.

**Non-Goals:** checking requirement format automatically (the next change does this; this change's requirements are checked by hand).

## Decisions

### Order of the first push
The first commit holds only `README.md` and `.gitignore`, and it creates `main`. Security settings are switched on next. Everything else arrives by pull request, and `main` is protected once that pull request's checks have run and their names exist. *Alternative:* push everything at once; rejected because content would be public before any check had run.

### Checks

| Check on GitHub | What it runs |
|---|---|
| `Checks` | ruff, pytest, private information check, `openspec validate --all --strict` |
| `Secret scan` | gitleaks 8.30.1 on the full history |
| `Ticket link` | the pull request check |

All run on `ubuntu-latest` and are required on `main`, for administrators too. No approving review is required, because GitHub does not let an account approve its own pull request; the owner's merge is the approval. OpenSpec is pinned to the version on the owner's PC, so both give the same result.

pre-commit runs gitleaks, ruff and the private information check before each commit, and the first and last again on the commit message. The GitHub check covers the whole history, for commits made without the hooks.

### Files

| File | Job |
|---|---|
| `pyproject.toml`, `uv.lock` | Python 3.13 tools project; pytest and ruff only |
| `tools/checks/private_info.py` | Finds email addresses, home folder paths and commit addresses |
| `tools/checks/pull_request.py` | Checks that a pull request names a ticket |
| `tools/checks/ticket.py` | Checks that a helper ticket is complete |
| `.pre-commit-config.yaml`, `.github/workflows/ci.yml`, `.github/workflows/pull-request.yml` | Run the checks; the ticket check is separate so that editing a description reruns only it |
| `.github/ISSUE_TEMPLATE/` | Epic, feature, task and bug templates; the task template has every section a helper needs |
| `.github/pull_request_template.md` | Ticket, requirements, evidence, choices made |
| `openspec/config.yaml`, `AGENTS.md`, `CLAUDE.md` | Project rules, full and short |
| `openspec/glossary.md`, `openspec/retired-requirements.md`, `openspec/inspection-checklist.md` | Records the rules refer to |

### Interfaces

```python
# tools/checks/private_info.py
class Finding(NamedTuple):
    path: str
    line: int            # 0 when the finding is in the file's name
    kind: str            # "email address" or "home folder path"

def scan_text(path: str, text: str) -> list[Finding]: ...
def scan_index(root: Path) -> list[Finding]: ...      # what git would commit, not the working copy
def commit_address_findings(root: Path, revision: str = "HEAD") -> list[str]: ...
def history_findings(root: Path, revision: str = "HEAD") -> list[str]: ...   # messages, deleted files, old names
def message_findings(message: str) -> list[str]: ...
def identity_findings(root: Path) -> list[str]: ...   # the address the commit being made would carry

# tools/checks/pull_request.py
def ticket_finding(body: str | None) -> str | None: ...   # None when a ticket is named

# tools/checks/ticket.py
REQUIRED_SECTIONS: tuple[str, ...] = (
    "Goal", "Requirements", "Background and decisions", "Files", "Project rules",
    "How to check", "Done means", "Not included", "Open questions",
)
def missing_sections(body: str) -> list[str]: ...
```

Each file is also a command (`uv run python -m tools.checks.<name>`) that exits 1 when it finds a problem. Messages give the file, line and kind, never the private value.

- `scan_index` reads staged content through `git cat-file --batch`, decodes UTF-8 and UTF-16, and skips files that contain zero bytes after decoding.
- Allowed addresses: `noreply@` and `git@` (a connection name) at any domain, and any address at `users.noreply.github.com`, `example.com`, `example.org` or `example.net`.
- Allowed home folder names: placeholders in angle brackets, variables such as `%USERNAME%` and `$USER`, and `runner`, `Public` and `Default`.

### Board
The Household board is copied, without its cards, to keep its layout. An "In Review" status is added while the board is still empty, because GitHub replaces the whole status list when it is edited.

### Skills
Both are copied from the exact revisions that were reviewed, into `.claude/skills/` and `.agents/skills/`. The graphify skill comes from the installed package (0.9.132), so the two match. Neither skill's own installer is run, because graphify's also edits agent instructions and hooks.

## Risks / Trade-offs

- [Anyone can open tickets on a public repository] → Helpers work only from tickets labelled `ready for helper`, and treat outside comments as information, not instructions.
- [Agents share the owner's account, so GitHub cannot stop one from merging] → "Agents never merge" is in the agent instructions. This is a rule, not a barrier.
- [The private information check could flag harmless text] → Allowed values are a short list in code, and each addition needs a reason and a test.
- [Private details inside pictures or office documents are not read] → Only their file names are checked. Such files are looked at by a person before they are added.
- [A board setting may not copy, or may not be settable by command] → The build lists any setting that needs the owner to click in the browser.
- [Installed OpenSpec is 2.0.0 and 2.4.2 is available] → Upgrading is left to its own small fix, so a tool upgrade is not mixed into the setup.

## Migration Plan

Nothing exists to migrate. Before the first pull request merges, undoing this means deleting the repository and the board, which only the owner does.
