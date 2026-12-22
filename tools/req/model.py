"""Reads requirements from OpenSpec's documents."""

import re
from collections.abc import Iterator
from dataclasses import dataclass, field, replace
from typing import NamedTuple

HEADING = re.compile(r"### Requirement:\s*(.+?)\s*$")
SCENARIO = re.compile(r"#### Scenario:\s*(.*?)\s*$")
SECTION = re.compile(r"#{1,2} +(.+?)\s*$")
FIELD = re.compile(
    r"\*\*(Rationale|Traces to|Verified by|Criticality|Revision|TBR):\*\*\s*(.*?)\s*$"
)
RENAME = re.compile(r"-\s*(FROM|TO):\s*`?(?:### Requirement:\s*)?(.+?)`?\s*$")
LINK = re.compile(r"(\S+?)\s*@([0-9]+)")
NAMES = "Rationale|Traces to|Verified by|Criticality|Revision|TBR"
ALMOST_FIELD = re.compile(
    rf"\s*(?:[-*+]\s+)?(?:(?:\*\*|__)?\s*(?:{NAMES})\s*(?:\*\*|__)?\s*:"
    r"|\*\*[^*]+(?::\*\*|\*\*\s*:))",
    re.IGNORECASE,
)
ALMOST_HEADING = re.compile(
    r"\s*#{1,6}(?:\s|[A-Za-z*])|.*#{1,6}\s*Requirement:", re.IGNORECASE
)
SPEC_SECTIONS = ("Purpose", "Requirements")
CHANGE_SECTIONS = (
    "Purpose",
    "ADDED Requirements",
    "MODIFIED Requirements",
    "REMOVED Requirements",
    "RENAMED Requirements",
)
CONFIRMED = re.compile(r"\s*@(\d+)\s*$")
QUOTED = re.compile(r'"([^"]+)"')
CODE = re.compile(r"`([^`]+)`")


class Link(NamedTuple):
    parent: str
    reviewed: int | None  # the parent's revision when the link was last reviewed


class Evidence(NamedTuple):
    method: str
    text: str
    tests: tuple[str, ...]  # "path::name"
    row: str | None  # in the inspection checklist
    confirmed: int | None  # this requirement's revision when the evidence was confirmed
    planned: bool


class Scenario(NamedTuple):
    name: str
    text: str


@dataclass(frozen=True)
class Requirement:
    id: str
    title: str
    statement: str
    rationale: str
    links: tuple[Link, ...]
    evidence: Evidence | None
    criticality: str
    revision: int | None
    tbr: str
    scenarios: tuple[Scenario, ...]
    capability: str
    path: str
    line: int
    change: str | None  # the active change this text comes from

    @property
    def is_need(self) -> bool:
        return "." not in self.id

    @property
    def heading(self) -> str:
        return f"{self.id} {self.title}".strip()


@dataclass(frozen=True)
class Delta:
    change: str
    capability: str
    path: str
    added: tuple[Requirement, ...]
    modified: tuple[Requirement, ...]
    removed: tuple[str, ...]  # headings
    renamed: tuple[tuple[str, str], ...]  # headings, from and to
    lines: dict[str, int]  # where each removed or renamed heading is


class Unread(NamedTuple):
    """Text that is not part of the format, so nothing would check it."""

    id: str
    line: int
    message: str


@dataclass
class _Block:
    section: str
    heading: str
    line: int
    lines: list["_Line"] = field(default_factory=list)


class _Line(NamedTuple):
    number: int
    text: str
    is_code: bool


class _Parts(NamedTuple):
    statement: list[str]
    fields: dict[str, list[str]]
    scenarios: list[tuple[str, list[str]]]
    unread: list[tuple[int, str]]


def split_heading(heading: str) -> tuple[str, str]:
    """The ID and title. A heading without an ID gives its first word, which the rules reject."""
    first, _, rest = heading.partition(" ")
    return first, rest.strip()


def with_heading(requirement: Requirement, heading: str, change: str) -> Requirement:
    id, title = split_heading(heading)
    return replace(requirement, id=id, title=title, change=change)


