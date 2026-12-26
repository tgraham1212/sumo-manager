"""Reads from git without changing the working folder. Shared by the project's tools."""

import subprocess
from collections.abc import Iterable, Iterator
from pathlib import Path


def git(root: Path, *arguments: str, stdin: bytes | None = None) -> bytes:
    done = subprocess.run(
        ["git", "-C", str(root), *arguments], input=stdin, capture_output=True, check=True
    )
    return done.stdout


def as_text(raw: bytes) -> str:
    return raw.decode("utf-8", "replace")


def file_contents(root: Path, objects: Iterable[bytes]) -> Iterator[bytes | None]:
    """The content of each git object in turn, or None for one that is not a file."""
    output = git(root, "cat-file", "--batch", stdin=b"".join(name + b"\n" for name in objects))
    position = 0
    while position < len(output):
        header_end = output.index(b"\n", position)
        _, kind, size = output[position:header_end].split()
        start = header_end + 1
        end = start + int(size)
        yield output[start:end] if kind == b"blob" else None
        position = end + 1


def staged_files(root: Path) -> list[tuple[str, bytes]]:
    """Each file's path and git object as staged, which can differ from the working copy."""
    entries = []
    for entry in git(root, "ls-files", "--stage", "-z").split(b"\0"):
        if entry:
            details, path = entry.split(b"\t", 1)
            mode, blob, _stage = details.split()
            if mode != b"160000":  # a submodule has no content here
                entries.append((as_text(path), blob))
    return entries


def past_files(root: Path, revision: str = "HEAD") -> list[tuple[str, bytes]]:
    """The path and git object of everything in past commits that is not staged now.

    A deleted file can still be read in a public repository's history. Folders are in the list too.
    """
    present = {blob for _, blob in staged_files(root)}
    entries = []
    for line in git(root, "rev-list", "--objects", revision).splitlines():
        name, _, path = line.partition(b" ")
        if path and name not in present:
            entries.append((as_text(path), name))
    return entries
