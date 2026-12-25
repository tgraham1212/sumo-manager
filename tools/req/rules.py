"""The rules every requirement follows. docs/requirements.md explains them."""

import ast
import os
import re
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import date
from functools import cached_property
from pathlib import Path
from typing import NamedTuple

from tools.req import records, typescript
from tools.req.lock import LOCK, fingerprint, read_lock, write_lock
from tools.req.model import Evidence, Requirement, unread
from tools.req.status import ancestors, children, is_reopened, order, suspect_parents
from tools.req.views import (
    CHANGE_SPEC,
    MAIN_SPEC,
    View,
    change_views,
    disk_source,
    main_view,
    working_view,
)

RULES = {
    "readable": "Every file the check depends on is there and can be read.",
    "format": "Every heading and line is in a part the format has, so nothing goes unchecked.",
    "one-shall": "The statement has exactly one SHALL, and no MUST.",
    "no-shall-not": "The statement is positive: it has no SHALL NOT.",
    "banned-term": "The statement has no banned term from the glossary.",
    "number-unit": "Every number, range or list in the statement is followed by its unit or noun.",
    "scenario": "There is at least one scenario, and each has a WHEN and a THEN.",
    "id-format": "The ID is a need's name, then numbers from 1 separated by dots.",
    "id-place": "Needs are in the needs spec, and all other requirements are elsewhere.",
    "id-unique": "No two requirements share an ID, even in different changes.",
    "id-retired": "A retired ID is not used again, and a removed requirement's ID is retired.",
    "id-parent": "The first parent is the one in the ID. A need has no parent.",
    "parent-exists": "Every parent exists. Parents are separated by semicolons.",
    "parent-loop": "No requirement is above itself.",
    "parent-revision": "Each link gives the parent's reviewed revision, no higher than its own.",
    "evidence-method": "The method is known, and its evidence is written in that method's form.",
    "evidence-revision": "Evidence gives the revision it was confirmed at, no higher than now.",
    "test-exists": "A named test is in the repository and not skipped, unless it is planned.",
    "checklist-row": "A named checklist row covers this requirement's revision, has a date that "
    "is not in the future, and has a result that starts with Passed.",
    "need-children": "A need has at least one requirement below it.",
    "gap-date": "A gap has a TBR line that starts with a date, and the date has not passed.",
    "criticality": "Criticality is High, Medium or Low.",
    "revision": "Revision is a whole number from 1.",
    "change-target": "A change edits only requirements that exist, by their full heading.",
    "one-change": "Only one active change edits a requirement at a time.",
    "approval": "A change's proposal names each High requirement it adds, revises, lowers "
    "or removes.",
    "settled": "The main specs have no suspect link, re-opened evidence or planned evidence.",
    "lock-revision": "The revision rises by exactly 1 when the text changes, and only then.",
    "lock-record": "The recorded revisions match the main specs.",
}

ID = re.compile(r"[A-Z][A-Za-z]*(?:\.[1-9][0-9]*)*")
ID_IN_TEXT = re.compile(r"\b[A-Z][A-Za-z]*(?:\.[0-9]+)+\b")
CODE = re.compile(r"`[^`]*`")
DIGITS = r"[0-9]+(?:[.,][0-9]+)*"
JOIN = r"\s*(?:\+/-|[-–—/:×x±]|,\s*(?:and|or)|,|to|and|or|by|in)\s*"  # 3-5, 10 × 10, 1 in 10
NUMBERS = re.compile(rf"(?<![\w.,]){DIGITS}(?:{JOIN}{DIGITS})*(?:\s+or\s+(?:more|fewer|less)\b)?")
PAIR = re.compile(r"[0-9]+:[0-9]+")  # a time or a ratio
NOT_UNITS = "and|or|but|then|when|while|if|unless|until|before|after|for|from|in|on|at|by|to|with"
UNIT = re.compile(rf"(?!\s+(?:{NOT_UNITS})\b)\s*[^\W\d_]|\s*[%‰°′″$€£¥]|-[^\W\d_]")
IN_CHECKLIST = re.compile(rf"\s*(?:in `{re.escape(records.CHECKLIST)}`)?\s*")
CURRENCY = "$€£¥"
SKIP = re.compile(r"(?:pytest\.)?mark\.skip\b|(?:unittest\.)?skip\b")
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
        file = self._exact_file(path)
        if not name or file is None:
            return False
        text = file.read_text(encoding="utf-8-sig", errors="replace")
        if file.suffix in typescript.LANGUAGES:
            return typescript.has_test(text, file.suffix, name.split("::"))
        if file.suffix != ".py":
            return False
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
        return function.startswith("test") and any(
            isinstance(one, ast.FunctionDef | ast.AsyncFunctionDef)
            and one.name == function
            and not any(SKIP.match(ast.unparse(mark)) for mark in one.decorator_list)
            for one in body
        )

    def _exact_file(self, path: str) -> Path | None:
        """The file, if every letter's case is right. Windows forgives that, and GitHub does not."""
        file = self.root
        for part in path.split("/"):
            if part in ("", ".", "..") or not file.is_dir() or part not in os.listdir(file):
                return None
            file /= part
        return file if file.is_file() else None


