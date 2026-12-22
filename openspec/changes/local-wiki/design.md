# Design

## Context

`tools/req` already reads requirements from `origin/main` and works out their links, state and history. `tools/graph` already has a lock, a background start and git hooks. The `claude-obsidian` plugin 3.1.1 is installed, and does not write from native Windows, so agents run it through WSL. See proposal.md for why.

Trials on 2026-12-22, on a throwaway wiki:

| Question | Result |
|---|---|
| Can the plugin create a wiki on the Windows drive through WSL? | Yes, in 1.8 s. It previews every file first |
| Does its health check complain about a `generated/` folder? | No. It examines only `wiki/`, and counts the others as outside its scope |
| How long do the parts of an update take? | Fetch 0.3 s, copy of `main` 0.4 s, all 30 requirements 0.5 s |
| Is the backup's name free? | Yes |

No calculations or feature docs are affected.

## Goals / Non-Goals

**Goals:** pages that are right or say they are not; notes that no tool of ours can damage; no private detail, such as the wiki's location, in this repository.

**Non-Goals:** editing a requirement from the wiki; a wiki for outside contributors; showing drafts.

## Decisions

### The location is a local git setting
`setup` checks the folder and saves it with `git config --local sumo-manager.wiki`. That setting is never committed, and every worktree shares it. Without it, as on GitHub, an update does nothing and reports success. *Alternative:* a file that git ignores; rejected because each worktree would need its own.

### Pages are made from a copy of `main`
An update fetches `main` under a private name, `refs/project-wiki/main`, because moving the owner's own `origin/main` in the background could disturb their git commands. It unpacks that version into a temporary folder with `git archive`, and makes the pages from that. The checked-out branch is never read. `Project` in `tools/req/facts.py` gains a choice of view and folder, so cards and pages use the same facts.

The page shows the text in force. If a merged plan changes that text, the approved version follows under "Approved, not built". A requirement that exists only in a merged plan has a page with that state.

If GitHub cannot be reached, the pages are made from the last known `main`, and say so.

