"""Backs up the owner's files to a private repository, and never a file that holds a secret.

It keeps its own store in the wiki's `.backup` folder and reads the files itself. Git's rules
in the wiki, and anything another program does with git there, therefore change nothing.
"""

import hashlib
import os
import re
import subprocess
import sys
import tempfile
from collections.abc import Collection
from fnmatch import fnmatch
from pathlib import Path

from tools.background import run_within
from tools.files import full_path
from tools.wiki.scan import Scan, ScanError, Unreadable

GH = ["gh"]
GITLEAKS = ["gitleaks"]
STORE = ".backup"
LIMIT = 50 * 1024 * 1024  # bytes; GitHub warns above this, and refuses twice as much
UNPACKED_LIMIT = 500 * 1024 * 1024  # bytes in one archive
NAME = re.compile(r"[A-Za-z0-9][\w-]*/(?!\.+$)[\w.-]+", re.ASCII)
# What can be made again, and what only says which windows are open. Paths from the top.
NOT_NEEDED = (
    *(STORE, ".git", ".vault-meta", ".trash"),
    *(".obsidian/workspace.json", ".obsidian/workspace-mobile.json"),
)
SECRET_NAMES = (
    *(".env", ".env.*", "*.pem", "*.key", "*.p12", "*.pfx", "id_rsa*", "id_ed25519*"),
    *(".git-credentials", ".mcp.json"),
)
SETTINGS = {
    "core.hooksPath": os.devnull,
    "core.longpaths": "true",
    "credential.helper": "",
    "credential.https://github.com.helper": "!gh auth git-credential",
    "push.recurseSubmodules": "no",
    "push.followTags": "false",
    "user.name": "Wiki backup",
    "user.email": "wiki-backup" + "@" + "users.noreply.github.com",
}
if sys.platform == "win32":
    SETTINGS["http.sslBackend"] = "schannel"  # Windows' own list of trusted addresses
# Git's settings on this PC could send the backup to another address, so none are read.
NO_SETTINGS = {"GIT_CONFIG_GLOBAL": "/dev/null", "GIT_CONFIG_NOSYSTEM": "1"}
QUIET = {"GIT_TERMINAL_PROMPT": "0", "GCM_INTERACTIVE": "never"}
SENT, SENDING = "refs/backup/sent", "refs/backup/sending"

Entry = tuple[str, str]  # a path, and the name git gives its content


class BackupError(RuntimeError):
    """The backup was stopped. Nothing was sent."""


def _run(
    command: list[str], folder: Path, limit: int = 60, stdin: bytes = b"", **added: str
) -> subprocess.CompletedProcess[bytes]:
    """Without settings that could point git elsewhere, or give the scanner other rules."""
    kept = {
        name: one
        for name, one in os.environ.items()
        if not name.upper().startswith(("GIT_", "GITLEAKS_"))
    }
    try:
        env = kept | NO_SETTINGS | QUIET | added
        return run_within(limit, command, cwd=folder, env=env, stdin=stdin)
    except FileNotFoundError:
        raise BackupError(f"the program {command[0]} is not installed") from None
    except subprocess.TimeoutExpired:
        raise BackupError(f"{Path(command[0]).stem} took more than {limit} s") from None


def _reason(done: subprocess.CompletedProcess[bytes]) -> str:
    lines = (done.stderr or done.stdout).decode("utf-8", "replace").strip().splitlines()
    return lines[-1] if lines else "no reason was given"


def address_of(name: str) -> str:
    return f"https://github.com/{name}.git"


