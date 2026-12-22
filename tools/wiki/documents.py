"""Copies the project's documents for the wiki, with links that work from there."""

import posixpath
import re
from collections.abc import Callable
from pathlib import Path
from urllib.parse import quote, unquote

FENCE = re.compile(r" {0,3}(```+|~~~+)")
CODE_SPAN = re.compile(r"(`+)(?!`).*?(?<!`)\1(?!`)")
ADDRESS = r"(<[^>]*>|[^\s()]*(?:\([^\s()]*\)[^\s()]*)*)"
INLINE = re.compile(r"(!?)(\[(?:[^\[\]]|\[[^\]]*\])*\]\()" + ADDRESS)
DEFINED = re.compile(r"()(^ {0,3}\[[^\]]+\]:\s+)(<[^>]*>|\S+)")
HEADING = re.compile(r"^ {0,3}#{1,6}\s+(.+?)\s*#*\s*$")
PROPERTIES = re.compile(r"\A---\n.*?^---\n", re.DOTALL | re.MULTILINE)


def find_documents(copy: Path) -> dict[str, str]:
    """Each document's path and text, outside folders whose names start with a dot."""
    found = {}
    for file in sorted(copy.rglob("*.md")):
        path = file.relative_to(copy)
        if file.is_file() and not any(part.startswith(".") for part in path.parts):
            text = file.read_text(encoding="utf-8-sig", errors="replace")
            found[path.as_posix()] = text.replace("\r\n", "\n")
    return found


def _lines(text: str) -> list[tuple[str, bool]]:
    """Each line, and whether it is ordinary text and not a code example."""
    lines, fence = [], ""
    for line in text.split("\n"):
        mark = FENCE.match(line)
        if fence:
            lines.append((line, False))
            if mark and mark[1].startswith(fence) and not line.strip().strip(fence[0]):
                fence = ""
        else:
            fence = mark[1] if mark else ""
            lines.append((line, not fence))
    return lines


def _headings(text: str) -> dict[str, str]:
    """GitHub's short name for each heading, and the heading, which is what Obsidian uses."""
    found: dict[str, str] = {}
    for line, is_text in _lines(text):
        if is_text and (heading := HEADING.match(line)):
            short = re.sub(r"[^\w\- ]", "", heading[1].lower()).replace(" ", "-")
            found.setdefault(short, heading[1])
    return found


def _outside_code(line: str, change: Callable[[str], str]) -> str:
    """Changes a line but not its code. Each piece of code is held back behind a mark, because
    a link's own words may be code."""
    held: list[str] = []

    def hold(span: re.Match[str]) -> str:
        held.append(span[0])
        return "\0"

    changed = change(CODE_SPAN.sub(hold, line.replace("\0", "")))
    return re.sub("\0", lambda _: held.pop(0), changed)


def copy_of(path: str, documents: dict[str, str], site: str, notice: str) -> str:
    """One document, with the notice above its text."""

    def target(found: re.Match[str]) -> str:
        image, before, address = found[1], found[2], found[3].strip("<>")
        place, _, part = address.partition("#")
        if re.match(r"[a-zA-Z][a-zA-Z0-9+.-]*:|/", address) or not address:
            return found[0]
        full = posixpath.normpath(posixpath.join(posixpath.dirname(path), unquote(place)))
        if not place:
            full = path
        if full in documents:
            heading = _headings(documents[full]).get(unquote(part).lower())
            return f"{image}{before}{place}{'#' + quote(heading or part) if part else ''}"
        if full.startswith(".."):
            return found[0]
        kind = "raw" if image else "blob"
        return f"{image}{before}{site}/{kind}/main/{quote(full)}{'#' + part if part else ''}"

    def change(line: str) -> str:
        return INLINE.sub(target, DEFINED.sub(target, line))

    text = documents[path]
    properties = PROPERTIES.match(text)
    start = properties.end() if properties else 0
    body = "\n".join(
        _outside_code(line, change) if is_text else line for line, is_text in _lines(text[start:])
    )
    return f"{text[:start]}{notice}\n\n{body.lstrip(chr(10))}"
