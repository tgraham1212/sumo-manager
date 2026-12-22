"""Ways a broken requirement could pass unnoticed, found by trying to break the tool."""

from datetime import date

import pytest

from tests.req_project import Project, requirement
from tools.req.__main__ import main
from tools.req.lock import LOCK, write_lock
from tools.req.rules import check, lock

TODAY = date(2026, 12, 22)
BOUTS = "openspec/specs/bouts/spec.md"
TRIAL = "openspec/changes/trial/specs/bouts/spec.md"
CHANGED = "The game SHALL finish a bout within 5 s."
SAME_SEED = "tests/test_bout.py::test_same_seed"


@pytest.fixture
def valid(project: Project) -> Project:
    write_lock(project.root)
    return project


def rules(project: Project) -> set[str]:
    return {one.rule for one in check(project.root, TODAY) if one.blocking}


def edit(project: Project, path: str, old: str, new: str) -> None:
    text = (project.root / path).read_text(encoding="utf-8")
    assert old in text
    project.write(path, text.replace(old, new, 1))


# Text that is not read


@pytest.mark.parametrize(
    ("old", "new"),
    [
        ("#### Scenario: It happens", "It also saves within 9.\n\n#### Scenario: It happens"),
        ("#### Scenario: It happens", "#### Scenario 1: X\n- a\n\n#### Scenario: It happens"),
        ("#### Scenario: It happens", "#### scenario: X\n- a\n\n#### Scenario: It happens"),
        ("#### Scenario: It happens", "#### Edge case\n- a\n\n#### Scenario: It happens"),
        ("- **THEN** it ends", "- **THEN** it ends\n\n#### Scenario 2: X\n- **WHEN** a"),
        ("**Revision:** 1", "**Revision:** 1\n**TBR**: 2020-01-01"),
        ("**Revision:** 1", "**Revision:** 1\n\n- **TBR:** 2020-01-01"),
        ("**Revision:** 1", "**Revision:** 1\n**TRB:** 2020-01-01"),
        ("**Revision:** 1", "**Revision:** 1\n  **TBR:** 2020-01-01"),
        ("- **THEN** it ends", "- **THEN** it ends\n\n**TBR:** 2020-01-01"),
        ("### Requirement: Bouts.1.1", "###  Requirement: Bouts.1.1"),
        ("### Requirement: Bouts.1.1", "### requirement: Bouts.1.1"),
        ("### Requirement: Bouts.1.1", "  ### Requirement: Bouts.1.1"),
        ("### Requirement: Bouts.1.1", "#### Requirement: Bouts.1.1"),
        ("### Requirement: Bouts.1.1", "```\n### Requirement: Bouts.1.1"),
        ("## Requirements\n", "## Requirements\n\nThe game SHALL be good.\n"),
        ("## Requirements\n", "## requirements\n"),
    ],
)
def test_text_that_is_not_read_is_a_break(valid: Project, old: str, new: str):
    edit(valid, BOUTS, old, new)
    assert "format" in rules(valid)


@pytest.mark.parametrize(
    ("old", "new"),
    [
        ("## ADDED Requirements", "## Added Requirements"),
        ("## ADDED Requirements", "## ADDED Requirements ##"),
        ("## ADDED Requirements", "# ADDED Requirements"),
        ("## ADDED Requirements", "## NEW Requirements"),
        ("### Requirement: Bouts.2", "###  Requirement: Bouts.2"),
        ("### Requirement: Bouts.1.1", "- `### Requirement: Bouts.1.1 A title`\n\n### Old: x"),
        ("- FROM:", "* FROM:"),
        ("- TO:", "- NOW:"),
    ],
)
def test_changes_are_read_strictly(valid: Project, old: str, new: str):
    valid.change(
        added=(requirement("Bouts.2", "Bouts@1"),),
        removed=("Bouts.1.1 A title",),
        renamed=(("Bouts.1 A title", "Bouts.1 A name"),),
    )
    assert rules(valid) == set()
    edit(valid, TRIAL, old, new)
    assert "format" in rules(valid)


def test_format_break_gives_the_line(valid: Project):
    edit(valid, BOUTS, "**Revision:** 1", "**Revision:** 1\n\nIt also saves.")
    (found,) = [one for one in check(valid.root, TODAY) if one.rule == "format"]
    text = (valid.root / BOUTS).read_text(encoding="utf-8").splitlines()
    assert found.id == "Bouts.1"
    assert text[found.line - 1] == "It also saves."


def test_ordinary_layouts_are_read(valid: Project):
    edit(valid, BOUTS, "within 60 s.", "within\n60 s.")
    edit(valid, BOUTS, "- **WHEN** it starts", "\n- **WHEN** it starts")
    edit(valid, BOUTS, "**Traces to:** Bouts@1\n", "**Traces to:** Bouts@1\n\n")
    edit(valid, BOUTS, "**Revision:** 1", "**Revision:** 1\n**Rationale:** It is\nlong.")
    assert check(valid.root, TODAY) == []


