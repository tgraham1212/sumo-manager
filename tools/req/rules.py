"""The rules every requirement follows. docs/requirements.md explains them."""

import ast
import re
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import date
from functools import cached_property
from pathlib import Path
from typing import NamedTuple

from tools.req import records
from tools.req.lock import LOCK, fingerprint, read_lock, write_lock
from tools.req.model import Requirement
from tools.req.status import ancestors, children, is_reopened, order, suspect_parents
from tools.req.views import View, change_views, disk_source, main_view, working_view

RULES = {
    "one-shall": "The statement has exactly one SHALL.",
    "no-shall-not": "The statement is positive: it has no SHALL NOT.",
    "banned-term": "The statement has no banned term from the glossary.",
    "number-unit": "Every number in the statement is followed by a unit or a word.",
    "scenario": "There is at least one scenario, and each has a WHEN and a THEN.",
    "id-format": "The ID is a need's name, then numbers from 1 separated by dots.",
    "id-place": "Needs are in the needs spec, and all other requirements are elsewhere.",
    "id-unique": "No two requirements share an ID, even in different changes.",
    "id-retired": "A retired ID is not used again, and a removed requirement's ID is retired.",
    "id-parent": "The first parent is the one in the ID. A need has no parent.",
    "parent-exists": "Every parent exists. Parents are separated by semicolons.",
    "parent-loop": "No requirement is above itself.",
    "parent-revision": "Each link gives the parent's reviewed revision, no higher than its own.",
    "evidence-method": "The method is known, and says what the evidence is.",
    "evidence-revision": "Evidence gives the revision it was confirmed at, no higher than now.",
    "test-exists": "A named test is in the repository, unless it is planned.",
    "checklist-row": "A named checklist row covers this requirement's revision and has a date.",
    "need-children": "A need has at least one requirement below it.",
    "gap-date": "A gap has a TBR line that starts with a date, and the date has not passed.",
    "criticality": "Criticality is High, Medium or Low.",
    "revision": "Revision is a whole number from 1.",
    "approval": "A change's proposal names each High requirement it adds or revises.",
    "settled": "The main specs have no suspect link, re-opened evidence or planned evidence.",
    "lock-revision": "The revision rises by exactly 1 when the text changes, and only then.",
    "lock-record": "The recorded revisions match the main specs.",
}

ID = re.compile(r"[A-Z][A-Za-z]*(?:\.[1-9][0-9]*)*")
ID_IN_TEXT = re.compile(r"\b[A-Z][A-Za-z]*(?:\.[0-9]+)+\b")
CODE = re.compile(r"`[^`]*`")
NUMBER = re.compile(r"(?<![\w.,])[0-9]+(?:[.,][0-9]+)*")
UNIT = re.compile(r"\s*[^\W\d_]|\s*[%‰°′″$€£¥]|-[^\W\d_]")
CURRENCY = "$€£¥"
TEXT_METHODS = {"Analysis", "Gap"}
ROW_METHODS = {"Inspection", "Demonstration"}
METHODS = {"Test"} | TEXT_METHODS | ROW_METHODS

Found = Iterator[tuple[str, str]]  # a rule, and what is wrong


class Break(NamedTuple):
    id: str
    path: str
    line: int
    rule: str
    message: str
    blocking: bool

    def __str__(self) -> str:
        return f"{self.path}:{self.line}: {self.id}: {self.message} [{self.rule}]"


@dataclass(frozen=True)
class _Project:
    root: Path
    today: date

    @cached_property
    def banned(self) -> list[tuple[str, re.Pattern[str]]]:
        return [
            (term, re.compile(rf"(?<![\w-]){re.escape(term)}(?![\w-])", re.IGNORECASE))
            for term in records.banned_terms(self.root)
        ]

    @cached_property
    def retired(self) -> set[str]:
        return records.retired_ids(self.root)

    @cached_property
    def rows(self) -> dict[str, records.Row]:
        return records.checklist(self.root)

    @cached_property
    def lock(self) -> dict[str, tuple[int, str]]:
        return read_lock(self.root)

    def has_test(self, reference: str) -> bool:
        path, _, name = reference.partition("::")
        file = (self.root / path).resolve()
        if not name or not file.is_relative_to(self.root.resolve()) or not file.is_file():
            return False
        text = file.read_text(encoding="utf-8-sig", errors="replace")
        if file.suffix != ".py":
            return name in text
        try:
            tree = ast.parse(text)
        except SyntaxError:
            return False
        body: list[ast.stmt] = tree.body
        *classes, function = name.split("::")
        for wanted in classes:
            body = next(
                (one.body for one in body if isinstance(one, ast.ClassDef) and one.name == wanted),
                [],
            )
        kinds = (ast.FunctionDef, ast.AsyncFunctionDef)
        return any(isinstance(one, kinds) and one.name == function for one in body)


