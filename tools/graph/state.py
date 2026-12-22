"""Knows whether the graph matches the files in its folder."""

import hashlib
import json
import os
from collections.abc import Iterator
from contextlib import contextmanager
from importlib.metadata import version
from pathlib import Path
from typing import Literal, NamedTuple

from tools.gitread import as_text, git
from tools.graph import GRAPH, OUTPUT

STAMP = f"{OUTPUT}/refresh.json"

State = Literal["current", "out of date", "refreshing", "failed", "not built"]


class Stamp(NamedTuple):
    files: str  # the fingerprint of the files the graph was built from
    graph: str  # the fingerprint of the graph itself
    seconds: float
    error: str | None


def _contents(root: Path) -> Iterator[tuple[str, bytes | None]]:
    """Every file that belongs in the graph. The content is None if it cannot be read.

    Links are left out, because they can lead outside the project. So are other
    repositories inside this one, which git lists as folders.
    """
    listing = git(root, "ls-files", "-z", "--cached", "--others", "--exclude-standard")
    for name in sorted({os.fsdecode(one) for one in listing.split(b"\0") if one}):
        file = root / name
        if name.startswith(f"{OUTPUT}/") or file.is_symlink() or not file.is_file():
            continue
        try:
            yield name, file.read_bytes()
        except OSError:
            yield name, None


def _add(total: "hashlib._Hash", name: str, content: bytes | None) -> None:
    total.update(os.fsencode(name) + b"\0")
    total.update(b"unreadable" if content is None else hashlib.sha256(content).digest())


def fingerprint(root: Path) -> str:
    """Changes when the content of a file does, whether or not it is committed."""
    total = hashlib.sha256(version("graphifyy").encode())
    for name, content in _contents(root):
        _add(total, name, content)
    return total.hexdigest()


def snapshot(root: Path, folder: Path) -> str:
    """Copies the files, and gives the fingerprint of exactly what was copied."""
    total = hashlib.sha256(version("graphifyy").encode())
    for name, content in _contents(root):
        _add(total, name, content)
        if content is not None:
            copy = folder / name
            copy.parent.mkdir(parents=True, exist_ok=True)
            copy.write_bytes(content)
    return total.hexdigest()


def graph_fingerprint(root: Path) -> str | None:
    try:
        return hashlib.sha256((root / GRAPH).read_bytes()).hexdigest()
    except OSError:
        return None


def read_stamp(root: Path) -> Stamp | None:
    try:
        return Stamp(**json.loads((root / STAMP).read_text(encoding="utf-8")))
    except (OSError, TypeError, ValueError):
        return None


def write_stamp(root: Path, stamp: Stamp) -> None:
    text = json.dumps(stamp._asdict(), indent=2) + "\n"
    (root / STAMP).write_text(text, encoding="utf-8", newline="\n")


def control(root: Path) -> Path:
    """A folder for this graph's lock and marker, inside the main repository's `.git`.

    In the project's own folder, an open lock would stop git from removing a worktree.
    """
    shared = as_text(git(root, "rev-parse", "--path-format=absolute", "--git-common-dir")).strip()
    name = hashlib.sha256(os.path.normcase(root.resolve()).encode()).hexdigest()[:16]
    return Path(shared) / "project-graph" / name


@contextmanager
def lock(root: Path) -> Iterator[bool]:
    """Gives whether the lock was free. The operating system releases it if the program stops."""
    folder = control(root)
    folder.mkdir(parents=True, exist_ok=True)
    with (folder / "lock").open("a+b") as file:
        try:
            if os.name == "nt":
                import msvcrt

                file.seek(0)
                msvcrt.locking(file.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl

                fcntl.flock(file, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            yield False
            return
        try:
            yield True
        finally:
            if os.name == "nt":
                file.seek(0)
                msvcrt.locking(file.fileno(), msvcrt.LK_UNLCK, 1)


def is_current(root: Path, stamp: Stamp | None, files: str) -> bool:
    return (
        stamp is not None
        and stamp.error is None
        and stamp.files == files
        and stamp.graph == graph_fingerprint(root)
    )


def status(root: Path) -> tuple[State, str]:
    """The graph's state, and a sentence about it."""
    again = "Run `uv run python -m tools.graph refresh`."
    if (control(root) / "lock").exists():
        with lock(root) as is_free:
            if not is_free:
                return "refreshing", "A refresh is running. Try again in a few seconds."
    stamp = read_stamp(root)
    if stamp is not None and stamp.error is not None:
        return "failed", f"The last refresh failed: {stamp.error}"
    graph = graph_fingerprint(root)
    if stamp is None or graph is None:
        return "not built", again
    if stamp.graph != graph:
        return "out of date", f"Something else changed the graph file. {again}"
    if stamp.files != fingerprint(root):
        return "out of date", f"Files have changed. {again}"
    return "current", f"It matches the files here. The last refresh took {stamp.seconds:.1f} s."