# The lock


@pytest.mark.parametrize("text", ["<<<<<<< a merge conflict", "[]", '{"Bouts": 1}', None])
def test_damaged_lock_cannot_hide_an_edit(valid: Project, text: str | None):
    valid.spec("bouts", requirement("Bouts.1", "Bouts@1", statement=CHANGED))
    if text is None:
        (valid.root / LOCK).unlink()
    else:
        valid.write(LOCK, text)
    assert "readable" in rules(valid)
    assert [one.rule for one in lock(valid.root, TODAY)] == ["readable"]
    if text is None:
        assert not (valid.root / LOCK).exists()
    else:
        assert (valid.root / LOCK).read_text(encoding="utf-8") == text


# Changes


def test_two_changes_to_one_requirement(valid: Project, capsys: pytest.CaptureFixture[str]):
    valid.change(
        "one", modified=(requirement("Bouts.1", "Bouts@1", statement=CHANGED, revision="2"),)
    )
    valid.change("two", modified=(requirement("Bouts.1", "Bouts@1", criticality="Low"),))
    (found,) = [one for one in check(valid.root, TODAY) if one.blocking]
    assert (found.id, found.rule) == ("Bouts.1", "one-change")
    assert "one" in found.message
    for command in (["list", "--doubt"], ["show", "Bouts.1"], ["impact", "Bouts.1"]):
        assert main(command, valid.root) == 0
        assert "Bouts.1" in capsys.readouterr().err


@pytest.mark.parametrize(
    "edits",
    [
        {"modified": (requirement("Bouts.7", "Bouts@1"),)},
        {"modified": (requirement("Bouts.1", "Bouts@1", title="Wrong"),)},
        {"removed": ("Bouts.7 A title",)},
        {"removed": ("Bouts.1.1 Wrong",)},
        {"renamed": (("Bouts.7 A title", "Bouts.8 A title"),)},
        {"capability": "other", "modified": (requirement("Bouts.1", "Bouts@1"),)},
    ],
)
def test_change_edits_what_exists(valid: Project, edits: dict):
    valid.change(**edits)
    assert "change-target" in rules(valid)


def test_renamed_onto_another(valid: Project):
    valid.spec("bouts", *(requirement(f"Bouts.{n}", "Bouts@1") for n in (1, 2)))
    write_lock(valid.root)
    valid.change(renamed=(("Bouts.1 A title", "Bouts.2 A title"),))
    assert "id-unique" in rules(valid)


def high(project: Project) -> None:
    project.spec("bouts", requirement("Bouts.1", "Bouts@1", criticality="High"))
    write_lock(project.root)


def test_lowering_or_removing_high_needs_approval(valid: Project):
    high(valid)
    valid.change(modified=(requirement("Bouts.1", "Bouts@1", criticality="Low"),))
    assert rules(valid) == {"approval"}
    valid.change(
        removed=("Bouts.1 A title",), added=(requirement("Bouts.2", "Bouts@1"),)
    )
    assert rules(valid) == {"approval"}
    valid.write("openspec/changes/trial/proposal.md", "# Proposal\n\nRemoves Bouts.1.\n")
    assert rules(valid) == set()


def test_own_parent(valid: Project):
    valid.spec("bouts", requirement("Bouts.1", "Bouts@1; Bouts.1@1"))
    assert "parent-loop" in rules(valid)


# Evidence


@pytest.mark.parametrize(
    "verified",
    [
        f"Test: `{SAME_SEED}` @1, `::test_same_seed` @1",
        f'Test: `{SAME_SEED}` @1; Inspection: "No such row" @1',
        f"Test: `{SAME_SEED}`, tests/gone.py::test_b @1",
        f"Test: `{SAME_SEED}`, `tests/gone.py` @1",
        f"Test: Planned: `{SAME_SEED}` @1",
        "Analysis: a report @1 and another @1",
    ],
)
def test_evidence_is_read_whole(valid: Project, verified: str):
    valid.spec("bouts", requirement("Bouts.1", "Bouts@1", verified=verified))
    assert "evidence-method" in rules(valid)


@pytest.mark.parametrize(
    "test",
    [
        "tests/test_bout.py::helper",
        "tests/test_bout.py::test_skipped",
        r"tests\test_bout.py::test_same_seed",
        "tests/Test_Bout.py::test_same_seed",
        "Tests/test_bout.py::test_same_seed",
    ],
)
def test_named_test_must_really_run(valid: Project, test: str):
    valid.write(
        "tests/test_bout.py",
        "import pytest\n\ndef test_same_seed():\n    pass\n\ndef helper():\n    pass\n\n"
        "@pytest.mark.skip(reason='later')\ndef test_skipped():\n    pass\n",
    )
    valid.spec("bouts", requirement("Bouts.1", "Bouts@1", verified=f"Test: `{test}` @1"))
    assert "test-exists" in rules(valid)