### Room for the game's systems
*Added at the owner's request.* The wiki will also be the game's reference (#6). Each kind of page is one section in `pages.py`, which also gives its part of the home page, so a page for each system is one more section. A need's page already lists everything below it, and the owner's early ideas go in `wiki/systems/`, from where they can link to the generated pages.

### Only the update's own files are touched
`generated/.made.json` lists each page and a fingerprint of its text. A page is the update's own if its text matches the fingerprint, or if it starts with the notice that every page has. A page that the owner copied also starts with that notice, so the notice counts only for pages in the list, or when the list is lost.

| What is there | What the update does |
|---|---|
| Its own page, unchanged | Replaces or removes it |
| Its own page, edited by a person | First copies it to `inbox/Changed pages/`, then replaces or removes it |
| Anything else with a page's name | Leaves it, does not write the page, and reports a problem that names it |

A page whose text is already right is not written again, so an open page does not flicker. Before the first change, the status says that an update started and did not finish, so one that is stopped partway never looks current.

*Alternative:* replace the whole folder; rejected because a note put there by mistake would be lost.

### One status note, shown on every page
`generated/Status.md` holds the commit, the time, the result of the last update and backup, and any files left out. Every page embeds it at the top. *Changed from the foundation design,* which put the commit in each page: a failed update could then not mark the pages it failed to write.

### The card is a table with a style
Obsidian does not follow wiki links inside HTML, so the card is a Markdown table. A style file, `requirement-card.css`, gives it the dark panel, purple names and monospace values of the owner's image. Setup adds the file and switches it on in Obsidian's settings, and leaves the other settings as they are.

Links give the full path and the `.md` ending, because an ID such as `Project.1` could be read as a file ending. The requirements table is an Obsidian Base, a built-in feature that reads the properties at the top of each page. A Base cannot show the status, so `generated/Requirements.md` shows both, and the home page links to that.

### Document links are adjusted
A link to another copied document stays as it is, because the copies keep the same folder layout. A link to anything else becomes a link to that file on GitHub.

### Both updates share their start
The lock, the "run again" marker and the background start move from `tools/graph` to `tools/background.py`. The git hooks start one process, which starts the graph and wiki updates. Git therefore waits about as long as it does now, and the row "Git does not wait" is measured again.

For sessions, `.claude/settings.json` gains a `SessionStart` hook that starts the wiki update and always reports success. Agents other than Claude Code are covered by the git hooks and by `AGENTS.md`.

### The backup has its own store
*Changed after two reviews.* The first version used a git repository in the wiki itself. A reviewer showed that rules in downloaded data could then hide files, and that a file changed during the scan could be sent unscanned. The backup now keeps a separate store in the wiki's `.backup/` folder and reads the files itself. Git's settings on the PC and in the wiki, and anything the plugin does with git there, change nothing. It signs in with `gh`, the same program that says whether the repository is private.

After the pages, the update:

1. asks GitHub whether the backup repository is private, and stops the backup unless the answer is yes. It also stops if the repository holds work that did not come from this wiki;
2. copies each new or changed file to a temporary folder, except the generated pages, the plugin's working files, Obsidian's window layout, links to other places, files over 50 MB, and files whose name usually means a secret, such as `.env`;
3. scans the copies with gitleaks;
4. stores the copies that passed, asks GitHub again, because the scan can take minutes, and sends exactly that version.

Everything the backup leaves out for a reason the owner should know is named in the status. The last good version of such a file stays in the backup.

**The scan.** Gitleaks passes over many files because of their name or first bytes, such as Word and PDF files, and over a secret that lies where it splits a large file. Each file is therefore written out as plain text in small overlapping parts, wide letters such as UTF-16 are made readable, and zip, Office, tar, gz, bz2 and xz files are unpacked. Each scan also holds an invented key. If the scan does not find that key, nothing is sent.

An archive that cannot be read in full is left out and named, because nobody then knows what is in it. That covers other kinds such as 7z and rar, damaged files, passwords, and archives more than 4 deep.

**Its limit:** it cannot see text in pictures, or text packed inside a file that is not an archive, such as a PDF. Such a file is sent.

A failed backup does not stop the pages, and a failed page does not stop the backup. *Alternative:* back up only at the end of a session; rejected because it depends on someone remembering, and misses notes the owner writes in Obsidian.

GitHub Actions is switched off when the repository is created.

### Files

| File | Job |
|---|---|
| `tools/background.py` | One run at a time, repeat requests, and the background start |
| `tools/files.py` | Swaps a file in whole, and removes one |
| `tools/wiki/place.py` | Setup, and where the wiki is |
| `tools/wiki/pages.py` | Turns a copy of `main` into pages. It writes nothing |
| `tools/wiki/documents.py` | Copies documents and adjusts their links |
| `tools/wiki/requirement-card.css` | The card's look |
| `tools/wiki/update.py` | Fetch, copy, write the pages, write the status |
| `tools/wiki/backup.py` | The four backup steps |
| `tools/wiki/scan.py` | Makes each file readable for the secret scan, and runs it |
| `tools/wiki/__main__.py` | The commands: `uv run python -m tools.wiki <command>` |

### Interfaces

```python
# background.py
def control(root: Path, name: str, folder: Path | None = None) -> Path: ...  # for lock and marker
def take_turns(folder: Path, work: Callable[[], None]) -> bool: ...  # False: a running one repeats
def start(module: str, *arguments: str, home: Path = ROOT) -> None: ...
def run_within(limit: float, command: list[str], ...) -> CompletedProcess: ...  # stops children too

# place.py
def setup(root: Path, folder: Path) -> None: ...          # raises PlaceError
def wiki_of(root: Path) -> Path | None: ...               # checks the place again each time

# pages.py
class Main(NamedTuple):     copy: Path; in_force: Project; approved: Project; site: str
class Section(NamedTuple):  heading: str; lines: list[str]; pages: dict[str, str]
def pages(main: Main) -> dict[str, str]: ...              # each file's path and text

# update.py
def read_main(root: Path, revision: str, copy: Path, site: str) -> Main: ...
def update(root: Path) -> bool: ...                       # raises UpdateError

# backup.py
def connect(wiki: Path, name: str) -> None: ...           # chooses the repository, as OWNER/NAME
def backup(wiki: Path, made: Collection[str] = ()) -> dict[str, str]: ...  # files left out, and
                                                          # why; made are the update's own

# scan.py
class Scan:
    def add(self, name: str, content: bytes, file_name: str) -> None: ...  # raises Unreadable
    def run(self, scan: Callable) -> dict[str, set[str]]: ...  # rules each name broke; ScanError
```

## Risks / Trade-offs

- [A merge on GitHub's website is not seen until something happens on this PC] → The next session or git event catches it, and the status shows the commit.
- [A secret in a picture or inside a PDF] → The scan cannot see it. The repository is private, which is the second guard.
- [The secret scan flags a harmless file] → Only that file stays out of the backup, and the status names it.
- [More than 2 GB is added at once, which GitHub may refuse in one push] → The status says that the backup failed. The files then have to be added in smaller steps.
- [The backup repository is made public after notes were sent] → Later backups stop, but earlier ones would be exposed. Only the owner can change that setting.
- [The owner edits a note during a backup] → The next update sends the newer version.
- [The plugin and the update write at the same time] → They write to different folders.
- [An update of the plugin changes its layout] → The update depends only on `generated/`, so it still works.
- [The wiki slows down as requirements grow] → 1,000 pages are made in a test, which must finish within 30 s.

## Migration Plan

Setup runs once on the owner's PC, as the last group of tasks. To undo it, remove the git setting with `git config --unset sumo-manager.wiki`. The notes stay where they are.
