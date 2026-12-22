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


@dataclass(frozen=True)
class Delta:
    change: str
    added: tuple[Requirement, ...]
    modified: tuple[Requirement, ...]
    removed: tuple[str, ...]  # headings
    renamed: tuple[tuple[str, str], ...]  # headings, from and to


@dataclass
class _Block:
    section: str
    heading: str
    line: int
    lines: list[tuple[str, bool]] = field(default_factory=list)  # text, and whether it is code


def split_heading(heading: str) -> tuple[str, str]:
    """The ID and title. A heading without an ID gives its first word, which the rules reject."""
    first, _, rest = heading.partition(" ")
    return first, rest.strip()


def with_heading(requirement: Requirement, heading: str, change: str) -> Requirement:
    id, title = split_heading(heading)
    return replace(requirement, id=id, title=title, change=change)


def _lines(text: str) -> Iterator[tuple[int, str, bool]]:
    """Each line's number and text, and whether it is in a code block."""
    fence = ""
    for number, line in enumerate(text.splitlines(), start=1):
        mark = re.match(r"\s*(`{3,}|~{3,})", line)
        if fence:
            yield number, line, True
            if mark and mark[1].startswith(fence) and not line.strip().strip(fence[0]):
                fence = ""
        elif mark and mark[1][0] not in line.strip().lstrip(mark[1][0]):
            fence = mark[1]
            yield number, line, True
        else:
            yield number, line, False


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
            current.lines.append((line, is_code))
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


def _requirement(block: _Block, capability: str, path: str, change: str | None) -> Requirement:
    statement: list[str] = []
    fields: dict[str, list[str]] = {}
    scenarios: list[tuple[str, list[str]]] = []
    target: list[str] | None = statement
    for line, is_code in block.lines:
        if not is_code and (found := SCENARIO.match(line)):
            target = []
            scenarios.append((found[1], target))
        elif not is_code and not scenarios and (found := FIELD.match(line)):
            target = fields.setdefault(found[1], [])
            target.append(found[2])
        elif not line.strip() and target is not statement and not scenarios:
            target = None  # a blank line ends a field
        elif target is not None:
            target.append(line)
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

    def under(section: str) -> tuple[Requirement, ...]:
        return tuple(
            _requirement(block, capability, path, change)
            for block in blocks
            if block.section == section
        )

    plain = (line for _, line, is_code in _lines(text) if not is_code)
    renames = [found for line in plain if (found := RENAME.match(line))]
    old = [found[2] for found in renames if found[1] == "FROM"]
    new = [found[2] for found in renames if found[1] == "TO"]
    return Delta(
        change=change,
        added=under("ADDED Requirements"),
        modified=under("MODIFIED Requirements"),
        removed=tuple(block.heading for block in blocks if block.section == "REMOVED Requirements"),
        renamed=tuple(zip(old, new, strict=False)),
    )