def looked(project: Project, row: str, header: str = "") -> None:
    header = header or (
        "| Row | Requirement | How | Last checked | Result |\n|---|---|---|---|---|\n"
    )
    project.write("openspec/inspection-checklist.md", f"# Checklist\n\n{header}{row}\n")
    evidence = 'Inspection: "Speed" @1'
    project.spec("bouts", requirement("Bouts.1", "Bouts@1", verified=evidence))


@pytest.mark.parametrize(
    ("day", "result", "accepted"),
    [
        ("2026-12-01", "Passed: 40 s", True),
        ("2026-12-01", "Failed: too slow", False),
        ("2026-12-01", "Not passed", False),
        ("2026-12-01", "", False),
        ("2030-01-01", "Passed", False),
    ],
)
def test_checklist_row_must_have_passed(valid: Project, day: str, result: str, accepted: bool):
    looked(valid, f"| Speed | Bouts.1@1 | Look | {day} | {result} |")
    assert ("checklist-row" in rules(valid)) is not accepted


def test_failed_row_is_not_shown_as_checked(
    valid: Project, capsys: pytest.CaptureFixture[str]
):
    looked(valid, "| Speed | Bouts.1@1 | Look | 2026-12-01 | Failed |")
    main(["show", "Bouts.1"], valid.root)
    main(["list"], valid.root)
    shown = capsys.readouterr().out
    assert "checked 2026" not in shown
    assert shown.count("not passed") == 2


# Files that cannot be read as expected


def test_checklist_variations(valid: Project):
    row = "| Speed | Bouts.1@1 | Look | 2026-12-01 | Passed |"
    small = "| Note |\n|---|\n| Hello |\n\n"
    header = "| row | requirement | how | last checked | result |\n|---|---|---|---|---|\n"
    looked(valid, row, small + header)
    assert not rules(valid) & {"readable", "checklist-row"}
    looked(valid, row, "| Row | Requirement | How | When | Result |\n|---|---|---|---|---|\n")
    assert rules(valid) == {"readable"}


@pytest.mark.parametrize("encoding", ["utf-16", "cp1252"])
def test_wrongly_saved_spec(
    valid: Project, capsys: pytest.CaptureFixture[str], encoding: str
):
    (valid.root / BOUTS).write_bytes("# Café\n".encode(encoding))
    (found,) = check(valid.root, TODAY)
    assert (found.path, found.rule) == (BOUTS, "readable")
    assert main(["list"], valid.root) == 2
    assert BOUTS in capsys.readouterr().err


def test_record_files_must_be_whole(valid: Project):
    edit(valid, "openspec/glossary.md", "## Banned Terms", "## Banned terms")
    valid.spec("bouts", requirement("Bouts.1", "Bouts@1", statement="It SHALL be fast."))
    assert "banned-term" in rules(valid)
    edit(valid, "openspec/glossary.md", "## Banned terms", "## Words")
    assert rules(valid) == {"readable"}
    (valid.root / "openspec/glossary.md").unlink()
    assert rules(valid) == {"readable"}


def test_export_to_a_missing_folder(valid: Project, capsys: pytest.CaptureFixture[str]):
    assert main(["export", str(valid.root / "gone" / "a.json")], valid.root) == 2
    assert "a.json" in capsys.readouterr().err


# Numbers and promises


def statement(project: Project, text: str) -> set[str]:
    project.spec("bouts", requirement("Bouts.1", "Bouts@1", statement=text))
    return rules(project) & {"number-unit", "one-shall", "no-shall-not", "banned-term"}


@pytest.mark.parametrize(
    "text",
    [
        "3-5 bouts",
        "3–5 s",
        "10 × 10 m",
        "1/3 of runs",
        "12:30",
        "16:9",
        "60 +/- 5 s",
        "60 ± 5 s",
        "**3** bouts",
        "1, 2, or 3 wrestlers",
        "1 in 10 bouts",
        "2 to 4 rounds",
        "1 or more secrets",
    ],
)
def test_fair_numbers_are_accepted(valid: Project, text: str):
    assert statement(valid, f"It SHALL show {text}.") == set()


@pytest.mark.parametrize("text", ["60 and stop", "60 when full", "0 and 1", "3-5"])
def test_bare_numbers_are_not(valid: Project, text: str):
    assert statement(valid, f"It SHALL show {text}.") == {"number-unit"}


def test_hidden_promises(valid: Project):
    assert statement(valid, "It SHALL start and MUST end.") == {"one-shall"}
    assert "no-shall-not" in statement(valid, "It SHALL **NOT** end.")


def test_missing_test_is_named(valid: Project):
    """Project.4.1: the check names the missing test."""
    gone = "Test: `tests/gone.py::test_a` @1"
    valid.spec("bouts", requirement("Bouts.1", "Bouts@1", verified=gone))
    (found,) = [one for one in check(valid.root, TODAY) if one.rule == "test-exists"]
    assert "tests/gone.py::test_a" in str(found)
    assert str(found).startswith(f"{BOUTS}:8: Bouts.1: ")