def _statement(project: _Project, one: Requirement) -> Found:
    plain = CODE.sub("", one.statement)
    count = len(re.findall(r"\bSHALL\b", plain))
    if count != 1:
        yield "one-shall", f"the statement has {count} SHALL; it needs exactly 1"
    if re.search(r"\bSHALL\s+NOT\b", plain):
        yield "no-shall-not", "say what it SHALL do, in place of SHALL NOT"
    for term, pattern in project.banned:
        if pattern.search(plain):
            yield "banned-term", f"'{term}' is a banned term"
    numbers = records.DATE.sub("", ID_IN_TEXT.sub("", plain))
    for found in NUMBER.finditer(numbers):
        is_money = numbers[: found.start()].rstrip()[-1:] in tuple(CURRENCY)
        if not is_money and not UNIT.match(numbers, found.end()):
            yield "number-unit", f"'{found[0]}' has no unit"
    if not one.scenarios:
        yield "scenario", "there is no scenario"
    for scenario in one.scenarios:
        for step in ("WHEN", "THEN"):
            if f"**{step}**" not in scenario.text:
                yield "scenario", f"scenario '{scenario.name}' has no {step}"


def _identity(project: _Project, one: Requirement) -> Found:
    if not ID.fullmatch(one.id):
        yield "id-format", "the heading does not start with an ID such as Bouts.3.2"
    if one.is_need != (one.capability == "needs"):
        yield "id-place", "only needs, and every need, belong in openspec/specs/needs/spec.md"
    if one.id in project.retired:
        yield "id-retired", "this ID is retired and cannot be used again"
    if one.is_need:
        if one.links:
            yield "id-parent", "a need has no parent"
    else:
        primary = one.id.rpartition(".")[0]
        if not one.links or one.links[0].parent != primary:
            yield "id-parent", f"the ID says the first parent is {primary}"


def _links(view: View, one: Requirement) -> Found:
    for link in one.links:
        parent = view.requirements.get(link.parent)
        if parent is None:
            yield "parent-exists", f"there is no requirement '{link.parent}'"
        elif link.reviewed is None:
            yield "parent-revision", f"the link to {link.parent} needs a revision, such as @1"
        elif parent.revision is not None and link.reviewed > parent.revision:
            yield (
                "parent-revision",
                f"{link.parent} is at revision {parent.revision}, not {link.reviewed}",
            )
    if any(one.id in (link.parent for link in above.links) for _, above in ancestors(view, one.id)):
        yield "parent-loop", "this requirement is above itself"


def _evidence(project: _Project, view: View, one: Requirement) -> Found:
    evidence = one.evidence
    if one.is_need:
        if evidence is None or evidence.method != "Children":
            yield "evidence-method", "a need says 'Children'"
        if not children(view, one.id):
            yield "need-children", "no requirement traces to this need"
        return
    if evidence is None or evidence.method not in METHODS:
        yield "evidence-method", f"use one of: {', '.join(sorted(METHODS))}"
        return
    if evidence.method in TEXT_METHODS and not evidence.text:
        yield "evidence-method", f"{evidence.method} does not say what it is"
    if evidence.method != "Gap" and not evidence.planned:
        if evidence.confirmed is None:
            yield "evidence-revision", "the evidence needs the revision it was confirmed at"
        elif one.revision is not None and evidence.confirmed > one.revision:
            yield "evidence-revision", f"revision {evidence.confirmed} does not exist yet"
    if evidence.method == "Test":
        if not evidence.tests:
            yield "test-exists", "no test is named; use `path::name`"
        for test in evidence.tests:
            if not evidence.planned and not project.has_test(test):
                yield "test-exists", f"there is no test {test}"
    if evidence.method in ROW_METHODS and not evidence.planned:
        yield from _checklist_row(project, one)


def _checklist_row(project: _Project, one: Requirement) -> Found:
    assert one.evidence is not None
    name = one.evidence.row
    row = project.rows.get(name or "")
    wanted = f"{one.id}@{one.evidence.confirmed}"
    if name is None:
        yield "checklist-row", 'name the checklist row in "quotes"'
    elif row is None:
        yield "checklist-row", f"the checklist has no row '{name}'"
    elif wanted not in row.covers:
        yield "checklist-row", f"row '{name}' does not cover {wanted}"
    elif not row.checked:
        yield "checklist-row", f"row '{name}' has no date"


