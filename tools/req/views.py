"""Combines the main specs with changes in progress.

- The main view is `openspec/specs/` alone.
- A change view is the main specs with one active change applied.
- The working view has every active change applied.
"""

import re
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import NamedTuple

from tools.gitread import as_text, file_contents, git
from tools.req.model import (
    Delta,
    Requirement,
    parse_delta,
    parse_spec,
    split_heading,
    with_heading,
)
from tools.req.records import read_text

MAIN_SPEC = re.compile(r"openspec/specs/(.+)/spec\.md")
CHANGE_SPEC = re.compile(r"openspec/changes/(?!archive/)([^/]+)/specs/(.+)/spec\.md")
PROPOSAL = re.compile(r"openspec/changes/(?!archive/)([^/]+)/proposal\.md")

Source = Callable[[], dict[str, str]]  # each document's path and text


class Fault(NamedTuple):
    """An edit that OpenSpec could not make, or would make to the wrong requirement."""

    id: str
    path: str
    line: int
    rule: str
    message: str


@dataclass(frozen=True)
class View:
    requirements: dict[str, Requirement]
    duplicates: tuple[Requirement, ...]  # those whose ID was already taken
    change: str | None
    faults: tuple[Fault, ...] = ()


def _is_wanted(path: str) -> bool:
    return any(rule.fullmatch(path) for rule in (MAIN_SPEC, CHANGE_SPEC, PROPOSAL))


def disk_source(root: Path) -> Source:
    def read() -> dict[str, str]:
        files = sorted((root / "openspec").rglob("*.md"))
        paths = (file.relative_to(root).as_posix() for file in files)
        return {path: read_text(root, path) for path in paths if _is_wanted(path)}

    return read


def git_source(root: Path, revision: str) -> Source:
    def read() -> dict[str, str]:
        entries = []
        listing = git(root, "ls-tree", "-r", "-z", revision, "--", "openspec")
        for entry in filter(None, listing.split(b"\0")):
            details, path = entry.split(b"\t", 1)
            if _is_wanted(as_text(path)):
                entries.append((as_text(path), details.split()[2]))
        contents = file_contents(root, (blob for _, blob in entries))
        return {
            path: as_text(content or b"").removeprefix("\ufeff")
            for (path, _), content in zip(entries, contents, strict=True)
        }

    return read


def _main(documents: dict[str, str]) -> View:
    requirements: dict[str, Requirement] = {}
    duplicates = []
    for path, text in documents.items():
        if found := MAIN_SPEC.fullmatch(path):
            for one in parse_spec(text, found[1], path):
                if one.id in requirements:
                    duplicates.append(one)
                else:
                    requirements[one.id] = one
    return View(requirements, tuple(duplicates), None)


def _deltas(documents: dict[str, str]) -> dict[str, list[Delta]]:
    """Each active change's edits, one for each spec it touches."""
    deltas: dict[str, list[Delta]] = {}
    for path, text in documents.items():
        if found := CHANGE_SPEC.fullmatch(path):
            delta = parse_delta(text, found[2], path, found[1])
            deltas.setdefault(found[1], []).append(delta)
    return deltas


def _apply(view: View, change: str, deltas: list[Delta]) -> View:
    """The view after a change, with its edits in the order OpenSpec makes them."""
    requirements = dict(view.requirements)
    duplicates = list(view.duplicates)
    faults: list[Fault] = []

    def expect(delta: Delta, heading: str, line: int) -> None:
        id, title = split_heading(heading)
        found = requirements.get(id)
        if (
            found is None
            or found.heading != f"{id} {title}".strip()
            or found.capability != delta.capability
        ):
            message = f"the {delta.capability} spec has no requirement '{heading}' to change"
            faults.append(Fault(id, delta.path, line, "change-target", message))

    for delta in deltas:
        for old, new in delta.renamed:
            expect(delta, old, delta.lines[old])
            before = requirements.pop(split_heading(old)[0], None)
            if before is not None:
                after = with_heading(before, new, change)
                if after.id in requirements:
                    duplicates.append(after)
                requirements[after.id] = after
    for delta in deltas:
        for heading in delta.removed:
            expect(delta, heading, delta.lines[heading])
            requirements.pop(split_heading(heading)[0], None)
    for delta in deltas:
        for one in delta.modified:
            expect(delta, one.heading, one.line)
            requirements[one.id] = one
    for one in (one for delta in deltas for one in delta.added):
        if one.id in requirements:
            duplicates.append(one)
        else:
            requirements[one.id] = one
    return View(requirements, tuple(duplicates), change, tuple(faults))


def _conflicts(deltas: dict[str, list[Delta]]) -> tuple[Fault, ...]:
    """Requirements that two changes edit. The second to be archived would undo the first."""
    first: dict[str, str] = {}
    faults = []
    for change, delta in ((change, delta) for change, found in deltas.items() for delta in found):
        edited = {one.id: one.line for one in delta.modified}
        headings = [*delta.removed, *(old for old, _ in delta.renamed)]
        edited |= {split_heading(heading)[0]: delta.lines[heading] for heading in headings}
        for id, line in edited.items():
            if first.setdefault(id, change) != change:
                message = f"the change '{first[id]}' edits this too; finish one before the other"
                faults.append(Fault(id, delta.path, line, "one-change", message))
    return tuple(faults)


def main_view(source: Source) -> View:
    return _main(source())


def change_views(source: Source) -> list[View]:
    documents = source()
    main = _main(documents)
    return [_apply(main, change, deltas) for change, deltas in sorted(_deltas(documents).items())]


def working_view(source: Source) -> View:
    documents = source()
    view = _main(documents)
    changes = dict(sorted(_deltas(documents).items()))
    for change, deltas in changes.items():
        view = _apply(view, change, deltas)
    return View(view.requirements, view.duplicates, None, _conflicts(changes))
