"""Looks for secrets in the exact content that would be sent, whatever kind of file it is.

Gitleaks passes over many files because of their name or first bytes, such as PDF and Word
files. So each file is copied under a plain name, as text, and archives are unpacked.
Text in pictures, or compressed inside a PDF or a locked archive, cannot be read.
"""

import bz2
import gzip
import io
import json
import lzma
import re
import subprocess
import tarfile
import zipfile
import zlib
from collections.abc import Callable, Iterator
from pathlib import Path

DEPTH = 4  # archives inside archives
PARTS = 5000  # files in one archive, with those inside its archives
FOUND = 9  # gitleaks also ends with 1 when it fails, so a finding gets its own number
CHECK = "check"  # the name of the file with an invented key, which every scan must find
INVENTED = "gh" + "p_" + "b8Rk3Tn6Wq1Zx5Vc9Lm2Pd7Hs4Jf0Gy3Ua6E"
NOT_TEXT = bytes(one for one in range(32) if one not in b"\t\n\r") + b"\x7f"
AS_LINES = bytes.maketrans(NOT_TEXT, b"\n" * len(NOT_TEXT))
SQUEEZED: tuple[tuple[bytes, Callable[[bytes], io.BufferedIOBase]], ...] = (
    (b"\x1f\x8b", lambda content: gzip.GzipFile(fileobj=io.BytesIO(content))),
    (b"BZh", lambda content: bz2.BZ2File(io.BytesIO(content))),
    (b"\xfd7zXZ\0", lambda content: lzma.LZMAFile(io.BytesIO(content))),
)
BROKEN = (
    OSError,
    EOFError,
    ValueError,
    RuntimeError,  # it needs a password
    NotImplementedError,
    tarfile.TarError,
    zipfile.BadZipFile,
    lzma.LZMAError,
    zlib.error,
)


class ScanError(RuntimeError):
    """The scan did not work, so nothing is known."""


class TooBig(Exception):
    """An archive holds more than can be scanned."""


class Scan:
    def __init__(self, folder: Path, limit: int):
        self.folder = folder  # an empty one, outside the wiki, so no file there has a say
        self.limit = limit  # bytes that one file may unpack to
        self._count = 0
        self._write(CHECK, f"token = {INVENTED}\n".encode())

    def add(self, name: str, content: bytes, file_name: str) -> None:
        """The name is only for the answer. It must be one that a folder can have."""
        left, parts = self.limit, 0

        def visit(content: bytes, file_name: str, depth: int) -> None:
            nonlocal left, parts
            parts += 1
            if parts > PARTS:
                raise TooBig
            self._write(name, content, file_name)
            if depth < DEPTH:
                for inner_name, inner in _members(content, left):
                    left -= len(inner)
                    visit(inner, inner_name, depth + 1)

        visit(content, file_name, 0)

    def _write(self, name: str, content: bytes, file_name: str = "") -> None:
        self._count += 1
        place = self.folder / name / str(self._count)
        place.mkdir(parents=True)
        # The first line keeps the scanner from seeing the start of, say, a PDF.
        (place / "text.txt").write_bytes(b"text\n" + content.translate(AS_LINES))
        if b"\0" in content:  # UTF-16 puts one beside each plain letter
            narrow = content.replace(b"\0", b"").translate(AS_LINES)
            (place / "narrow.txt").write_bytes(b"text\n" + narrow)
        if file_name:  # some rules are only for files with certain names
            safe = re.sub(r"[^A-Za-z0-9.-]", "_", file_name)[-60:].strip(".") or "file"
            (place / f"named_{safe}").write_bytes(content)

    def run(self, scan: Callable[[list[str], Path], subprocess.CompletedProcess[bytes]]):
        """Gives the rules that each name broke."""
        report = self.folder.parent / "report.json"
        options = ["--no-banner", "--redact", "--ignore-gitleaks-allow", "--report-format=json"]
        done = scan(
            ["dir", *options, f"--exit-code={FOUND}", f"--report-path={report}", "."], self.folder
        )
        if done.returncode != FOUND or not report.exists():
            raise ScanError("the secret scan did not work")
        try:
            findings = json.loads(report.read_text(encoding="utf-8"))
            found: dict[str, set[str]] = {}
            for one in findings:
                name = one["File"].replace("\\", "/").removeprefix("./").split("/")[0]
                found.setdefault(name, set()).add(one["RuleID"])
        except (KeyError, TypeError, ValueError, AttributeError):
            raise ScanError("the answer of the secret scan could not be read") from None
        if not found.pop(CHECK, None):
            raise ScanError("the secret scan missed the invented key that checks it")
        return found


def _read(file: io.BufferedIOBase, limit: int) -> bytes:
    content = file.read(limit + 1)
    if len(content) > limit:
        raise TooBig
    return content


def _members(content: bytes, limit: int) -> Iterator[tuple[str, bytes]]:
    """What an archive holds, as far as it can be read. Office files are zip archives."""
    for start, opened in SQUEEZED:
        if content.startswith(start):
            try:
                inner = _read(opened(content), limit)
            except BROKEN:
                return
            yield "", inner
            return
    if b"PK\3\4" in content[:4096] and zipfile.is_zipfile(io.BytesIO(content)):
        yield from _each(_zip_members(content), limit)
    elif content[257:262] == b"ustar":
        yield from _each(_tar_members(content), limit)


def _each(
    members: Iterator[tuple[str, Callable[[], io.BufferedIOBase]]], limit: int
) -> Iterator[tuple[str, bytes]]:
    try:
        for name, opened in members:
            try:
                with opened() as file:
                    inner = _read(file, limit)
            except BROKEN:
                continue
            limit -= len(inner)
            yield name, inner
    except BROKEN:
        return


def _zip_members(content: bytes) -> Iterator[tuple[str, Callable[[], io.BufferedIOBase]]]:
    with zipfile.ZipFile(io.BytesIO(content)) as archive:
        for one in archive.infolist():
            if not one.is_dir():
                yield one.filename, lambda one=one: archive.open(one)


def _tar_members(content: bytes) -> Iterator[tuple[str, Callable[[], io.BufferedIOBase]]]:
    with tarfile.open(fileobj=io.BytesIO(content)) as archive:
        for one in archive:
            if one.isfile():
                yield one.name, lambda one=one: archive.extractfile(one)