def _statement(project: _Project, one: Requirement) -> Found:
    plain = CODE.sub("", one.statement).replace("*", "")
    count = len(re.findall(r"\bSHALL\b", plain))
    if count != 1:
        yield "one-shall", f"the statement has {count} SHALL; it needs exactly 1"
    if re.search(r"\bMUST\b", plain):
        yield "one-shall", "MUST is a second promise; use one SHALL"
    if re.search(r"\bSHALL\s+NOT\b", plain):
        yield "no-shall-not", "say what it SHALL do, in place of SHALL NOT"
    for term, pattern in project.banned:
        if pattern.search(plain):
            yield "banned-term", f"'{term}' is a banned term"
    numbers = records.DATE.sub("", ID_IN_TEXT.sub("", plain))
    for found in NUMBERS.finditer(numbers):
        is_money = numbers[: found.start()].rstrip()[-1:] in tuple(CURRENCY)
        if not is_money and not PAIR.fullmatch(found[0]) and not UNIT.match(numbers, found.end()):
            yield "number-unit", f"'{found[0]}' has no unit"
    if not one.scenarios:
        yield "scenario", "there is no scenario"
    for scenario in one.scenarios:
        for step in ("WHEN", "THEN"):
            if f"**{step}**" not in scenario.text:
                yield "scenario", f"scenario '{scenario.name}' has no **{step}**"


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
    family = [one, *(above for _, above in ancestors(view, one.id))]
    if any(link.parent == one.id for member in family for link in member.links):
        yield "parent-loop", "this requirement is above itself"


def _is_clear(evidence: Evidence) -> bool:
    """Whether all the evidence's text was read, so that no part of it goes unchecked."""
    text = evidence.text
    if evidence.method == "Test":
        codes = len(CODE.findall(text))
        return codes == len(evidence.tests) and not CODE.sub("", text).replace(",", "").strip()
    if evidence.method in ROW_METHODS:
        return IN_CHECKLIST.fullmatch(text.replace(f'"{evidence.row}"', "", 1)) is not None
    return re.search(r"@[0-9]|Planned:", text) is None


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
    if not _is_clear(evidence):
        yield "evidence-method", "part of the evidence is not in the form the standard gives"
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
                yield "test-exists", f"there is no test {test} that would run"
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
    elif row.checked is None or row.checked > project.today:
        yield "checklist-row", f"row '{name}' needs the date it was checked"
    elif not row.passed:
        yield "checklist-row", f"row '{name}' has a result that does not start with 'Passed'"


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


def _approval(view: View, main: View, proposal: str) -> Iterator[Break]:
    for id in sorted({*main.requirements, *view.requirements}, key=order):
        before, after = main.requirements.get(id), view.requirements.get(id)
        versions = [one for one in (after, before) if one is not None]
        is_high = [one.criticality == "High" for one in versions]
        is_same = all(is_high) and len(versions) == 2 and len(set(map(fingerprint, versions))) == 1
        is_named = re.search(rf"(?<![\w.]){re.escape(id)}(?!\w|\.\w)", proposal)
        if any(is_high) and not is_same and not is_named:
            message = f"the proposal of '{view.change}' does not name this for the owner's approval"
            yield Break(id, versions[0].path, versions[0].line, "approval", message, True)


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


def _unread(documents: dict[str, str]) -> Iterator[Break]:
    for path, text in documents.items():
        if MAIN_SPEC.fullmatch(path) or CHANGE_SPEC.fullmatch(path):
            for id, line, message in unread(text, CHANGE_SPEC.fullmatch(path) is not None):
                yield Break(id, path, line, "format", message, True)


def check(root: Path, today: date) -> list[Break]:
    """Every break in the main specs and in each active change, in reading order."""
    try:
        return _check(root, today)
    except records.Unreadable as error:
        return [Break("-", error.path, 1, "readable", error.reason, True)]


def _check(root: Path, today: date) -> list[Break]:
    project = _Project(root, today)
    source = disk_source(root)
    documents = source()
    main = main_view(source)
    found = list(_unread(documents))
    try:
        found += _removed(project, main)
        has_lock = True
    except records.Unreadable as error:
        has_lock = False
        message = f"{error.reason}: restore it with `git checkout origin/main -- {LOCK}`"
        found.append(Break("-", LOCK, 1, "readable", message, True))

    views = [main, *change_views(source)]
    for view in [*views, working_view(source)]:
        found += _duplicates(view)
        found += [Break(*fault, True) for fault in view.faults]
    for view in views:
        is_main = view is main
        if not is_main:
            proposal = documents.get(f"openspec/changes/{view.change}/proposal.md", "")
            found += _approval(view, main, proposal)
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
