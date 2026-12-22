"""Every break of the requirements standard is reported (Project.4.1 and Project.4.8)."""

import re
from collections.abc import Callable
from datetime import date

import pytest

from tests.req_project import SCENARIO, Project, need, requirement
from tools.checks import ROOT
from tools.req.lock import LOCK, write_lock
from tools.req.rules import RULES, Break, check

TODAY = date(2026, 12, 22)
NEEDS = "openspec/specs/needs/spec.md"
BOUTS = "openspec/specs/bouts/spec.md"
FIRST_LINE = 8  # of the first requirement in a spec
ROW = 'Inspection: "Speed" in `openspec/inspection-checklist.md` @1'


@pytest.fixture
def valid(project: Project) -> Project:
    write_lock(project.root)
    return project


def bout(traces: str = "Bouts@1", **changed: str) -> Callable[[Project], None]:
    """Breaks Bouts.1, the first requirement in the bouts spec."""

    def change(project: Project) -> None:
        project.spec("bouts", requirement("Bouts.1", traces, **changed))

    return change


def with_row(row: str) -> Callable[[Project], None]:
    def change(project: Project) -> None:
        file = project.root / "openspec/inspection-checklist.md"
        project.write("openspec/inspection-checklist.md", file.read_text(encoding="utf-8") + row)
        project.spec("bouts", requirement("Bouts.1", "Bouts@1", verified=ROW))

    return change


def retire(project: Project) -> None:
    project.write("openspec/retired-requirements.md", "| ID | Was |\n|---|---|\n| Bouts.1 | x |\n")


def twice(project: Project) -> None:
    project.spec("bouts", requirement("Bouts.1", "Bouts@1"))
    project.spec("other", requirement("Bouts.1", "Bouts@1"))


def misplaced(project: Project) -> None:
    project.spec("bouts")
    project.spec("needs", need(), requirement("Bouts.1", "Bouts@1"))


def loop(project: Project) -> None:
    project.spec(
        "bouts",
        requirement("Bouts.1", "Bouts@1; Bouts.1.1@1"),
        requirement("Bouts.1.1", "Bouts.1@1"),
    )


def unnamed_high(project: Project) -> None:
    project.change(
        added=(requirement("Bouts.2", "Bouts@1", criticality="High"),),
        proposal="# Proposal\n\nBouts.2.1 and Bouts.20 are High.\n",
    )


def edited_twice(project: Project) -> None:
    for name in ("one", "two"):
        project.change(name, modified=(requirement("Bouts.1", "Bouts@1", criticality="Low"),))


def wrong_target(project: Project) -> None:
    project.change(modified=(requirement("Bouts.9", "Bouts@1"),))


