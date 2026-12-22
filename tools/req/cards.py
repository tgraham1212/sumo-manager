"""Writes requirements as text for people: cards, impact and lists."""

import os
import textwrap
from collections.abc import Iterable
from typing import TextIO

from tools.req import status
from tools.req.facts import Facts, Project

WIDTH = 76
NAMES = 11  # the width of the column of field names
PURPLE, BRIGHT, GREY, END = "\x1b[35m", "\x1b[1m", "\x1b[90m", "\x1b[0m"

Entry = tuple[str, str]  # a value and a note


def use_color(stream: TextIO) -> bool:
    return stream.isatty() and not os.environ.get("NO_COLOR")


def _wrap(text: str) -> list[str]:
    return textwrap.wrap(
        text, WIDTH - NAMES, break_long_words=False, break_on_hyphens=False
    ) or [""]


def _row(name: str, entries: Iterable[Entry], color: bool) -> list[str]:
    def paint(text: str, code: str) -> str:
        return f"{code}{text}{END}" if color and text.strip() else text

    lines = []
    for value, note in entries:
        *before, last = _wrap(value)
        lines += [paint(line, BRIGHT) for line in before]
        if not note:
            lines.append(paint(last, BRIGHT))
        elif len(last) + 4 + len(note) <= WIDTH - NAMES:
            lines.append(f"{paint(last, BRIGHT)}    {paint(note, GREY)}")
        else:
            lines.append(paint(last, BRIGHT))
            lines += [paint(line, GREY) for line in _wrap(note)]
    names = [name] + [""] * (len(lines) - 1)
    return [
        paint(f"{label:<{NAMES}}", PURPLE) + line for label, line in zip(names, lines, strict=True)
    ]


def _parents(project: Project, facts: Facts) -> list[Entry]:
    entries = []
    for number, link in enumerate(facts.requirement.links):
        notes = ["also traces to" if number else "derives"]
        parent = project.view.requirements.get(link.parent)
        if link.parent in facts.suspect_parents and parent is not None:
            notes.append(f"SUSPECT: reviewed at rev {link.reviewed}, now rev {parent.revision}")
        else:
            notes.append(f"reviewed at rev {link.reviewed}")
        entries.append((link.parent, " · ".join(notes)))
    if entries and facts.is_upstream_suspect:
        value, note = entries[-1]
        entries[-1] = (value, f"{note} · upstream suspect")
    return entries or [("none", "")]


def _children(facts: Facts) -> Entry:
    count = len(facts.children_to_review)
    note = f"{count} link{'' if count == 1 else 's'} to review" if count else ""
    return ", ".join(facts.children) or "none", note


def _evidence(facts: Facts, with_results: bool) -> list[Entry]:
    one, evidence = facts.requirement, facts.requirement.evidence
    if evidence is None:
        return [("none", "")]
    if evidence.planned:
        doubt = "planned"
    elif not facts.is_reopened:
        doubt = "re-opens on change"
    elif one.is_need:
        doubt = "RE-OPENED: a child's link is suspect"
    else:
        doubt = f"RE-OPENED: confirmed at rev {evidence.confirmed}, now rev {one.revision}"
    if one.is_need:
        return [("Children", doubt)]
    if evidence.tests:
        entries = []
        for test, result in zip(evidence.tests, facts.results, strict=True):
            has_result = with_results and not evidence.planned
            note = f"{result} · {doubt}" if has_result else doubt
            entries.append((f"Test: {test.partition('::')[2]}", note))
        return entries
    if evidence.method == "Gap":
        doubt = "not verified yet"
    elif evidence.row and not evidence.planned:
        doubt = f"{_checked(facts)} · {doubt}"
    return [(f"{evidence.method}: {evidence.text}", doubt)]


def _checked(facts: Facts) -> str:
    return f"checked {facts.checked}" if facts.checked else "not passed"


