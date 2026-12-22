"""Finds private information in what git would commit (Project.1.2 to Project.1.4).

- Email addresses, except no-reply and example addresses.
- Paths to a named user's home folder, which tool output often includes.
- Commits whose author or committer address is not a GitHub no-reply address.

Findings give the file, line and kind, never the private value, because check output on a
public repository is public too.
"""

import re
import subprocess
import sys
from collections.abc import Iterator
from pathlib import Path
from typing import NamedTuple

from tools.checks import ROOT

EMAIL = re.compile(r"[\w.+-]+@(?:[\w-]+\.)+[A-Za-z]{2,}(?![\w-])")
ALLOWED_DOMAINS = {"example.com", "example.org", "example.net", "users.noreply.github.com"}

# With a drive letter the match ignores case, as Windows does. Without one it does not,
# so that web addresses containing /users/ are left alone.
_NAME = r"""([^\\/\s"'`<>|:*?,;()\[\]]+)"""
HOME_FOLDERS = (
    re.compile(r"[a-z]:[\\/]+users[\\/]+" + _NAME, re.IGNORECASE),
    re.compile(r"/Users[/]+" + _NAME),
    re.compile(r"(?<![\w.])/home[/]+" + _NAME),
)
ALLOWED_NAMES = {"%username%", "$user", "runner", "public", "default"}


class Finding(NamedTuple):
    path: str
    line: int
    kind: str


def _is_allowed_address(address: str) -> bool:
    name, _, domain = address.lower().rpartition("@")
    return name == "noreply" or domain in ALLOWED_DOMAINS or address.lower() == "git@github.com"


def _has_private_address(line: str) -> bool:
    return any(not _is_allowed_address(found) for found in EMAIL.findall(line))


def _has_home_folder(line: str) -> bool:
    names = (name for pattern in HOME_FOLDERS for name in pattern.findall(line))
    return any(name.rstrip(".").lower() not in ALLOWED_NAMES for name in names)


def scan_text(path: str, text: str) -> list[Finding]:
    """At most one finding of each kind for a line."""
    findings = []
    for number, line in enumerate(text.splitlines(), start=1):
        if _has_private_address(line):
            findings.append(Finding(path, number, "email address"))
        if _has_home_folder(line):
            findings.append(Finding(path, number, "home folder path"))
    return findings


def _git(root: Path, *arguments: str, stdin: bytes | None = None) -> bytes:
    done = subprocess.run(
        ["git", "-C", str(root), *arguments], input=stdin, capture_output=True, check=True
    )
    return done.stdout


def _staged_files(root: Path) -> Iterator[tuple[str, bytes]]:
    """Each file's path and content as staged, which can differ from the working copy."""
    entries = []
    for entry in _git(root, "ls-files", "--stage", "-z").split(b"\0"):
        if not entry:
            continue
        details, path = entry.split(b"\t", 1)
        mode, blob, _stage = details.split()
        if mode != b"160000":  # a submodule has no content here
            entries.append((path.decode("utf-8", "replace"), blob))
    output = _git(root, "cat-file", "--batch", stdin=b"".join(blob + b"\n" for _, blob in entries))
    position = 0
    for path, _ in entries:
        header_end = output.index(b"\n", position)
        size = int(output[position:header_end].split()[2])
        start = header_end + 1
        yield path, output[start : start + size]
        position = start + size + 1


def _decode(content: bytes) -> str | None:
    """The text, or None for a binary file. PowerShell can write UTF-16, so it is read too."""
    utf16 = content.startswith((b"\xff\xfe", b"\xfe\xff"))
    text = content.decode("utf-16" if utf16 else "utf-8", "replace")
    return None if "\0" in text else text


def scan_index(root: Path) -> list[Finding]:
    findings = []
    for path, content in _staged_files(root):
        text = _decode(content)
        if text is not None:
            findings += scan_text(path, text)
    return findings


def _is_github_no_reply(address: str) -> bool:
    address = address.strip().lower()
    return address == "noreply@github.com" or address.endswith("@users.noreply.github.com")


def commit_address_findings(root: Path, revision: str = "HEAD") -> list[str]:
    log = _git(root, "log", "--format=%ae%x00%ce", revision).decode("utf-8", "replace")
    commits = [line.split("\0") for line in log.splitlines() if line]
    private = sum(1 for addresses in commits if not all(map(_is_github_no_reply, addresses)))
    if not private:
        return []
    return [
        f"{private} of {len(commits)} commits have an author or committer address that is"
        " not a GitHub no-reply address"
    ]


def main(root: Path = ROOT) -> int:
    messages = [f"{found.path}:{found.line}: {found.kind}" for found in scan_index(root)]
    messages += commit_address_findings(root)
    for message in messages:
        print(message)
    print(f"Private information check: {len(messages)} found")
    return 1 if messages else 0


if __name__ == "__main__":
    sys.exit(main())
