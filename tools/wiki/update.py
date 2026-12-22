"""Updates the wiki's generated pages from GitHub's main branch, and backs up the rest."""

import hashlib
import io
import json
import re
import subprocess
import tarfile
import tempfile
from datetime import datetime
from pathlib import Path
from typing import NamedTuple

from tools.background import control, run_within, take_turns
from tools.files import remove_file, replace_file
from tools.gitread import as_text, git
from tools.req.facts import Project
from tools.req.history import MAIN
from tools.req.views import disk_source, main_view, working_view
from tools.wiki import GENERATED
from tools.wiki.backup import backup
from tools.wiki.pages import NOTICE, STATUS, TABLE, TABLE_MARK, Main, pages
from tools.wiki.place import PlaceError, chosen_folder, wiki_of

MADE = f"{GENERATED}/.made.json"
KEPT = "inbox/Changed pages"  # copies of pages that the owner changed
KNOWN = "refs/project-wiki/main"  # the owner's own copy of main is not moved
FETCH_LIMIT = 60  # seconds
STATUS_STARTS = ("> [!success] Matches GitHub at", "> [!warning] The last update did not finish")
PROPERTIES = re.compile(rb"\A---\r?\n.*?\n---\r?\n", re.DOTALL)


class UpdateError(RuntimeError):
    """Part of an update failed. The status note says which part."""


class Outcome(NamedTuple):
    commit: str | None = None  # what the pages match
    checked: str = ""
    pages: str | None = None  # why they were not updated
    backup: str | None = None  # why there was none
    backed_up: str | None = None  # when it last worked
    left_out: dict[str, str] = {}  # noqa: RUF012
    site: str = ""  # the repository's address on GitHub
    files: dict[str, str] = {}  # noqa: RUF012  # each page, and the fingerprint of its text
    coming: dict[str, str] = {}  # noqa: RUF012  # the same, for an update that is writing


def read_outcome(wiki: Path) -> Outcome | None:
    try:
        found = json.loads((wiki / MADE).read_text(encoding="utf-8"))
        return Outcome(**found | {"files": dict(found["files"])})
    except (OSError, KeyError, TypeError, ValueError):
        return None


def read_main(root: Path, revision: str, copy: Path, site: str) -> Main:
    """Copies the files of one version, and reads the requirements in them."""
    with tarfile.open(fileobj=io.BytesIO(git(root, "archive", revision))) as archive:
        archive.extractall(copy, filter="data")
    source = disk_source(copy)
    return Main(
        copy,
        Project(root, files=copy, view=main_view(source), main=revision),
        Project(root, files=copy, view=working_view(source), main=revision),
        site,
    )


def _now() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M")


def _without_password(text: str) -> str:
    return re.sub(r"(\w://)[^/\s]*@", r"\1", text)


def _reason(error: subprocess.CalledProcessError) -> str:
    lines = as_text(error.stderr or b"").strip().splitlines() or ["no reason was given"]
    return _without_password(lines[0])


def _site(root: Path) -> str:
    try:
        address = as_text(git(root, "remote", "get-url", "origin")).strip()
    except subprocess.CalledProcessError as error:
        raise UpdateError(f"the address of GitHub is not known: {_reason(error)}") from None
    address = _without_password(address)
    found = re.fullmatch(r"(?:https://|ssh://|git@)github\.com[/:](.+?)(?:\.git)?/?", address)
    return f"https://github.com/{found[1]}" if found else address.removesuffix(".git")


def _fetch(root: Path) -> None:
    command = ["git", "-C", str(root), "fetch", "--quiet", "--no-tags", "--no-write-fetch-head"]
    try:
        refs = ["--refmap=", "origin", f"+refs/heads/main:{KNOWN}"]
        run_within(FETCH_LIMIT, [*command, *refs]).check_returncode()
    except subprocess.TimeoutExpired:
        raise UpdateError(f"GitHub could not be reached within {FETCH_LIMIT} s") from None
    except subprocess.CalledProcessError as error:
        raise UpdateError(f"GitHub could not be reached: {_reason(error)}") from None


def _newest(root: Path) -> str | None:
    """The newest version of main that this PC has."""
    for one in (KNOWN, MAIN):
        try:
            found = git(root, "rev-parse", "--verify", "--quiet", f"{one}^{{commit}}")
        except subprocess.CalledProcessError:
            continue
        return as_text(found).strip()
    return None