class _Store:
    """A bare git repository that only the backup uses."""

    def __init__(self, wiki: Path):
        self.folder = wiki / STORE
        settings = [part for name, one in SETTINGS.items() for part in ("-c", f"{name}={one}")]
        self._git = ["git", *settings, f"--git-dir={self.folder}"]

    def git(self, *arguments: str, limit: int = 60, stdin: bytes = b"", **added: str) -> str:
        done = _run([*self._git, *arguments], self.folder, limit, stdin, **added)
        if done.returncode:
            raise BackupError(_reason(done))
        return done.stdout.decode("utf-8", "surrogateescape").strip()

    def find(self, *arguments: str) -> str:
        """The answer, or nothing if git has none."""
        done = _run([*self._git, *arguments], self.folder)
        return "" if done.returncode else done.stdout.decode("utf-8", "replace").strip()

    def last_sent(self, address: str) -> tuple[str, str]:
        """The newest version, and what the backup holds, which must be sent from here."""
        sent = self.find("rev-parse", "--verify", "--quiet", SENT)
        sending = self.find("rev-parse", "--verify", "--quiet", SENDING)
        listing = self.git("ls-remote", address, "refs/heads/main")
        held = listing.split()[0] if listing else ""
        if held and held not in (sent, sending):
            raise BackupError("the backup repository holds other work than this wiki's")
        return held or sent, held

    def files_in(self, version: str) -> dict[str, str]:
        if not version:
            return {}
        listing = self.git("ls-tree", "-r", "-z", version).split("\0")
        found = (one.split("\t", 1) for one in listing if one)
        return {path: details.split()[2] for details, path in found}

    def record(self, commit: str) -> None:
        self.git("update-ref", SENT, commit)


def connect(wiki: Path, name: str) -> None:
    """Chooses the GitHub repository for the wiki's backup."""
    if not NAME.fullmatch(name):
        raise BackupError(f"'{name}' is not the name of a GitHub repository, as OWNER/NAME")
    store = _Store(wiki)
    store.folder.mkdir(exist_ok=True)
    store.git("init", "--quiet", "--bare", str(store.folder))
    store.git("config", "backup.name", name)


def _check_private(name: str, wiki: Path) -> None:
    question = ["api", "--hostname", "github.com", f"repos/{name}", "--jq", ".private"]
    done = _run([*GH, *question], wiki)
    if done.returncode:
        raise BackupError(f"GitHub did not say whether {name} is private: {_reason(done)}")
    if done.stdout.strip() != b"true":
        raise BackupError(f"GitHub does not report {name} as private")


def _is_named(name: str, patterns: tuple[str, ...]) -> bool:
    return any(fnmatch(name.lower(), one) for one in patterns)


def _shown(path: str) -> str:
    """The path with letters that every program can write."""
    return path.encode("utf-8", "replace").decode("utf-8")


def _find_files(wiki: Path, made: Collection[str]) -> tuple[list[str], dict[str, str]]:
    """Every file to back up, and those that cannot be, each with the reason."""
    files: list[str] = []
    left_out: dict[str, str] = {}

    def reason_to_skip(one: os.DirEntry[str]) -> str | None:
        if one.is_symlink() or one.is_junction():
            return "it is a link to another place"
        if one.name.lower() == ".git":
            return "it belongs to another repository"
        if one.is_dir():
            return None
        if not one.is_file():
            return "it is not a file or folder"
        if _is_named(one.name, SECRET_NAMES):
            return "a file with this name usually holds a secret"
        return "it is over 50 MB" if one.stat().st_size > LIMIT else None

    def visit(folder: str | Path, before: str) -> None:
        try:
            with os.scandir(folder) as found:
                entries = sorted(found, key=lambda one: one.name)
        except OSError:
            if not before:
                raise BackupError("the wiki folder could not be read") from None
            left_out[before] = "the folder could not be read"
            return
        for one in entries:
            path = before + one.name
            if path in made or _is_named(path, NOT_NEEDED):
                continue
            try:
                path.encode("utf-8")
                reason = reason_to_skip(one)
            except UnicodeError:
                path, reason = _shown(path), "its name has a letter that cannot be stored"
            except OSError:
                reason = "it could not be read"
            if reason:
                left_out[path] = reason
            elif one.is_dir():
                visit(one.path, f"{path}/")
            else:
                files.append(path)

    visit(wiki, "")
    return files, left_out


def _name_of(content: bytes) -> str:
    """The name git gives this content."""
    header = f"blob {len(content)}\0".encode()
    return hashlib.sha1(header + content, usedforsecurity=False).hexdigest()