CASES: list[tuple[str, str, str, Callable[[Project], None]]] = [
    ("readable", "-", LOCK, lambda p: p.write(LOCK, "x") and None),
    ("format", "Bouts.1", BOUTS, bout(extra="\nIt also ends.")),
    ("one-shall", "Bouts.1", BOUTS, bout(statement="It SHALL start and SHALL end.")),
    ("one-shall", "Bouts.1", BOUTS, bout(statement="It must start.")),
    ("no-shall-not", "Bouts.1", BOUTS, bout(statement="It SHALL NOT stop.")),
    ("banned-term", "Bouts.1", BOUTS, bout(statement="It SHALL be Fast.")),
    ("banned-term", "Bouts.1", BOUTS, bout(statement="It SHALL show names, etc.")),
    ("number-unit", "Bouts.1", BOUTS, bout(statement="It SHALL end within 3.0.")),
    ("number-unit", "Bouts.1", BOUTS, bout(statement="It SHALL hold 1,500, or more.")),
    ("scenario", "Bouts.1", BOUTS, bout(scenarios="")),
    ("scenario", "Bouts.1", BOUTS, bout(scenarios="#### Scenario: A\n- **WHEN** it starts")),
    (
        "scenario",
        "Bouts.1",
        BOUTS,
        bout(scenarios=f"{SCENARIO}\n\n#### Scenario: B\n- **THEN** it ends"),
    ),
    ("id-format", "1.2", BOUTS, lambda p: p.spec("bouts", requirement("1.2", "Bouts@1"))),
    ("id-format", "Bouts.01", BOUTS, lambda p: p.spec("bouts", requirement("Bouts.01", "Bouts@1"))),
    ("id-place", "Saves", BOUTS, lambda p: p.spec("bouts", need("Saves"))),
    ("id-place", "Bouts.1", NEEDS, misplaced),
    ("id-unique", "Bouts.1", "openspec/specs/other/spec.md", twice),
    ("id-retired", "Bouts.1", BOUTS, retire),
    ("id-parent", "Bouts.1", BOUTS, bout(traces="Bouts.1.1@1")),
    ("id-parent", "Bouts.1", BOUTS, lambda p: p.spec("bouts", requirement("Bouts.1"))),
    ("id-parent", "Bouts", NEEDS, lambda p: p.spec("needs", requirement("Bouts", "Bouts.1@1"))),
    ("parent-exists", "Bouts.1", BOUTS, bout(traces="Bouts@1; Nowhere@1")),
    ("parent-exists", "Bouts.1", BOUTS, bout(traces="Bouts@1, Bouts.1.1@1")),
    ("parent-loop", "Bouts.1", BOUTS, loop),
    ("parent-revision", "Bouts.1", BOUTS, bout(traces="Bouts")),
    ("parent-revision", "Bouts.1", BOUTS, bout(traces="Bouts@2")),
    ("evidence-method", "Bouts.1", BOUTS, bout(verified="Hope: it works @1")),
    ("evidence-method", "Bouts.1", BOUTS, bout(verified="")),
    ("evidence-method", "Bouts.1", BOUTS, bout(verified="Children")),
    ("evidence-method", "Bouts.1", BOUTS, bout(verified="Analysis: @1")),
    ("evidence-method", "Bouts", NEEDS, lambda p: p.spec("needs", need(verified="Analysis: x @1"))),
    ("evidence-revision", "Bouts.1", BOUTS, bout(verified="Analysis: a report")),
    ("evidence-revision", "Bouts.1", BOUTS, bout(verified="Analysis: a report @2")),
    ("test-exists", "Bouts.1", BOUTS, bout(verified="Test: by hand @1")),
    ("test-exists", "Bouts.1", BOUTS, bout(verified="Test: `tests/gone.py::test_a` @1")),
    ("test-exists", "Bouts.1", BOUTS, bout(verified="Test: `tests/test_bout.py::test_same` @1")),
    ("test-exists", "Bouts.1", BOUTS, bout(verified="Test: `../outside.py::test_a` @1")),
    ("checklist-row", "Bouts.1", BOUTS, bout(verified=ROW)),
    ("checklist-row", "Bouts.1", BOUTS, bout(verified="Demonstration: we looked @1")),
    (
        "checklist-row",
        "Bouts.1",
        BOUTS,
        with_row("| Speed | Bouts.2@1 | - | 2026-12-01 | Passed |\n"),
    ),
    (
        "checklist-row",
        "Bouts.1",
        BOUTS,
        with_row("| Speed | Bouts.1@2 | - | 2026-12-01 | Passed |\n"),
    ),
    ("checklist-row", "Bouts.1", BOUTS, with_row("| Speed | Bouts.1@1 | x | | Passed |\n")),
    ("need-children", "Bouts", NEEDS, lambda p: p.spec("bouts")),
    ("gap-date", "Bouts.1", BOUTS, bout(verified="Gap: a test")),
    ("gap-date", "Bouts.1", BOUTS, bout(verified="Gap: a test", extra="**TBR:** soon")),
    ("gap-date", "Bouts.1", BOUTS, bout(verified="Gap: a test", extra="**TBR:** 2026-13-01: x")),
    ("gap-date", "Bouts.1", BOUTS, bout(verified="Gap: a test", extra="**TBR:** 2026-12-21: x")),
    ("criticality", "Bouts.1", BOUTS, bout(criticality="Huge")),
    ("revision", "Bouts.1", BOUTS, bout(revision="0")),
    ("revision", "Bouts.1", BOUTS, bout(revision="one")),
    ("change-target", "Bouts.9", "openspec/changes/trial/specs/bouts/spec.md", wrong_target),
    ("one-change", "Bouts.1", "openspec/changes/two/specs/bouts/spec.md", edited_twice),
    ("approval", "Bouts.2", "openspec/changes/trial/specs/bouts/spec.md", unnamed_high),
    ("settled", "Bouts.1", BOUTS, lambda p: p.spec("needs", need(revision="2"))),
    ("settled", "Bouts.1", BOUTS, bout(revision="2")),
    ("settled", "Bouts.1", BOUTS, bout(verified="Planned: Test: `tests/a.py::b`")),
    ("lock-revision", "Bouts.1", BOUTS, bout(statement="It SHALL end within 90 s.")),
    ("lock-record", "Bouts.2", BOUTS, lambda p: p.spec("bouts", requirement("Bouts.2", "Bouts@1"))),
]


@pytest.mark.parametrize(("rule", "id", "path", "change"), CASES)
def test_each_rule_reports_its_break(
    valid: Project, rule: str, id: str, path: str, change: Callable[[Project], None]
):
    change(valid)
    found = [one for one in check(valid.root, TODAY) if one.rule == rule and one.id == id]
    assert found, check(valid.root, TODAY)
    assert found[0].path == path
    assert found[0].blocking
    line = (valid.root / path).read_text(encoding="utf-8").splitlines()[found[0].line - 1]
    where = {"readable": "x", "format": "It also ends."}  # these name the line itself
    assert line.startswith(where.get(rule, f"### Requirement: {id} "))


def test_every_rule_has_a_case():
    assert {rule for rule, *_ in CASES} == set(RULES)


def test_valid_project_has_no_breaks(valid: Project):
    assert check(valid.root, TODAY) == []


