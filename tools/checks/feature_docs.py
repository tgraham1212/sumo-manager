"""Checks that each document about a feature was read again after its code changed.

docs/feature-docs.toml lists the documents, the code files each one describes, and a short text
worked out from those files when someone last read the two together. When a file changes, read the
document, change it if it is no longer right, and then run:
    uv run python -m tools.checks.feature_docs --read docs/world.md
"""

import hashlib
import re
import sys
import tomllib
from pathlib import Path

from tools.checks import ROOT

REGISTER = "docs/feature-docs.toml"


def files_of(root: Path, patterns: list[str]) -> dict[str, list[Path]]:
    return {pattern: sorted(root.glob(pattern)) for pattern in patterns}


def fingerprint(root: Path, patterns: list[str]) -> str:
    """A short text that changes with any listed file. Line endings do not count."""
    mixed = hashlib.sha256()
    for path in sorted({path for found in files_of(root, patterns).values() for path in found}):
        text = path.read_bytes().replace(b"\r\n", b"\n")
        mixed.update(path.relative_to(root).as_posix().encode() + b"\0" + text + b"\0")
    return mixed.hexdigest()[:16]


def register_of(root: Path) -> dict[str, dict]:
    return tomllib.loads((root / REGISTER).read_text(encoding="utf-8"))


def problems(root: Path) -> list[str]:
    found: list[str] = []
    for doc, entry in register_of(root).items():
        if not (root / doc).is_file():
            found.append(f"{doc} is in the register but does not exist")
        empty = [name for name, paths in files_of(root, entry["files"]).items() if not paths]
        found += [f"{doc} lists {name}, which matches no file" for name in empty]
        if not empty and entry["read"] != fingerprint(root, entry["files"]):
            found.append(
                f"{doc} describes code that has changed. Read it, change it if it is no longer "
                f"right, then run: uv run python -m tools.checks.feature_docs --read {doc}"
            )
    return found


def mark_read(root: Path, doc: str) -> None:
    path = root / REGISTER
    text = path.read_text(encoding="utf-8")
    now = fingerprint(root, register_of(root)[doc]["files"])
    entry = re.compile(rf'(\["{re.escape(doc)}"\][^\[]*(?:\[[^\]]*\][^\[]*?)?\nread = )"[^"]*"')
    path.write_text(entry.sub(rf'\g<1>"{now}"', text), encoding="utf-8", newline="\n")


def main(arguments: list[str], root: Path = ROOT) -> int:
    if arguments:
        if len(arguments) != 2 or arguments[0] != "--read" or arguments[1] not in register_of(root):
            print("Usage: uv run python -m tools.checks.feature_docs [--read DOCUMENT]")
            return 2
        mark_read(root, arguments[1])
    found = problems(root)
    print("\n".join(found) or "Feature documents: up to date")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