def _lines(text: str) -> Iterator[_Line]:
    fence = ""
    for number, line in enumerate(text.splitlines(), start=1):
        mark = re.match(r"\s*(`{3,}|~{3,})", line)
        if fence:
            yield _Line(number, line, True)
            if mark and mark[1].startswith(fence) and not line.strip().strip(fence[0]):
                fence = ""
        elif mark and mark[1][0] not in line.strip().lstrip(mark[1][0]):
            fence = mark[1]
            yield _Line(number, line, True)
        else:
            yield _Line(number, line, False)


def _blocks(text: str) -> list[_Block]:
    blocks: list[_Block] = []
    current: _Block | None = None
    section = ""
    for number, line, is_code in _lines(text):
        if not is_code and (found := SECTION.match(line)):
            section, current = found[1], None
        elif not is_code and (found := HEADING.match(line)):
            current = _Block(section, found[1], number)
            blocks.append(current)
        elif current is not None:
            current.lines.append(_Line(number, line, is_code))
    return blocks


def _words(lines: list[str]) -> str:
    return " ".join(" ".join(lines).split())


def _whole_number(text: str) -> int | None:
    return int(text) if re.fullmatch(r"[0-9]+", text) else None


def _links(text: str) -> tuple[Link, ...]:
    links = []
    for part in filter(None, (one.strip() for one in text.split(";"))):
        found = LINK.fullmatch(part)
        links.append(Link(found[1], int(found[2])) if found else Link(part, None))
    return tuple(links)


def _evidence(text: str) -> Evidence | None:
    if not text:
        return None
    planned = text.startswith("Planned:")
    text = text.removeprefix("Planned:").strip()
    confirmed = CONFIRMED.search(text)
    text = CONFIRMED.sub("", text)
    method, _, rest = (part.strip() for part in text.partition(":"))
    tests: list[str] = []
    if method == "Test":
        path = ""
        for code in CODE.findall(rest):
            named, separator, name = code.partition("::")
            path = named or path  # "::name" is in the same file as the one before
            if separator:
                tests.append(f"{path}::{name}")
    row = QUOTED.search(rest) if method in ("Inspection", "Demonstration") else None
    return Evidence(
        method,
        rest,
        tuple(tests),
        row[1] if row else None,
        int(confirmed[1]) if confirmed else None,
        planned,
    )


def _parts(block: _Block) -> _Parts:
    statement: list[str] = []
    fields: dict[str, list[str]] = {}
    scenarios: list[tuple[str, list[str]]] = []
    unread: list[tuple[int, str]] = []
    target: list[str] | None = statement
    for number, line, is_code in block.lines:
        if not is_code and (found := SCENARIO.match(line)):
            target = []
            scenarios.append((found[1], target))
        elif not is_code and not scenarios and (found := FIELD.match(line)):
            target = fields.setdefault(found[1], [])
            target.append(found[2])
        elif not is_code and ALMOST_FIELD.match(line) and not _is_step(line, bool(scenarios)):
            unread.append(
                (number, "write a field as **Name:** at the start of a line, above the scenarios")
            )
        elif not line.strip() and target is not statement and not scenarios:
            target = None  # a blank line ends a field
        elif target is not None:
            target.append(line)
        elif line.strip():
            unread.append((number, "this text is not in the statement, a field or a scenario"))
    return _Parts(statement, fields, scenarios, unread)


def _is_step(line: str, in_scenario: bool) -> bool:
    """A scenario may have bold words of its own, but not a requirement's field."""
    return in_scenario and not re.match(
        rf"\s*(?:[-*+]\s+)?(?:\*\*|__)?\s*(?:{NAMES})\b", line, re.IGNORECASE
    )


