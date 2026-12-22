"""Knows whether the graph matches the files in its folder."""

import hashlib
import json
import os
from collections.abc import Iterator
from contextlib import contextmanager
from importlib.metadata import version
from pathlib import Path
from typing import Literal, NamedTuple

from tools.gitread import git
from tools.graph import GRAPH, OUTPUT

STAMP = f"{OUTPUT}/refresh.json"
LOCK = f"{OUTPUT}/refresh.lock"
UNFINISHED = "the last refresh stopped before it finished"

State = Literal["current", "out of date", "refreshing", "failed", "not built"]


class Stamp(NamedTuple):
    fingerprint: str
    seconds: float
    error: str | None


def fingerprint(root: Path) -> str:
    """Changes when the content of a file does, whether or not it is committed.

    Files that git ignores do not count, because the graph leaves them out.
    """
    contents: dict[bytes, bytes] = {}
    for entry in filter(None, git(root, "ls-files", "-s", "-z").split(b"\0")):
        details, path = entry.split(b"\t", 1)
        contents[path] = details.split()[1]
    edited = git(root, "diff-files", "--name-only", "-z").split(b"\0")
    new = git(root, "ls-files", "--others", "--exclude-standard", "-z").split(b"\0")
    present = []
    for path in {*edited, *new} - {b""}:
        contents.pop(path, None)
        if (root / os.fsdecode(path)).is_file():
            present.append(path)
    names = b"".join(path + b"\n" for path in present)
    hashes = git(root, "hash-object", "--stdin-paths", stdin=names).split()
    contents.update(zip(present, hashes, strict=True))

    total = hashlib.sha256(version("graphifyy").encode())
    for path, content in sorted(contents.items()):
        if not path.startswith(OUTPUT.encode() + b"/"):
            total.update(path + b"\0" + content + b"\0")
    return total.hexdigest()


def read_stamp(root: Path) -> Stamp | None:
    try:
        return Stamp(**json.loads((root / STAMP).read_text(encoding="utf-8")))
    except (OSError, TypeError, ValueError):
        return None


def write_stamp(root: Path, stamp: Stamp) -> None:
    text = json.dumps(stamp._asdict(), indent=2) + "\n"
    (root / STAMP).write_text(text, encoding="utf-8", newline="\n")


@contextmanager
def lock(root: Path) -> Iterator[bool]:
    """Gives whether the lock was free. The operating system releases it if the program stops."""
    (root / OUTPUT).mkdir(exist_ok=True)
    with (root / LOCK).open("a+b") as file:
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
        and stamp.fingerprint == files
        and (root / GRAPH).exists()
    )


def status(root: Path) -> tuple[State, str]:
    """The graph's state, and a sentence about it."""
    if (root / LOCK).exists():
        with lock(root) as is_free:
            if not is_free:
                return "refreshing", "A refresh is running. Try again in a few seconds."
    stamp = read_stamp(root)
    if stamp is None or not (root / GRAPH).exists():
        return "not built", "Run `uv run python -m tools.graph refresh`."
    if stamp.error is not None:
        return "failed", f"The last refresh failed: {stamp.error}"
    if not is_current(root, stamp, fingerprint(root)):
        return "out of date", "Files have changed. Run `uv run python -m tools.graph refresh`."
    return "current", f"It matches the files here. The last refresh took {stamp.seconds:.1f} s."
