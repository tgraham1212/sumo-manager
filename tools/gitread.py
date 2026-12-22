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
