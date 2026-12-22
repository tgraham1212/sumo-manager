"""Looks for secrets in the exact content that would be sent, whatever kind of file it is.

Gitleaks passes over many files because of their name or first bytes, and over a secret that
lies where it splits a large file. So each file is written out again as plain text in small
overlapping parts, and archives are unpacked. An archive that cannot be read in full is
refused, because nobody then knows what is in it. Text in pictures, and text that is packed
inside a file that is not an archive, such as a PDF, cannot be seen.
"""

import bz2
import io
import json
import lzma
import re
import shutil
import struct
import subprocess
import tarfile
import zlib
from collections.abc import Callable, Iterator
from pathlib import Path
from typing import Any

DEPTH = 4  # archives inside archives
PARTS = 5000  # files in one archive, with those inside its archives
PIECE = 64 * 1024  # bytes; gitleaks splits a file that is larger than 100,000
STEP = PIECE // 2  # so that any secret up to this size is whole in one of the pieces
FOUND = 9  # gitleaks also ends with 1 when it fails, so a finding gets its own number
CHECK = "check"  # the name of the file with an invented key, which every scan must find
INVENTED = "gh" + "p_" + "b8Rk3Tn6Wq1Zx5Vc9Lm2Pd7Hs4Jf0Gy3Ua6E"
NOT_TEXT = bytes(one for one in range(32) if one not in b"\t\n\r") + b"\x7f"
AS_LINES = bytes.maketrans(NOT_TEXT, b"\n" * len(NOT_TEXT))
WIDE = (  # plain letters in UTF-16 or UTF-32, wherever they are in the file
    re.compile(rb"(?:[\t\n\r -~]\0(?:\0\0)?){8,}"),
    re.compile(rb"(?:(?:\0\0)?\0[\t\n\r -~]){8,}"),
)

SQUEEZED: tuple[tuple[bytes, Callable[[], Any]], ...] = (
    (b"\x1f\x8b", lambda: zlib.decompressobj(31)),
    (b"BZh", bz2.BZ2Decompressor),
    (b"\xfd7zXZ\0", lzma.LZMADecompressor),
)
BITE = 4096  # bytes to unpack at once, because a few can become very many
ZIP_ENTRY = re.compile(rb"PK\x03\x04[\x00-\x3f][\x00-\x14]", re.DOTALL)
ZIP_KINDS: dict[int, Callable[[], Any]] = {
    8: lambda: zlib.decompressobj(-15),
    12: bz2.BZ2Decompressor,
}
NO_READER = (b"7z\xbc\xaf\x27\x1c", b"Rar!\x1a\x07")  # also inside a program that unpacks itself
NO_READER_AT_START = (
    *(b"\x28\xb5\x2f\xfd", b"\x04\x22\x4d\x18", b"LZIP", b"\x1f\x9d", b"\x1f\xa0"),
    *(b"MSCF", b"]\0\0", b"xar!", b"!<arch>\n"),
)
NO_READER_NAMES = (".7z", ".br", ".lz4", ".lzma", ".rar", ".zst")
OFFICE_WITH_PASSWORD = (b"\xd0\xcf\x11\xe0", "EncryptedPackage".encode("utf-16-le"))


class ScanError(RuntimeError):
    """The scan did not work, so nothing is known."""


class Unreadable(Exception):
    """The file cannot be scanned in full. The text says why."""


class _Budget:
    """How much one file may still unpack to."""

    def __init__(self, limit: int):
        self.left, self.parts = limit, PARTS

    def take(self, size: int) -> None:
        self.left -= size
        if self.left < 0:
            raise Unreadable("it holds too much to scan")

    def take_part(self) -> None:
        self.parts -= 1
        if self.parts < 0:
            raise Unreadable("it holds too much to scan")


class Scan:
    def __init__(self, folder: Path, limit: int):
        self.folder = folder  # an empty one, outside the wiki, so no file there has a say
        self.limit = limit  # bytes that one file may unpack to
        self._count = 0
        self._write(CHECK, f"token = {INVENTED}\n".encode(), "")

    def add(self, name: str, content: bytes, file_name: str) -> None:
        """The name is only for the answer. It must be one that a folder can have."""
        budget = _Budget(self.limit)

        def visit(content: bytes, file_name: str, depth: int) -> None:
            budget.take_part()
            self._write(name, content, file_name)
            for inner_name, inner in _members(content, file_name, budget):
                if depth == DEPTH:
                    raise Unreadable(f"it holds archives more than {DEPTH} deep")
                visit(inner, inner_name, depth + 1)

        try:
            visit(content, file_name, 0)
        except Unreadable:
            shutil.rmtree(self.folder / name)
            raise

    def _write(self, name: str, content: bytes, file_name: str) -> None:
        safe = re.sub(r"[^A-Za-z0-9.-]", "_", file_name)[-60:].strip(".")
        for text in _texts(content):
            for piece in _pieces(text.translate(AS_LINES)):
                self._count += 1
                place = self.folder / name / str(self._count)
                place.mkdir(parents=True)
                # The first line keeps the scanner from seeing the start of, say, a PDF.
                (place / "text.txt").write_bytes(b"text\n" + piece)
                if safe:  # some rules are only for files with certain names
                    (place / f"named_{safe}").write_bytes(b"text\n" + piece)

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


