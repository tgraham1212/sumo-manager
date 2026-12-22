"""A change to one requirement shows what it puts in doubt (Project.4.2 and Project.4.3)."""

import pytest

from tests.req_project import Project, need, requirement
from tools.req.status import (
    ancestors,
    children,
    descendants,
    is_reopened,
    is_upstream_suspect,
    suspect_parents,
)
from tools.req.views import View, disk_source, main_view


def view_of(project: Project) -> View:
    return main_view(disk_source(project.root))


def ids(found) -> list[str]:
    return [one.id for _, one in found]


def test_suspect_links(project: Project):
    chain = [
        requirement("Bouts.1", "Bouts@1"),
        requirement("Bouts.1.1", "Bouts.1@1"),
        requirement("Bouts.1.1.1", "Bouts.1.1@1"),
    ]
    project.spec("needs", need(revision="2"))
    project.spec("bouts", *chain)
    view = view_of(project)
    assert suspect_parents(view, "Bouts.1") == ["Bouts"]
    assert not is_upstream_suspect(view, "Bouts.1")
    for below in ("Bouts.1.1", "Bouts.1.1.1"):
        assert suspect_parents(view, below) == []
        assert is_upstream_suspect(view, below)

    project.spec("bouts", requirement("Bouts.1", "Bouts@2"), *chain[1:])
    view = view_of(project)
    for one in view.requirements:
        assert suspect_parents(view, one) == []
        assert not is_upstream_suspect(view, one)


def test_second_parent_changes(project: Project):
    project.spec("needs", need(), need("Saves", revision="2"))
    project.spec(
        "bouts",
        requirement("Bouts.1", "Bouts@1; Saves@1"),
        requirement("Bouts.1.1", "Bouts.1@1"),
    )
    view = view_of(project)
    assert suspect_parents(view, "Bouts.1") == ["Saves"]
    assert is_upstream_suspect(view, "Bouts.1.1")
    assert [one.id for one in children(view, "Saves")] == ["Bouts.1"]


def test_families(project: Project):
    view = view_of(project)
    assert [(depth, one.id) for depth, one in ancestors(view, "Bouts.1.1")] == [
        (1, "Bouts.1"),
        (2, "Bouts"),
    ]
    assert [(depth, one.id) for depth, one in descendants(view, "Bouts")] == [
        (1, "Bouts.1"),
        (2, "Bouts.1.1"),
    ]


def test_numbers_are_sorted_as_numbers(project: Project):
    project.spec("bouts", *(requirement(f"Bouts.{n}", "Bouts@1") for n in (10, 9, 1)))
    assert ids(descendants(view_of(project), "Bouts")) == ["Bouts.1", "Bouts.9", "Bouts.10"]


def test_loop_does_not_hang(project: Project):
    project.spec(
        "bouts",
        requirement("Bouts.1", "Bouts@1; Bouts.1.1@1"),
        requirement("Bouts.1.1", "Bouts.1@1"),
    )
    view = view_of(project)
    assert ids(ancestors(view, "Bouts.1.1")) == ["Bouts.1", "Bouts"]
    assert ids(descendants(view, "Bouts.1")) == ["Bouts.1.1"]
    assert not is_upstream_suspect(view, "Bouts.1")


def test_missing_parent_is_not_suspect(project: Project):
    project.spec("bouts", requirement("Bouts.1", "Nowhere@1"))
    assert suspect_parents(view_of(project), "Bouts.1") == []


@pytest.mark.parametrize(("confirmed", "reopened"), [(1, True), (2, False)])
def test_reopened_evidence(project: Project, confirmed: int, reopened: bool):
    evidence = f"Test: `tests/test_bout.py::test_same_seed` @{confirmed}"
    project.spec("bouts", requirement("Bouts.1", "Bouts@1", revision="2", verified=evidence))
    assert is_reopened(view_of(project), "Bouts.1") is reopened


def test_need_is_reopened_by_a_suspect_child(project: Project):
    assert not is_reopened(view_of(project), "Bouts")
    project.spec("needs", need(revision="2"))
    assert is_reopened(view_of(project), "Bouts")


def test_need_is_not_reopened_by_a_childs_other_link(project: Project):
    project.spec("needs", need(), need("Saves", revision="2"))
    project.spec("bouts", requirement("Bouts.1", "Bouts@1; Saves@1"))
    view = view_of(project)
    assert not is_reopened(view, "Bouts")
    assert is_reopened(view, "Saves")
