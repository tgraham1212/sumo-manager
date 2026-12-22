"""Finds private information in what git would commit or publish (Project.1.2 to Project.1.5).

- Email addresses, except no-reply and example addresses.
- Paths to a named user's home folder, which tool output often includes.
- Commits whose author or committer address is not a GitHub no-reply address.

Each is looked for in file contents, file names and commit messages:

    python -m tools.checks.private_info                  everything, including past commits
    python -m tools.checks.private_info --staged         only the commit being made
    python -m tools.checks.private_info --message FILE   a commit message being written

Findings give the place and kind, never the private value, because check output on a public
repository is public too. Binary files are not read, so names inside pictures or office
documents are not found; only their file names are checked.
"""

import re
import subprocess
import sys
from collections.abc import Iterable, Iterator
from pathlib import Path
from typing import NamedTuple
from urllib.parse import unquote

from tools.checks import ROOT

# Not addresses: package versions (name@1.2) and double-size pictures (name@2x.png).
EMAIL = re.compile(r"[\w.+-]+@(?!v?\d+\.\d|\dx\.)(?:[\w-]+\.)+[A-Za-z]{2,}")
ALLOWED_DOMAINS = {"example.com", "example.org", "example.net", "users.noreply.github.com"}
ALLOWED_LOCAL_PARTS = {"noreply", "git"}  # git@host is how git names a connection

_SEP = r"[\\/]+"
_NAME = r"""([^\\/\s"'`<>|:*?,;()\[\]]+)"""
HOME_FOLDERS = (
    # Windows ignores case, but without a drive only the capital form is matched, so that
    # web addresses containing /users/ are left alone.
    re.compile(rf"[a-z]:{_SEP}users{_SEP}{_NAME}", re.IGNORECASE),
    re.compile(rf"(?<![\w.-])(?:/mnt|/cygdrive)?/[c-f]/+users/+{_NAME}", re.IGNORECASE),
    re.compile(rf"{_SEP}Users{_SEP}{_NAME}"),
    re.compile(rf"(?<![\w.])/home[/]+{_NAME}"),
    re.compile(rf"wsl(?:\.localhost|\$){_SEP}[^\\/\s]+{_SEP}home{_SEP}{_NAME}", re.IGNORECASE),
    # Claude Code names a project's folder after its path, with dashes.
    re.compile(r"\b[a-z]--Users-([^\W_][^\s\\/-]*)", re.IGNORECASE),
)
ALLOWED_NAMES = {"runner", "public", "default"}
VARIABLE_STARTS = ("$", "%", "{")  # $USER, %USERNAME% and similar name nobody

EMAIL_KIND = "email address"
HOME_KIND = "home folder path"


class Finding(NamedTuple):
    path: str
    line: int  # 0 when the finding is in the file's name
    kind: str


def _is_allowed_address(address: str) -> bool:
    name, _, domain = address.lower().rpartition("@")
    return name.strip("_") in ALLOWED_LOCAL_PARTS or domain in ALLOWED_DOMAINS


def _is_allowed_name(name: str) -> bool:
    return name.startswith(VARIABLE_STARTS) or name.rstrip(".").lower() in ALLOWED_NAMES


def _kinds(line: str) -> list[str]:
    """The kinds of private information in a line, each at most once."""
    forms = {line, unquote(line)}  # web addresses can hide a value as %40 or %5C
    kinds = []
    if any(not _is_allowed_address(found) for form in forms for found in EMAIL.findall(form)):
        kinds.append(EMAIL_KIND)
    names = (name for form in forms for rule in HOME_FOLDERS for name in rule.findall(form))
    if any(not _is_allowed_name(name) for name in names):
        kinds.append(HOME_KIND)
    return kinds


def scan_text(path: str, text: str) -> list[Finding]:
    return [
        Finding(path, number, kind)
        for number, line in enumerate(text.splitlines(), start=1)
        for kind in _kinds(line)
    ]


def _scan_name(path: str) -> list[Finding]:
    return [Finding(path, 0, f"{kind} in the name") for kind in _kinds(path)]


def _describe(found: Finding) -> str:
    shown = "[private file name]" if _kinds(found.path) else found.path
    return f"{shown}:{found.line}: {found.kind}" if found.line else f"{shown}: {found.kind}"


def _git(root: Path, *arguments: str, stdin: bytes | None = None) -> bytes:
    done = subprocess.run(
        ["git", "-C", str(root), *arguments], input=stdin, capture_output=True, check=True
    )
    return done.stdout


def _text(raw: bytes) -> str:
    return raw.decode("utf-8", "replace")