def _texts(content: bytes) -> Iterator[bytes]:
    """The content, and what else it says if its letters are 2 or 4 bytes wide."""
    yield content
    if b"\0" not in content:
        return
    yield content.replace(b"\0", b"")
    for pattern in WIDE:
        if found := pattern.findall(content):
            yield b"\n".join(one.replace(b"\0", b"") for one in found)


def _pieces(text: bytes) -> Iterator[bytes]:
    yield text[:PIECE]
    for start in range(STEP, len(text) - STEP, STEP):
        yield text[start : start + PIECE]


def _unpack(content: bytes, start: int, unpacker: Any, budget: _Budget) -> tuple[bytes, int]:
    """What is packed at one place, and where it ends."""
    found = []
    while not unpacker.eof:
        bite = content[start : start + BITE]
        if not bite:
            raise Unreadable("it is an archive that is damaged")
        try:
            found.append(unpacker.decompress(bite))
        except (OSError, EOFError, ValueError, zlib.error, lzma.LZMAError):
            raise Unreadable("it is an archive that is damaged") from None
        budget.take(len(found[-1]))
        start += len(bite)
    return b"".join(found), start - len(unpacker.unused_data)


def _members(content: bytes, file_name: str, budget: _Budget) -> Iterator[tuple[str, bytes]]:
    """What an archive holds. Office files are zip archives."""
    if (
        any(one in content for one in NO_READER)
        or content.startswith(NO_READER_AT_START)
        or file_name.lower().endswith(NO_READER_NAMES)
    ):
        raise Unreadable("it is a kind of archive that cannot be scanned")
    start, mark = OFFICE_WITH_PASSWORD
    if content.startswith(start) and mark in content:
        raise Unreadable("it has a password")
    for start, unpacker in SQUEEZED:
        if content.startswith(start):
            end, found = 0, []
            while content.startswith(start, end):
                inner, end = _unpack(content, end, unpacker(), budget)
                found.append(inner)
            yield re.sub(r"\.\w+$", "", file_name), b"".join(found)
            if content[end:].strip(b"\0"):
                yield "", content[end:]
            return
    if _is_tar(content):
        yield from _tar_members(content, budget)
    else:
        yield from _zip_members(content, budget)


def _is_tar(content: bytes) -> bool:
    try:
        with tarfile.open(fileobj=io.BytesIO(content), mode="r:") as archive:
            return content[257:262] == b"ustar" or archive.next() is not None
    except (tarfile.TarError, OSError, ValueError):
        return content[257:262] == b"ustar"


def _tar_members(content: bytes, budget: _Budget) -> Iterator[tuple[str, bytes]]:
    try:
        # Zeros are where a tar ends, and another one may follow.
        with tarfile.open(fileobj=io.BytesIO(content), mode="r:", ignore_zeros=True) as archive:
            for one in archive:
                if one.isfile():
                    budget.take(one.size)
                    file = archive.extractfile(one)
                    yield one.name, file.read() if file else b""
    except (tarfile.TarError, OSError, EOFError, ValueError):
        raise Unreadable("it is an archive that is damaged") from None


def _zip_members(content: bytes, budget: _Budget) -> Iterator[tuple[str, bytes]]:
    """Reads each file at its own start, and not from the list at the end of the archive.

    That list can be missing, and it does not name what stands before or after the archive.
    """
    end = 0
    while found := ZIP_ENTRY.search(content, end):
        at = found.start()
        if len(content) < at + 30:
            return
        flags, kind, _, _, _, size, _, name_size, more_size = struct.unpack_from(
            "<HHHHIIIHH", content, at + 6
        )
        name = content[at + 30 : at + 30 + name_size]
        more = content[at + 30 + name_size : at + 30 + name_size + more_size]
        start = at + 30 + name_size + more_size
        if flags & 1:
            raise Unreadable("it has a password")
        if kind in ZIP_KINDS:
            inner, end = _unpack(content, start, ZIP_KINDS[kind](), budget)
        elif kind == 0:
            end = start + _stored_size(content, start, size, more, bool(flags & 8))
            inner = content[start:end]
            budget.take(len(inner))
        else:
            raise Unreadable("it is a kind of archive that cannot be scanned")
        yield name.decode("utf-8", "replace").rpartition("/")[2], inner


def _stored_size(content: bytes, start: int, size: int, more: bytes, is_after: bool) -> int:
    """The size of a file that is not packed. It can be written in 3 places."""
    if size == 0xFFFFFFFF:
        at = 0
        while at + 4 <= len(more):
            kind, length = struct.unpack_from("<HH", more, at)
            if kind == 1 and length >= 16:
                size = struct.unpack_from("<Q", more, at + 12)[0]
                break
            at += 4 + length
    if is_after and size == 0:
        at = start
        while (at := content.find(b"PK\x07\x08", at)) >= 0:
            if content[at + 8 : at + 12] == struct.pack("<I", at - start):
                return at - start
            at += 1
        raise Unreadable("it is an archive that is damaged")
    if start + size > len(content):
        raise Unreadable("it is an archive that is damaged")
    return size
