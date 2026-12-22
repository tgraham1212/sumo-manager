"""A requirement's text cannot change without its revision (Project.4.5)."""

from datetime import date

import pytest

from tests.req_project import SCENARIO, Project, requirement
from tools.req.lock import read_lock, write_lock
from tools.req.rules import check, lock

TODAY = date(2026, 12, 22)
CHANGED = "The game SHALL finish a bout within 5 s."


def breaks(project: Project) -> list[tuple[str, str]]:
    return [(one.id, one.rule) for one in check(project.root, TODAY)]


@pytest.fixture
def locked(project: Project) -> Project:
    project.spec("bouts", requirement("Bouts.1", "Bouts@1"))
    write_lock(project.root)
    return project


def evidence(revision: int) -> str:
    return f"Test: `tests/test_bout.py::test_same_seed` @{revision}"


def test_silent_edit_is_rejected(locked: Project):
    locked.spec("bouts", requirement("Bouts.1", "Bouts@1", statement=CHANGED))
    (found,) = check(locked.root, TODAY)
    assert (found.id, found.rule) == ("Bouts.1", "lock-revision")
    assert "revision 2" in found.message


def test_silent_edit_in_a_change_is_rejected(locked: Project):
    locked.change(modified=(requirement("Bouts.1", "Bouts@1", statement=CHANGED),))
    assert breaks(locked) == [("Bouts.1", "lock-revision")]


def test_scenario_edit_is_an_edit(locked: Project):
    scenarios = SCENARIO.replace("it ends", "it ends in a draw")
    locked.spec("bouts", requirement("Bouts.1", "Bouts@1", scenarios=scenarios))
    assert breaks(locked) == [("Bouts.1", "lock-revision")]


def test_spacing_is_ignored(locked: Project):
    wrapped = "The game SHALL finish\na bout   within 60 s."
    locked.spec("bouts", requirement("Bouts.1", "Bouts@1", statement=wrapped))
    assert breaks(locked) == []


def test_other_fields_do_not_need_a_revision(locked: Project):
    locked.spec(
        "bouts", requirement("Bouts.1", "Bouts@1", title="New title", extra="**Rationale:** Why.")
    )
    assert breaks(locked) == []


def test_revision_raised_without_a_change(locked: Project):
    changed = requirement("Bouts.1", "Bouts@1", revision="2", verified=evidence(2))
    locked.spec("bouts", changed)
    assert breaks(locked) == [("Bouts.1", "lock-revision")]


def test_revision_skips_a_number(locked: Project):
    changed = requirement(
        "Bouts.1", "Bouts@1", statement=CHANGED, revision="3", verified=evidence(3)
    )
    locked.spec("bouts", changed)
    assert breaks(locked) == [("Bouts.1", "lock-revision")]


def test_new_requirement_starts_at_one(locked: Project):
    locked.change(added=(requirement("Bouts.2", "Bouts@1", revision="2", verified=evidence(2)),))
    assert breaks(locked) == [("Bouts.2", "lock-revision")]


def test_proper_edit_only_needs_recording(locked: Project):
    changed = requirement(
        "Bouts.1", "Bouts@1", statement=CHANGED, revision="2", verified=evidence(2)
    )
    locked.change(modified=(changed,))
    assert breaks(locked) == []
    (locked.root / "openspec/changes/trial/specs/bouts/spec.md").unlink()
    locked.spec("bouts", changed)
    assert breaks(locked) == [("Bouts.1", "lock-record")]
    assert lock(locked.root, TODAY) == []
    assert breaks(locked) == []
    assert read_lock(locked.root)["Bouts.1"][0] == 2


def test_lock_refuses_while_a_rule_is_broken(locked: Project):
    before = read_lock(locked.root)
    locked.spec("bouts", requirement("Bouts.1", "Bouts@1", statement=CHANGED))
    assert [one.rule for one in lock(locked.root, TODAY)] == ["lock-revision"]
    assert read_lock(locked.root) == before


def test_removed_requirement_must_be_retired(locked: Project):
    locked.spec("bouts", requirement("Bouts.2", "Bouts@1"))
    found = [one for one in check(locked.root, TODAY) if one.id == "Bouts.1"]
    assert [one.rule for one in found] == ["id-retired"]
    assert lock(locked.root, TODAY)
    locked.write(
        "openspec/retired-requirements.md", "| ID | Was |\n|---|---|\n| Bouts.1 | Speed |\n"
    )
    assert lock(locked.root, TODAY) == []
    assert sorted(read_lock(locked.root)) == ["Bouts", "Bouts.2"]
    assert breaks(locked) == []


def test_damaged_lock_is_reported(locked: Project):
    locked.write("openspec/requirements.lock.json", "<<<<<<< a merge conflict")
    assert {rule for _, rule in breaks(locked)} == {"lock-record"}