@pytest.mark.parametrize(
    "statement",
    [
        "It SHALL end within 3.0 s of the start.",
        "It SHALL match in 100% of runs.",
        "It SHALL hold between 3 and 5 rounds.",
        "It SHALL cost $5 or less.",
        "It SHALL follow Bouts.1.1 and use `retry 3` on 2026-12-22.",
        "It SHALL show a 3-day list of 1,500 names.",
        "It SHALL keep `fast` mode on breakfast.",
        "It SHALL turn 90° left.",
    ],
)
def test_fair_wording_is_accepted(valid: Project, statement: str):
    valid.spec("bouts", requirement("Bouts.1", "Bouts@1", statement=statement))
    rules = {one.rule for one in check(valid.root, TODAY)}
    assert not rules & {"number-unit", "banned-term", "one-shall"}


def test_good_evidence_is_accepted(valid: Project):
    with_row("| Speed | Bouts.9@1; Bouts.1@1 | a \\| b | 2026-12-01 | Passed |\n")(valid)
    assert "checklist-row" not in {one.rule for one in check(valid.root, TODAY)}
    valid.write("ui/clock.test.ts", 'test("counts down", () => {})')
    bout(verified="Test: `ui/clock.test.ts::counts down` @1")(valid)
    assert "test-exists" not in {one.rule for one in check(valid.root, TODAY)}
    bout(verified="Gap: a test", extra="**TBR:** 2026-12-22: write it")(valid)
    assert "gap-date" not in {one.rule for one in check(valid.root, TODAY)}


def test_main_specs_stay_settled(valid: Project):
    valid.change(capability="needs", modified=(need(revision="2", statement="It SHALL be new."),))
    found = check(valid.root, TODAY)
    assert {(one.id, one.rule, one.blocking) for one in found} == {
        ("Bouts", "settled", False),
        ("Bouts.1", "settled", False),
    }

    valid.spec("needs", need(revision="2", statement="It SHALL be new."))
    (valid.root / "openspec/changes/trial/specs/needs/spec.md").unlink()
    blocking = {one.id for one in check(valid.root, TODAY) if one.rule == "settled"}
    assert blocking == {"Bouts", "Bouts.1"}


def test_planned_test_need_not_exist_yet(valid: Project):
    planned = requirement("Bouts.2", "Bouts@1", verified="Planned: Test: `tests/new.py::test_a`")
    valid.change(added=(planned,))
    assert [(one.id, one.rule, one.blocking) for one in check(valid.root, TODAY)] == [
        ("Bouts.2", "settled", False)
    ]


def test_named_high_requirement_is_accepted(valid: Project):
    valid.change(
        added=(requirement("Bouts.2", "Bouts@1", criticality="High"),),
        proposal="# Proposal\n\nHigh: Bouts.2.\n",
    )
    assert check(valid.root, TODAY) == []


def test_reviewed_link_to_a_high_requirement_needs_no_approval(valid: Project):
    valid.spec("bouts", requirement("Bouts.1", "Bouts@1", criticality="High"))
    write_lock(valid.root)
    valid.change(modified=(requirement("Bouts.1", "Bouts@1", criticality="High"),))
    assert check(valid.root, TODAY) == []


def test_raising_criticality_to_high_needs_approval(valid: Project):
    valid.change(modified=(requirement("Bouts.1", "Bouts@1", criticality="High"),))
    assert [(one.id, one.rule) for one in check(valid.root, TODAY)] == [("Bouts.1", "approval")]


def test_two_changes_adding_one_id(valid: Project):
    valid.change("one", added=(requirement("Bouts.2", "Bouts@1"),))
    valid.change("two", added=(requirement("Bouts.2", "Bouts@1"),))
    assert [(one.id, one.rule) for one in check(valid.root, TODAY)] == [("Bouts.2", "id-unique")]


def test_one_break_is_reported_once(valid: Project):
    bout(criticality="Huge")(valid)
    valid.change("one", added=(requirement("Bouts.2", "Bouts@1"),))
    valid.change("two", added=(requirement("Bouts.3", "Bouts@1"),))
    assert len([one for one in check(valid.root, TODAY) if one.rule == "criticality"]) == 1


def test_break_reads_well():
    one = Break("Bouts.1", BOUTS, FIRST_LINE, "one-shall", "has 2 SHALL", True)
    assert str(one) == f"{BOUTS}:8: Bouts.1: has 2 SHALL [one-shall]"


def standard() -> str:
    return (ROOT / "docs" / "requirements.md").read_text(encoding="utf-8")


def test_document_lists_every_rule():
    rows = re.findall(r"^\| `([a-z-]+)` \| (.+?) \|$", standard(), re.MULTILINE)
    assert dict(rows) == RULES
    assert "tests/test_req_rules.py::test_each_rule_reports_its_break" in standard()


def test_worked_example_is_valid(project: Project):
    examples = re.findall(r"^```markdown\n(.+?)^```", standard(), re.MULTILINE | re.DOTALL)
    assert len(examples) == 2
    project.spec("needs", examples[0])
    project.spec("bouts", examples[1])
    write_lock(project.root)
    assert check(project.root, TODAY) == []


def test_this_project_passes():
    assert [str(one) for one in check(ROOT, date.today()) if one.blocking] == []