def _history(facts: Facts) -> list[Entry]:
    """The newest revision and its state first."""
    current = facts.requirement.revision
    dates = {
        event.revision: event.date
        + (f", pull request #{event.pull_request}" if event.pull_request else "")
        for event in facts.events
    }
    first = [f"rev {current}", facts.state, dates.pop(current or 0, "")]
    earlier = [f"rev {revision} · {when}" for revision, when in reversed(dates.items())]
    return [(line, "") for line in [" · ".join(filter(None, first)), *earlier]]


def fields(
    project: Project, id: str, with_results: bool = True
) -> list[tuple[str, list[Entry]]]:
    """The card's rows, for the terminal and the wiki."""
    facts = project.facts(id)
    one = facts.requirement
    approval = "change needs the owner's approval" if one.criticality == "High" else ""
    rows: list[tuple[str, list[Entry]]] = [
        ("id", [(one.id, "")]),
        ("text", [(one.statement, "")]),
        ("parent", _parents(project, facts)),
        ("children", [_children(facts)]),
        ("verify", _evidence(facts, with_results)),
        ("critical", [(one.criticality, approval)]),
        ("history", _history(facts)),
    ]
    if one.tbr:
        rows.append(("open", [(one.tbr, "")]))
    return rows


def card(project: Project, id: str, color: bool) -> str:
    title = "THE REQUIREMENT, STRUCTURED"
    lines = [f"{BRIGHT}{title}{END}" if color else title, ""]
    for name, entries in fields(project, id):
        lines += _row(name, entries, color)
    return "\n".join(lines) + "\n"


def evidence_status(facts: Facts) -> str:
    evidence = facts.requirement.evidence
    if evidence is None:
        return "no evidence"
    if evidence.planned:
        return "planned"
    if evidence.method == "Gap":
        return "gap"
    if evidence.method == "Test":
        found: str = facts.result
    elif evidence.row:
        found = _checked(facts)
    else:
        found = evidence.method.lower()
    return f"{found}, re-opened" if facts.is_reopened else found


def link_status(facts: Facts) -> str:
    if facts.requirement.is_need:
        return "-"
    if facts.suspect_parents:
        return "link suspect"
    return "upstream suspect" if facts.is_upstream_suspect else "link reviewed"


def _table(rows: list[list[str]]) -> list[str]:
    widths = [max(len(cell) for cell in column) for column in zip(*rows, strict=True)]
    return [
        "  ".join(f"{cell:<{width}}" for cell, width in zip(row, widths, strict=True)).rstrip()
        for row in rows
    ]


def impact(project: Project, id: str) -> str:
    """What is above and below a requirement, to read before editing it."""
    view = project.view
    above, below = status.ancestors(view, id), status.descendants(view, id)
    rows = []
    for depth, one in [(1, view.requirements[id]), *above, *below]:
        facts = project.facts(one.id)
        name = "  " * depth + one.id
        rows.append([name, evidence_status(facts), link_status(facts), facts.state, one.title])
    lines = _table(rows)
    after = 1 + len(above)
    direct = len(status.children(view, id))
    return "\n".join(
        [
            "CHANGING",
            lines[0],
            "",
            "ABOVE",
            *(lines[1:after] or ["  none"]),
            "",
            "BELOW",
            *(lines[after:] or ["  none"]),
            "",
            "If its revision rises, its evidence is re-opened.",
            f"Children whose links need review: {direct}.",
            f"Others below, in doubt: {len(below) - direct}.",
            "",
        ]
    )


def listing(found: list[Facts]) -> str:
    if not found:
        return "No requirements match.\n"
    rows = [["ID", "STATE", "CRITICAL", "EVIDENCE", "LINKS", "TITLE"]]
    for facts in found:
        one = facts.requirement
        rows.append(
            [
                one.id,
                facts.state,
                one.criticality,
                evidence_status(facts),
                link_status(facts),
                one.title,
            ]
        )
    return "\n".join([*_table(rows), "", f"{len(found)} listed", ""])