def _file_contents(root: Path, objects: Iterable[bytes]) -> Iterator[bytes | None]:
    """The content of each git object in turn, or None for one that is not a file."""
    output = _git(root, "cat-file", "--batch", stdin=b"".join(name + b"\n" for name in objects))
    position = 0
    while position < len(output):
        header_end = output.index(b"\n", position)
        _, kind, size = output[position:header_end].split()
        start = header_end + 1
        end = start + int(size)
        yield output[start:end] if kind == b"blob" else None
        position = end + 1


def _staged_files(root: Path) -> list[tuple[str, bytes]]:
    """Each file's path and git object as staged, which can differ from the working copy."""
    entries = []
    for entry in _git(root, "ls-files", "--stage", "-z").split(b"\0"):
        if entry:
            details, path = entry.split(b"\t", 1)
            mode, blob, _stage = details.split()
            if mode != b"160000":  # a submodule has no content here
                entries.append((_text(path), blob))
    return entries


def _decode(content: bytes) -> str | None:
    """The text, or None for a binary file. PowerShell can write UTF-16, so it is read too."""
    utf16 = content.startswith((b"\xff\xfe", b"\xfe\xff"))
    text = content.decode("utf-16" if utf16 else "utf-8", "replace")
    return None if "\0" in text else text


def _scan_files(root: Path, files: list[tuple[str, bytes]]) -> list[Finding]:
    findings = []
    contents = _file_contents(root, (blob for _, blob in files))
    for (path, _), content in zip(files, contents, strict=True):
        text = None if content is None else _decode(content)
        if text is not None:
            findings += scan_text(path, text)
    return findings


def scan_index(root: Path) -> list[Finding]:
    files = _staged_files(root)
    return [found for path, _ in files for found in _scan_name(path)] + _scan_files(root, files)


def message_findings(message: str, where: str = "commit message") -> list[str]:
    return [f"{where}, line {found.line}: {found.kind}" for found in scan_text("", message)]


def history_findings(root: Path, revision: str = "HEAD") -> list[str]:
    """Findings in past commit messages, and in files or file names no longer present.

    A deleted file can still be read in a public repository's history.
    """
    findings = []
    log = _text(_git(root, "log", "--format=%h%x00%B%x00", revision)).split("\0")
    for commit, message in zip(log[::2], log[1::2], strict=False):
        findings += message_findings(message, f"commit {commit.strip()} message")

    staged = _staged_files(root)
    present_names = {path for path, _ in staged}
    present_files = {blob for _, blob in staged}
    names = _git(
        root, "log", "--format=", "--name-only", "--no-renames", "-m", "-z", revision
    ).split(b"\0")
    past_names = {_text(name).lstrip("\n") for name in names} - present_names - {""}
    past_files = []
    for line in _git(root, "rev-list", "--objects", revision).splitlines():
        name, _, path = line.partition(b" ")
        if path and name not in present_files:
            past_files.append((_text(path), name))
    found = [item for name in sorted(past_names) for item in _scan_name(name)]
    found += _scan_files(root, past_files)
    for item in found:
        findings.append(f"earlier {'version of ' if item.line else ''}{_describe(item)}")
    return findings


def _is_github_no_reply(address: str) -> bool:
    address = address.strip().lower()
    return address == "noreply@github.com" or address.endswith("@users.noreply.github.com")


def commit_address_findings(root: Path, revision: str = "HEAD") -> list[str]:
    log = _text(_git(root, "log", "--format=%ae%x00%ce", revision))
    commits = [line.split("\0") for line in log.splitlines() if line]
    private = sum(1 for addresses in commits if not all(map(_is_github_no_reply, addresses)))
    if not private:
        return []
    return [
        f"{private} of {len(commits)} commits have an author or committer address that is"
        " not a GitHub no-reply address"
    ]


def identity_findings(root: Path) -> list[str]:
    """Whether the commit being made would carry a private address."""
    for who in ("GIT_AUTHOR_IDENT", "GIT_COMMITTER_IDENT"):
        identity = _text(_git(root, "var", who))
        if not _is_github_no_reply(identity[identity.rindex("<") + 1 : identity.rindex(">")]):
            return ["git's user.email here is not a GitHub no-reply address"]
    return []


def main(arguments: list[str], root: Path = ROOT) -> int:
    match arguments:
        case []:
            messages = [_describe(found) for found in scan_index(root)]
            messages += history_findings(root) + commit_address_findings(root)
        case ["--staged"]:
            messages = [_describe(found) for found in scan_index(root)] + identity_findings(root)
        case ["--message", file]:
            messages = message_findings(Path(file).read_text(encoding="utf-8", errors="replace"))
        case _:
            print("Usage: private_info [--staged | --message FILE]")
            return 2
    for message in messages:
        print(message.encode("ascii", "backslashreplace").decode())
    print(f"Private information check: {len(messages)} found")
    return 1 if messages else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