def status_note(outcome: Outcome) -> str:
    """Shown at the top of every page."""
    commit = outcome.commit
    version = f"[{commit[:7]}]({outcome.site}/commit/{commit})" if commit else "nothing yet"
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
        lines += ["Not in the backup:", ""]
        lines += [f"- `{path}`: {reason}" for path, reason in outcome.left_out.items()]
        lines.append("")
    saved = f"Your notes were last backed up: {outcome.backed_up or 'never'}."
    lines.append(f"{saved} Write in your notes, because each update replaces this page.")
    return "\n".join(f"> {line}".rstrip() for line in lines) + "\n"


def _fingerprint(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()


class _Writer:
    """Writes and removes only what an update made. What the owner changed is kept first."""

    def __init__(self, wiki: Path):
        self.wiki = wiki
        found = read_outcome(wiki)
        self.is_list_lost = found is None
        self.outcome = found or Outcome()

    def _read(self, path: str) -> bytes | None:
        file = self.wiki / path
        return file.read_bytes() if file.is_file() else None

    def _is_unchanged(self, path: str, content: bytes) -> bool:
        known = (self.outcome.files.get(path), self.outcome.coming.get(path))
        return _fingerprint(content) in known

    def _is_ours(self, path: str, content: bytes) -> bool:
        """Known by its text, or if the owner edited it, by the list and its first line.

        A page that the owner copied has that line too, but is not in the list.
        """
        if self._is_unchanged(path, content):
            return True
        if path not in self.outcome.files and not self.is_list_lost:
            return False
        if path == TABLE:  # Obsidian removes the first line when a column is moved
            return path in self.outcome.files or content.startswith(TABLE_MARK.encode())
        return PROPERTIES.sub(b"", content, count=1).startswith(NOTICE.encode())

    def _can_hold(self, path: str) -> bool:
        """Whether a page can be here, without following a link out of the folder."""
        file, top = self.wiki / path, self.wiki.resolve() / GENERATED
        if not file.parent.resolve().is_relative_to(top) or file.is_dir() or file.is_symlink():
            return False
        above = file.parents[: len(file.relative_to(self.wiki).parts) - 1]
        return all(one.is_dir() for one in above if one.exists())

    def _keep(self, path: str, content: bytes) -> None:
        """Copies a page that the owner changed to their own notes."""
        name, folder = Path(path), self.wiki / KEPT
        folder.mkdir(parents=True, exist_ok=True)
        day = datetime.now().strftime("%Y-%m-%d")
        count = 1
        while (place := folder / f"{name.stem} {day} {count}{name.suffix}").exists():
            count += 1
        about = f"> [!note] Your changed copy of `{path}`, kept when an update replaced it"
        replace_file(place, content.replace(NOTICE.encode(), about.encode(), 1))

    def _is_status_ours(self) -> bool:
        content = self._read(STATUS)
        starts = tuple(one.encode() for one in STATUS_STARTS)
        return not (self.wiki / STATUS).exists() or bool(content and content.startswith(starts))

    def save(self, **changed: object) -> None:
        before = status_note(self.outcome).encode()
        self.outcome = self.outcome._replace(**changed)
        (self.wiki / GENERATED).mkdir(exist_ok=True)
        text = json.dumps(self.outcome._asdict(), indent=1, ensure_ascii=False) + "\n"
        replace_file(self.wiki / MADE, text.encode())
        if self._is_status_ours():
            content, new = self._read(STATUS), status_note(self.outcome).encode()
            if content and content not in (before, new):
                self._keep(STATUS, content)
            replace_file(self.wiki / STATUS, new)

    def _written(self) -> dict[str, str]:
        """What each page has, where the last update was stopped partway."""
        return self.outcome.files | {
            path: one
            for path, one in self.outcome.coming.items()
            if self._can_hold(path)
            and (content := self._read(path)) is not None
            and _fingerprint(content) == one
        }

    def _found(self) -> dict[str, str]:
        """The pages that are there, when the list of them was lost."""
        if not self.is_list_lost:
            return {}
        files = (self.wiki / GENERATED).rglob("*.md")
        found = (file.relative_to(self.wiki).as_posix() for file in files)
        return {
            path: ""  # the text is not known, so a copy is kept
            for path in found
            if path != STATUS
            and self._can_hold(path)
            and self._is_ours(path, self._read(path) or b"")
        }

    def _stale(self, wanted: dict[str, bytes]) -> list[str]:
        """Pages of an older version."""
        return [
            path
            for path in self.outcome.files
            if path not in wanted
            and self._can_hold(path)
            and (content := self._read(path)) is not None
            and self._is_ours(path, content)
        ]

    def write(self, made: dict[str, str], commit: str, problem: str | None) -> None:
        """The problem is why these may not be the newest pages."""
        if not self._is_status_ours():
            raise UpdateError(f"{STATUS} is your own file, so no page was written")
        self.outcome = self.outcome._replace(files=self._found() | self._written())
        content = {path: text.encode() for path, text in made.items()}
        coming = {path: _fingerprint(text) for path, text in content.items()}
        stale = self._stale(content)
        if stale or any(self._read(path) != text for path, text in content.items()):
            # Said first, so that an update that is stopped partway is not called current.
            reason = f"an update to {commit[:7]} started at {_now()} and did not finish"
            self.save(pages=reason, checked=_now(), coming=coming)
        for path in stale:
            self._remove(path)
        in_the_way = [path for path, text in content.items() if not self._put(path, text)]
        if in_the_way:
            shown = ", ".join(in_the_way[:5]) + (" and others" if len(in_the_way) > 5 else "")
            reason = f"you have files with the names of pages, so these were not written: {shown}"
            problem = f"{problem}; {reason}" if problem else reason
        files = {path: one for path, one in coming.items() if path not in in_the_way}
        self.save(commit=commit, checked=_now(), pages=problem, files=files, coming={})

    def _put(self, path: str, text: bytes) -> bool:
        """Gives False if something of the owner's is there."""
        if not self._can_hold(path):
            return False
        content = self._read(path)
        if content == text:
            return True
        if content is not None:
            if not self._is_ours(path, content):
                return False
            if not self._is_unchanged(path, content):
                self._keep(path, content)
        file = self.wiki / path
        file.parent.mkdir(parents=True, exist_ok=True)
        replace_file(file, text)
        return True

    def _remove(self, path: str) -> None:
        file, top = self.wiki / path, self.wiki / GENERATED
        content = self._read(path)
        if content is not None and not self._is_unchanged(path, content):
            self._keep(path, content)
        remove_file(file)
        for folder in file.parents:
            if folder == top or any(folder.iterdir()):
                break
            folder.rmdir()


def _update_pages(root: Path, writer: _Writer) -> None:
    writer.outcome = writer.outcome._replace(site=_site(root))
    problem = None
    try:
        _fetch(root)
    except UpdateError as error:  # the pages can still show what is known of main
        problem = str(error)
    commit = _newest(root)
    if commit is None:
        raise UpdateError(problem or "GitHub has no main branch")
    with tempfile.TemporaryDirectory(prefix="project-wiki-", ignore_cleanup_errors=True) as place:
        made = pages(read_main(root, commit, Path(place) / "main", writer.outcome.site))
    writer.write(made, commit, problem)


def _say_refused(folder: Path | None, reason: str) -> None:
    """The pages of a wiki that is no longer accepted would otherwise look current."""
    if folder and read_outcome(folder):
        _Writer(folder).save(checked=_now(), pages=reason, backup="it was not tried")


def _update_once(root: Path) -> None:
    try:
        wiki = wiki_of(root)
    except PlaceError as error:
        _say_refused(chosen_folder(root), str(error))
        raise
    if wiki is None:
        return
    writer = _Writer(wiki)
    try:
        _update_pages(root, writer)
        problem = writer.outcome.pages
    except Exception as error:
        problem = str(error) or type(error).__name__
    try:
        made = {MADE, STATUS, *writer.outcome.files, *writer.outcome.coming}
        result = {"backup": None, "left_out": backup(wiki, made), "backed_up": _now()}
    except Exception as error:
        result = {"backup": str(error) or type(error).__name__}
    writer.save(checked=_now(), pages=problem, **result)
    if found := [one for one in (problem, result["backup"]) if one]:
        raise UpdateError("; ".join(found))


def update(root: Path) -> bool:
    """Gives False when an update is already running, which will then run again."""
    return take_turns(control(root, "project-wiki"), lambda: _update_once(root))