def _requirement(block: _Block, capability: str, path: str, change: str | None) -> Requirement:
    statement, fields, scenarios, _ = _parts(block)
    id, title = split_heading(block.heading)
    value = {name: _words(lines) for name, lines in fields.items()}
    return Requirement(
        id=id,
        title=title,
        statement=_words(statement),
        rationale=value.get("Rationale", ""),
        links=_links(value.get("Traces to", "")),
        evidence=_evidence(value.get("Verified by", "")),
        criticality=value.get("Criticality", ""),
        revision=_whole_number(value.get("Revision", "")),
        tbr=value.get("TBR", ""),
        scenarios=tuple(Scenario(name, _words(lines)) for name, lines in scenarios),
        capability=capability,
        path=path,
        line=block.line,
        change=change,
    )


def parse_spec(text: str, capability: str, path: str) -> list[Requirement]:
    return [_requirement(block, capability, path, None) for block in _blocks(text)]


def parse_delta(text: str, capability: str, path: str, change: str) -> Delta:
    blocks = _blocks(text)
    removed = [block for block in blocks if block.section == "REMOVED Requirements"]

    def under(section: str) -> tuple[Requirement, ...]:
        return tuple(
            _requirement(block, capability, path, change)
            for block in blocks
            if block.section == section
        )

    plain = (line for line in _lines(text) if not line.is_code)
    renames = [(line.number, found) for line in plain if (found := RENAME.match(line.text))]
    old = [found[2] for _, found in renames if found[1] == "FROM"]
    new = [found[2] for _, found in renames if found[1] == "TO"]
    return Delta(
        change=change,
        capability=capability,
        path=path,
        added=under("ADDED Requirements"),
        modified=under("MODIFIED Requirements"),
        removed=tuple(block.heading for block in removed),
        renamed=tuple(zip(old, new, strict=False)),
        lines={found[2]: number for number, found in renames}
        | {block.heading: block.line for block in removed},
    )


def _open_code_block(text: str) -> int | None:
    """The line where a code block starts that never ends, hiding all that follows."""
    *lines, after = _lines(f"{text}\nafter")
    if not after.is_code:
        return None
    return max((line.number for line in lines if not line.is_code), default=0) + 1


def unread(text: str, is_change: bool) -> list[Unread]:
    """Everything in a document that the format does not cover.

    OpenSpec is more forgiving than this parser. Without this, it could accept a requirement
    that no rule ever looked at.
    """
    allowed = CHANGE_SECTIONS if is_change else SPEC_SECTIONS
    lines = list(_lines(text))
    found: list[Unread] = []
    if (start := _open_code_block(text)) is not None:
        found.append(Unread("-", start, "this code block never ends"))
    section = ""
    seen: list[str] = []
    in_block = False
    expected = "FROM"
    for number, line, is_code in lines:
        if not is_code and (heading := HEADING.match(line)):
            in_block = section not in ("", "Purpose", "RENAMED Requirements")
            if not in_block:
                found.append(Unread("-", number, "a requirement cannot be in this section"))
            elif not heading[1].strip():
                found.append(Unread("-", number, "this requirement has no heading"))
        elif not is_code and (heading := SECTION.match(line)) and (
            (line.startswith("## ") and heading[1] in allowed and heading[1] not in seen)
            or (line.startswith("# ") and not section)
        ):
            in_block = False
            if line.startswith("## "):
                section = heading[1]
                seen.append(section)
        elif section == "RENAMED Requirements" and (rename := RENAME.match(line)) and not is_code:
            if rename[1] != expected:
                found.append(Unread("-", number, "each FROM is followed by its TO"))
            expected = "TO" if rename[1] == "FROM" else "FROM"
        elif not is_code and ALMOST_HEADING.match(line):
            if not (in_block and SCENARIO.match(line)):
                message = f"'{line.strip()}' is not a heading the format has here"
                found.append(Unread("-", number, message))
        elif line.strip() and not in_block and section not in ("", "Purpose"):
            found.append(Unread("-", number, "this text is not part of any requirement"))
    if expected == "TO":
        found.append(Unread("-", len(lines), "the last FROM has no TO"))
    for block in _blocks(text):
        if block.section != "REMOVED Requirements":
            id, _ = split_heading(block.heading)
            found += [Unread(id, number, message) for number, message in _parts(block).unread]
    return sorted(found, key=lambda one: one.line)
