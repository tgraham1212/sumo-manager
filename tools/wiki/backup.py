"""Backs up the owner's files to a private repository, and never a file that holds a secret.

It keeps its own store in the wiki's `.backup` folder and reads the files itself. Git's rules
in the wiki, and anything another program does with git there, therefore change nothing.
"""

import hashlib
import os
import re
import subprocess
import tempfile
from fnmatch import fnmatch
from pathlib import Path

from tools.wiki import GENERATED
from tools.wiki.scan import Scan, ScanError, TooBig

GH = ["gh"]
GITLEAKS = ["gitleaks"]
STORE = ".backup"
LIMIT = 50 * 1024 * 1024  # bytes; GitHub warns above this, and refuses twice as much
UNPACKED_LIMIT = 500 * 1024 * 1024  # bytes in one archive
NAME = re.compile(r"[A-Za-z0-9][\w-]*/(?!\.+$)[\w.-]+", re.ASCII)
# What can be made again, and what only says which windows are open. Paths from the top.
NOT_NEEDED = (GENERATED, STORE, ".git", ".vault-meta", ".trash", ".obsidian/workspace*.json")
SECRET_NAMES = (
    *(".env", ".env.*", "*.pem", "*.key", "*.p12", "*.pfx", "id_rsa*", "id_ed25519*"),
    *(".git-credentials", ".mcp.json"),
)
SETTINGS = {
    "core.hooksPath": os.devnull,
    "core.longpaths": "true",
    "push.recurseSubmodules": "no",
    "push.followTags": "false",
    "user.name": "Wiki backup",
    "user.email": "wiki-backup" + "@" + "users.noreply.github.com",
}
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
        return subprocess.run(
            command,
            cwd=folder,
            env=kept | {"GIT_TERMINAL_PROMPT": "0", "GCM_INTERACTIVE": "never"} | added,
            input=stdin,
            capture_output=True,
            timeout=limit,
        )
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

    def last_sent(self, address: str) -> str:
        """The newest version in the backup, which must be one that was sent from here."""
        sent = self.find("rev-parse", "--verify", "--quiet", SENT)
        sending = self.find("rev-parse", "--verify", "--quiet", SENDING)
        listing = self.git("ls-remote", address, "refs/heads/main")
        held = listing.split()[0] if listing else ""
        if held and held not in (sent, sending):
            raise BackupError("the backup repository holds other work than this wiki's")
        return held or sent

    def files_in(self, commit: str) -> dict[str, str]:
        if not commit:
            return {}
        listing = self.git("ls-tree", "-r", "-z", commit).split("\0")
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


def _check_address(store: _Store, address: str) -> None:
    """Git can be told to replace the start of an address, and would then send elsewhere."""
    rules = store.find("config", "--get-regexp", "-z", r"^url\..*\.(push)?insteadof$")
    for rule in filter(None, rules.split("\0")):
        if address.startswith(rule.partition("\n")[2]):
            raise BackupError("a git setting on this PC would change the backup's address")


def _is_named(name: str, patterns: tuple[str, ...]) -> bool:
    return any(fnmatch(name.lower(), one) for one in patterns)


def _find_files(wiki: Path) -> tuple[list[str], dict[str, str]]:
    """Every file to back up, and those that cannot be, each with the reason."""
    files: list[str] = []
    left_out: dict[str, str] = {}

    def visit(folder: Path, before: str) -> None:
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
            if _is_named(path, NOT_NEEDED):
                continue
            if one.is_symlink() or one.is_junction():
                left_out[path] = "it is a link to another place"
            elif one.is_dir():
                if one.name.lower() == ".git":
                    left_out[f"{path}/"] = "it is the history of another repository"
                else:
                    visit(Path(one.path), f"{path}/")
            elif _is_named(one.name, SECRET_NAMES):
                left_out[path] = "a file with this name usually holds a secret"
            elif one.stat().st_size > LIMIT:
                left_out[path] = "it is over 50 MB"
            else:
                files.append(path)

    visit(wiki, "")
    return files, left_out


def _name_of(content: bytes) -> str:
    """The name git gives this content."""
    header = f"blob {len(content)}\0".encode()
    return hashlib.sha1(header + content, usedforsecurity=False).hexdigest()


def _is_below(path: str, folders: tuple[str, ...]) -> bool:
    return path.startswith(folders) if folders else False


def _gather(
    wiki: Path, store: _Store, held: dict[str, str], place: Path
) -> tuple[dict[str, str], dict[str, str]]:
    """What the next version holds, and what is left out. New content is stored once scanned."""
    files, left_out = _find_files(wiki)
    copies = place / "copies"
    copies.mkdir()
    scan = Scan(place / "scan", UNPACKED_LIMIT)
    wanted: dict[str, str] = {}
    new: dict[str, Entry] = {}  # by the number of its copy
    for path in files:
        try:
            content = (wiki / path).read_bytes()
        except FileNotFoundError:
            continue  # deleted a moment ago
        except OSError:
            left_out[path] = "it could not be read"
            continue
        name = _name_of(content)
        if held.get(path) == name:
            wanted[path] = name
            continue
        number = str(len(new) + 1)
        try:
            scan.add(number, content, path.rpartition("/")[2])
        except TooBig:
            left_out[path] = "it holds too much to scan"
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
    folders = tuple(path for path in left_out if path.endswith("/"))
    kept = {
        path: name
        for path, name in held.items()
        if path not in wanted and (path in left_out or _is_below(path, folders))
    }
    return wanted | kept, left_out


def _make_version(store: _Store, files: dict[str, str], after: str, place: Path) -> str:
    entries = "".join(f"100644 {name}\t{path}\0" for path, name in files.items())
    index = {"GIT_INDEX_FILE": str(place / "index")}
    content = entries.encode("utf-8", "surrogateescape")
    store.git("update-index", "-z", "--index-info", stdin=content, **index)
    tree = store.git("write-tree", **index)
    parent = ("-p", after) if after else ()
    return store.git("commit-tree", tree, *parent, "-m", "Back up the wiki")


def backup(wiki: Path) -> dict[str, str]:
    """Gives the files that were left out, each with the reason."""
    store = _Store(wiki)
    name = store.find("config", "backup.name") if store.folder.is_dir() else ""
    if not NAME.fullmatch(name):
        raise BackupError("no backup is set up for this wiki")
    address = address_of(name)
    _check_address(store, address)
    _check_private(name, wiki)
    last = store.last_sent(address)
    held = store.files_in(last)
    with tempfile.TemporaryDirectory(prefix="wiki-backup-", ignore_cleanup_errors=True) as folder:
        place = Path(folder)
        try:
            files, left_out = _gather(wiki, store, held, place)
        except ScanError as error:
            raise BackupError(str(error)) from None
        if files != held or not store.find("ls-remote", address, "refs/heads/main"):
            commit = _make_version(store, files, last, place) if files != held else last
            if commit:
                store.git("update-ref", SENDING, commit)
                _check_private(name, wiki)  # the scan may have taken minutes
                store.git("push", "--quiet", address, f"{commit}:refs/heads/main", limit=1800)
                store.record(commit)
    return dict(sorted(left_out.items()))
