"""Updates the wiki's generated pages from GitHub's main branch, and backs up the rest."""

import io
import json
import re
import subprocess
import tarfile
import tempfile
from datetime import datetime
from pathlib import Path
from typing import NamedTuple

from tools.background import control, take_turns
from tools.files import replace_file
from tools.gitread import as_text, git
from tools.req.facts import Project
from tools.req.history import MAIN
from tools.req.views import disk_source, main_view, working_view
from tools.wiki import GENERATED
from tools.wiki.backup import backup
from tools.wiki.pages import STATUS, Main, pages
from tools.wiki.place import wiki_of

MADE = f"{GENERATED}/.made.json"
FETCH_LIMIT = 60  # seconds
IN_THE_WAY = "you have a file with this page's name, so the page was not written"


class UpdateError(RuntimeError):
    """Part of an update failed. The status note says which part."""


class Outcome(NamedTuple):
    commit: str | None = None  # what the pages match
    checked: str = ""
    pages: str | None = None  # why they were not updated
    backup: str | None = None  # why there was none
    backed_up: str | None = None  # when it last worked
    left_out: dict[str, str] = {}  # noqa: RUF012
    files: tuple[str, ...] = ()  # every file the update has made


def read_outcome(wiki: Path) -> Outcome | None:
    try:
        found = json.loads((wiki / MADE).read_text(encoding="utf-8"))
        return Outcome(**found | {"files": tuple(found["files"])})
    except (OSError, KeyError, TypeError, ValueError):
        return None


def read_main(root: Path, revision: str, copy: Path, site: str) -> Main:
    """Copies the files of one version, and reads the requirements in them."""
    with tarfile.open(fileobj=io.BytesIO(git(root, "archive", revision))) as archive:
        archive.extractall(copy, filter="data")
    source = disk_source(copy)
    return Main(
        copy,
        Project(root, files=copy, view=main_view(source)),
        Project(root, files=copy, view=working_view(source)),
        site,
    )


def _now() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M")


def _site(root: Path) -> str:
    address = as_text(git(root, "remote", "get-url", "origin")).strip()
    found = re.fullmatch(r"(?:https://|git@)github\.com[/:](.+?)(?:\.git)?/?", address)
    return f"https://github.com/{found[1]}" if found else address.removesuffix(".git")


def _fetch(root: Path) -> None:
    command = ["git", "-C", str(root), "fetch", "--quiet", "--no-tags", "--no-write-fetch-head"]
    try:
        subprocess.run(
            [*command, "origin", f"+refs/heads/main:refs/remotes/{MAIN}"],
            check=True,
            capture_output=True,
            timeout=FETCH_LIMIT,
        )
    except subprocess.TimeoutExpired:
        raise UpdateError(f"GitHub could not be reached within {FETCH_LIMIT} s") from None
    except subprocess.CalledProcessError as error:
        lines = as_text(error.stderr).strip().splitlines() or ["no reason was given"]
        raise UpdateError(f"GitHub could not be reached: {lines[0]}") from None


def status_note(outcome: Outcome, site: str) -> str:
    """Shown at the top of every page."""
    commit = outcome.commit
    version = f"[{commit[:7]}]({site}/commit/{commit})" if commit else "nothing yet"
    problems = [
        *([f"The pages: {outcome.pages}."] if outcome.pages else []),
        *([f"The backup of your notes: {outcome.backup}."] if outcome.backup else []),
    ]
    if problems:
        lines = ["[!warning] The last update did not finish", *problems]
        lines.append(f"These pages match {version}. Checked {outcome.checked}.")
    else:
        lines = [f"[!success] Matches GitHub at {version}, checked {outcome.checked}"]
    if outcome.left_out:
        lines += ["Left out:", ""]
        lines += [f"- `{path}`: {reason}" for path, reason in outcome.left_out.items()]
        lines.append("")
    saved = f"Your notes were last backed up: {outcome.backed_up or 'never'}."
    lines.append(f"{saved} Write in your notes, because each update replaces this page.")
    return "\n".join(f"> {line}".rstrip() for line in lines) + "\n"


class _Writer:
    """Writes and removes only files that an update made."""

    def __init__(self, wiki: Path):
        self.wiki = wiki
        self.outcome = read_outcome(wiki) or Outcome()

    def save(self, site: str, **changed: object) -> None:
        self.outcome = self.outcome._replace(**changed)
        (self.wiki / GENERATED).mkdir(exist_ok=True)
        text = json.dumps(self.outcome._asdict(), indent=1, ensure_ascii=False) + "\n"
        replace_file(self.wiki / MADE, text.encode())
        replace_file(self.wiki / STATUS, status_note(self.outcome, site).encode())

    def write(self, made: dict[str, str], commit: str, site: str) -> dict[str, str]:
        """Gives the pages that a file of the owner's stands in the way of."""
        ours = set(self.outcome.files)
        content = {path: text.encode() for path, text in made.items()}
        changed, in_the_way = [], {}
        for path, text in content.items():
            file = self.wiki / path
            if file.exists() and (not file.is_file() or file.read_bytes() != text):
                if path in ours and file.is_file():
                    changed.append(path)
                else:
                    in_the_way[path] = IN_THE_WAY
            elif not file.exists():
                changed.append(path)
        wanted = set(content) - set(in_the_way)
        gone = ours - set(content)
        if changed or gone:
            # Recorded first, so that an update that is stopped partway leaves no strays.
            reason = f"an update to {commit[:7]} started at {_now()} and did not finish"
            self.save(site, pages=reason, checked=_now(), files=tuple(sorted(ours | wanted)))
        for path in changed:
            file = self.wiki / path
            file.parent.mkdir(parents=True, exist_ok=True)
            replace_file(file, content[path])
        for path in gone:
            self._remove(path)
        files = tuple(sorted(wanted))
        self.save(site, commit=commit, checked=_now(), pages=None, files=files)
        return in_the_way

    def _remove(self, path: str) -> None:
        top = self.wiki / GENERATED
        file = self.wiki / path
        if not file.resolve().is_relative_to(top.resolve()):
            return  # the list was changed by something else
        file.unlink(missing_ok=True)
        for folder in file.parents:
            if folder == top or not folder.exists() or any(folder.iterdir()):
                break
            folder.rmdir()


def _update_once(root: Path) -> None:
    wiki = wiki_of(root)
    if wiki is None:
        return
    writer = _Writer(wiki)
    site = _site(root)
    problems: dict[str, str | None] = {"pages": None, "backup": None}
    left_out: dict[str, str] = {}
    try:
        problem = None
        try:
            _fetch(root)
        except UpdateError as error:  # the pages can still show what is known of main
            problem = str(error)
        commit = as_text(git(root, "rev-parse", "--verify", f"{MAIN}^{{commit}}")).strip()
        with tempfile.TemporaryDirectory(
            prefix="project-wiki-", ignore_cleanup_errors=True
        ) as place:
            made = pages(read_main(root, commit, Path(place) / "main", site))
        left_out |= writer.write(made, commit, site)
        problems["pages"] = problem
    except Exception as error:
        problems["pages"] = str(error) or type(error).__name__
    done = {}
    try:
        left_out |= backup(wiki)
        done["backed_up"] = _now()
    except Exception as error:
        problems["backup"] = str(error) or type(error).__name__
    writer.save(site, checked=_now(), left_out=left_out, **problems, **done)
    if found := [one for one in problems.values() if one]:
        raise UpdateError("; ".join(found))


def update(root: Path) -> bool:
    """Gives False when an update is already running, which will then run again."""
    return take_turns(control(root, "project-wiki"), lambda: _update_once(root))
