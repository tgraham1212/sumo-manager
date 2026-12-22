"""Every parent and test a requirement names is linked in the graph (Project.5.1)."""

import copy

import pytest

from tests.graph_project import load, named_links
from tests.req_project import Project, requirement
from tools.graph.links import LinkError, add_links
from tools.req.model import Evidence
from tools.req.views import View, disk_source, working_view


def view_of(project: Project) -> View:
    return working_view(disk_source(project.root))


def heading(id: str, path: str, line: int = 1) -> dict:
    place = {"source_file": path, "source_location": f"L{line}"}
    return {"id": f"{path}:{id}", "label": f"Requirement: {id} A title", **place}


def small(project: Project) -> dict:
    """A graph as Graphify makes it, before links are added."""
    nodes = [heading(one.id, one.path, one.line) for one in view_of(project).requirements.values()]
    test = {"id": "t", "label": "test_same_seed()", "source_file": "tests/test_bout.py"}
    file = {"id": "f", "label": "test_bout.py", "source_file": "tests/test_bout.py"}
    return {"nodes": [*nodes, test, file], "links": []}


def test_every_parent_and_test_is_linked(built: Project):
    assert named_links(load(built.root)) == {
        ("Bouts", "derives", "Bouts.1"),
        ("Bouts", "derives", "Bouts.2"),
        ("Saves", "derives", "Bouts.2"),
        ("Saves", "derives", "Saves.1"),
        ("Bouts.1", "derives", "Bouts.1.1"),
        ("Bouts.1", "verified_by", "test_same_seed()"),
        ("Bouts.1", "verified_by", "test_direct()"),
        ("Bouts.1", "verified_by", "test_third()"),
    }


def test_links_join_the_newer_text(project: Project):
    project.change(modified=(requirement("Bouts.1", "Bouts@1", criticality="Low"),))
    old = heading("Bouts.1", "openspec/specs/bouts/spec.md")
    graph = small(project)
    graph["nodes"].append(old)
    add_links(graph, view_of(project))
    used = {one[end] for one in graph["links"] for end in ("source", "target")}
    assert "openspec/changes/trial/specs/bouts/spec.md:Bouts.1" in used
    assert old["id"] not in used


def test_adding_twice_changes_nothing(project: Project):
    graph = small(project)
    add_links(graph, view_of(project))
    once = copy.deepcopy(graph)
    add_links(graph, view_of(project))
    assert graph == once


def test_removed_parent_loses_its_link(project: Project):
    graph = small(project)
    add_links(graph, view_of(project))
    assert ("Bouts.1", "derives", "Bouts.1.1") in named_links(graph)
    project.spec("bouts", requirement("Bouts.1", "Bouts@1"), requirement("Bouts.1.1", "Bouts@1"))
    add_links(graph, view_of(project))
    assert ("Bouts.1", "derives", "Bouts.1.1") not in named_links(graph)
    assert ("Bouts", "derives", "Bouts.1.1") in named_links(graph)


def test_mention_of_the_same_test_is_replaced(project: Project):
    graph = small(project)
    source = "openspec/specs/bouts/spec.md:Bouts.1"
    link = {"source": source, "target": "t", "relation": "references"}
    graph["links"].append(link)
    add_links(graph, view_of(project))
    pairs = [(one["source"], one["target"]) for one in graph["links"]]
    assert pairs.count((link["source"], "t")) == 1
    assert link not in graph["links"]


def test_test_in_another_language_links_to_its_file(project: Project):
    project.write("ui/clock.test.ts", 'test("counts down", () => {})')
    verified = "Test: `ui/clock.test.ts::counts down` @1"
    project.spec("bouts", requirement("Bouts.1", "Bouts@1", verified=verified))
    graph = small(project)
    file = {"id": "ts", "label": "clock.test.ts", "source_file": "ui/clock.test.ts"}
    graph["nodes"].append(file)
    add_links(graph, view_of(project))
    assert ("Bouts.1", "verified_by", "clock.test.ts") in named_links(graph)


def test_test_in_a_class(project: Project):
    verified = "Test: `tests/test_bout.py::TestTwo::test_a` @1"
    project.spec("bouts", requirement("Bouts.1", "Bouts@1", verified=verified))
    graph = small(project)
    for name in ("TestOne", "TestTwo"):
        method = {"id": f"{name}.a", "label": ".test_a()", "source_file": "tests/test_bout.py"}
        graph["nodes"] += [{**method, "id": name, "label": name}, method]
        graph["links"].append({"source": name, "target": f"{name}.a", "relation": "method"})
    add_links(graph, view_of(project))
    assert [one["target"] for one in graph["links"] if one["relation"] == "verified_by"] == [
        "TestTwo.a"
    ]


def test_unmatched_requirement_is_named(project: Project):
    graph = small(project)
    graph["nodes"] = [one for one in graph["nodes"] if "Bouts.1.1" not in one["label"]]
    with pytest.raises(LinkError, match=r"Bouts\.1\.1"):
        add_links(graph, view_of(project))


def test_unmatched_test_is_named_unless_planned(project: Project):
    gone = "Test: `tests/gone.py::test_a`"
    project.spec("bouts", requirement("Bouts.1", "Bouts@1", verified=f"{gone} @1"))
    with pytest.raises(LinkError, match=r"tests/gone\.py::test_a"):
        add_links(small(project), view_of(project))
    project.spec("bouts", requirement("Bouts.1", "Bouts@1", verified=f"Planned: {gone}"))
    evidence = view_of(project).requirements["Bouts.1"].evidence
    assert isinstance(evidence, Evidence)
    assert evidence.planned
    add_links(small(project), view_of(project))