def _open_items(project: _Project, one: Requirement) -> Found:
    is_gap = one.evidence is not None and one.evidence.method == "Gap"
    if not is_gap and not one.tbr:
        return
    due = records.as_date(one.tbr[:10])
    if due is None:
        yield "gap-date", "it needs a TBR line that starts with a date, such as 2027-01-31"
    elif due < project.today:
        yield "gap-date", f"it was due on {due}"


def _fields(one: Requirement) -> Found:
    if one.criticality not in ("High", "Medium", "Low"):
        yield "criticality", "use High, Medium or Low"
    if one.revision is None or one.revision < 1:
        yield "revision", "the revision is a whole number from 1"


def _settled(view: View, one: Requirement) -> Found:
    for parent in suspect_parents(view, one.id):
        yield "settled", f"the link to {parent} is suspect: review it against the new text"
    if is_reopened(view, one.id):
        if one.is_need:
            yield "settled", "re-opened until every child is reviewed"
        else:
            yield "settled", "the evidence is re-opened: confirm it against the new text"
    if one.evidence is not None and one.evidence.planned:
        yield "settled", "the evidence is only planned"


def _revision_text(project: _Project, one: Requirement, is_main: bool) -> Found:
    if one.revision is None:
        return
    recorded, text = project.lock.get(one.id, (0, ""))
    changed = fingerprint(one) != text
    expected = recorded + 1 if changed else recorded
    if one.revision != expected:
        if not changed:
            yield "lock-revision", f"the text is unchanged, so this is still revision {expected}"
        elif recorded:
            yield "lock-revision", f"the text changed, so this is revision {expected}"
        else:
            yield "lock-revision", "a new requirement starts at revision 1"
    elif changed and is_main:
        yield "lock-record", "run `python -m tools.req lock` to record this revision"


def _approval(view: View, main: View, one: Requirement, proposal: str) -> Found:
    if one.change != view.change or one.criticality != "High":
        return
    before = main.requirements.get(one.id)
    is_same = (
        before is not None
        and before.criticality == "High"
        and fingerprint(before) == fingerprint(one)
    )
    if not is_same and not re.search(rf"(?<![\w.]){re.escape(one.id)}(?!\w|\.\w)", proposal):
        yield "approval", "the proposal does not name this High requirement for approval"


def _removed(project: _Project, main: View) -> Iterator[Break]:
    for id in sorted(set(project.lock) - set(main.requirements), key=order):
        if id in project.retired:
            message = "run `python -m tools.req lock` to drop this retired requirement"
            yield Break(id, LOCK, 1, "lock-record", message, True)
        else:
            message = f"it was removed, so list its ID in {records.RETIRED}"
            yield Break(id, LOCK, 1, "id-retired", message, True)


def _duplicates(view: View) -> Iterator[Break]:
    for one in view.duplicates:
        yield Break(one.id, one.path, one.line, "id-unique", "this ID is already used", True)


def check(root: Path, today: date) -> list[Break]:
    """Every break in the main specs and in each active change, in reading order."""
    project = _Project(root, today)
    source = disk_source(root)
    documents = source()
    main = main_view(source)
    found: list[Break] = []
    try:
        found += _removed(project, main)
        has_lock = True
    except ValueError:
        has_lock = False
        message = "the file is damaged: restore it from main, or delete it and run `lock`"
        found.append(Break("-", LOCK, 1, "lock-record", message, True))

    views = [main, *change_views(source)]
    for view in [*views, working_view(source)]:
        found += _duplicates(view)
    for view in views:
        is_main = view is main
        proposal = documents.get(f"openspec/changes/{view.change}/proposal.md", "")
        for one in view.requirements.values():
            problems = [
                *_statement(project, one),
                *_identity(project, one),
                *_links(view, one),
                *_evidence(project, view, one),
                *_open_items(project, one),
                *_fields(one),
            ]
            if has_lock:
                problems += _revision_text(project, one, is_main)
            if not is_main:
                problems += _approval(view, main, one, proposal)
            found += [Break(one.id, one.path, one.line, *problem, True) for problem in problems]
            found += [
                Break(one.id, one.path, one.line, *problem, is_main)
                for problem in _settled(view, one)
            ]

    # A change view repeats what it did not change. Blocking comes first, so it is kept.
    once = {found[:5]: found for found in sorted(found, key=lambda one: one.blocking)}
    return sorted(once.values(), key=lambda one: (one.path, one.line, one.rule, one.message))


def lock(root: Path, today: date) -> list[Break]:
    """Records the main specs' revisions. Returns the breaks that prevent it."""
    in_the_way = [
        one for one in check(root, today) if one.blocking and one.rule != "lock-record"
    ]
    if not in_the_way:
        write_lock(root)
    return in_the_way