def _is_left_out(path: str, left_out: dict[str, str]) -> bool:
    """Whether the file, or a folder that it is in, was left out."""
    parts = path.split("/")
    above = ("/".join(parts[:count]) for count in range(1, len(parts)))
    return path in left_out or any(one in left_out or f"{one}/" in left_out for one in above)


def _gather(
    wiki: Path, store: _Store, held: dict[str, str], place: Path, made: Collection[str]
) -> tuple[dict[str, str], dict[str, str]]:
    """What the next version holds, and what is left out. New content is stored once scanned."""
    wiki = full_path(wiki)
    files, left_out = _find_files(wiki, made)
    copies = place / "copies"
    copies.mkdir()
    scan = Scan(place / "scan", UNPACKED_LIMIT)
    wanted: dict[str, str] = {}
    new: dict[str, Entry] = {}  # by the number of its copy
    for number, path in ((str(count), path) for count, path in enumerate(files)):
        try:
            content = (wiki / path).read_bytes()
        except OSError:
            if os.path.lexists(wiki / path):  # and not deleted a moment ago
                left_out[path] = "it could not be read"
            continue
        name = _name_of(content)
        if held.get(path) == name:
            wanted[path] = name
            continue
        try:
            scan.add(number, content, path.rpartition("/")[2])
        except Unreadable as reason:
            left_out[path] = str(reason)
            continue
        (copies / number).write_bytes(content)
        new[number] = path, name
    if new:
        found = scan.run(lambda options, at: _run([*GITLEAKS, *options], at, 900))
        for number, rules in found.items():
            path, _ = new.pop(number)
            left_out[path] = f"it holds a secret ({', '.join(sorted(rules))})"
    if new:
        paths = "\n".join((copies / number).as_posix() for number in new)
        options = ("-w", "--no-filters", "--stdin-paths")
        stored = store.git("hash-object", *options, stdin=paths.encode(), limit=900).split()
        if stored != [name for _, name in new.values()]:
            raise BackupError("a copy changed after it was scanned")
        wanted |= dict(new.values())
    # The last good version of a file that was left out stays, because it was not deleted.
    kept = {
        path: name
        for path, name in held.items()
        if path not in wanted and _is_left_out(path, left_out)
    }
    return wanted | kept, left_out


def _make_tree(store: _Store, files: dict[str, str], place: Path) -> str:
    entries = "".join(f"100644 {name}\t{path}\0" for path, name in files.items())
    index = {"GIT_INDEX_FILE": str(place / "index")}
    store.git("update-index", "-z", "--index-info", stdin=entries.encode(), **index)
    return store.git("write-tree", **index)


def _make_version(store: _Store, tree: str, after: str) -> str:
    """The new version, or the last one if nothing changed."""
    if after and store.git("rev-parse", f"{after}^{{tree}}") == tree:
        return after
    parent = ("-p", after) if after else ()
    return store.git("commit-tree", tree, *parent, "-m", "Back up the wiki")


def backup(wiki: Path, made: Collection[str] = ()) -> dict[str, str]:
    """Gives the files that were left out, each with the reason.

    The files that the update made are not needed, because it can make them again.
    """
    store = _Store(wiki)
    name = store.find("config", "backup.name") if store.folder.is_dir() else ""
    if not NAME.fullmatch(name):
        raise BackupError("no backup is set up for this wiki")
    address = address_of(name)
    _check_private(name, wiki)
    last, there = store.last_sent(address)
    held = store.files_in(last)
    with tempfile.TemporaryDirectory(prefix="wiki-backup-", ignore_cleanup_errors=True) as folder:
        place = Path(folder)
        try:
            files, left_out = _gather(wiki, store, held, place, made)
        except ScanError as error:
            raise BackupError(str(error)) from None
        if files or last:
            tree = _make_tree(store, files, place)
            for path in files.keys() - store.files_in(tree).keys():
                left_out[path] = "git cannot store a file with this name"
            commit = _make_version(store, tree, last)
            if commit != there:
                store.git("update-ref", SENDING, commit)
                _check_private(name, wiki)  # the scan may have taken minutes
                store.git("push", "--quiet", address, f"{commit}:refs/heads/main", limit=1800)
                store.record(commit)
    return dict(sorted(left_out.items()))
