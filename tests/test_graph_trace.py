"""Needs can be followed to code, and code to its requirements (Project.5 and Project.5.2)."""

import pytest

from tests.graph_project import load
from tests.req_project import Project
from tools.graph.__main__ import main
from tools.graph.trace import down, find, up


def run(project: Project, capsys: pytest.CaptureFixture[str], name: str) -> list[str]:
    assert main(["trace", name], project.root) == 0
    captured = capsys.readouterr()
    assert captured.err == ""
    return captured.out.splitlines()


def names(lines: list[str]) -> list[str]:
    """Each line's indent and first word."""
    return [line[: len(line) - len(line.lstrip())] + line.split()[0] for line in lines if line]


def test_need_reaches_code(built: Project, capsys: pytest.CaptureFixture[str]):
    lines = run(built, capsys, "Bouts")
    assert names(lines) == [
        "Bouts",
        "  Bouts.1",
        "    test_direct()",
        "      decide()",
        "    test_same_seed()",
        "      helper()",
        "    test_third()",
        "      decide()",
        "    Bouts.1.1",
        "  Bouts.2",
    ]
    assert lines[1].split(maxsplit=1)[1] == "Fair bouts"
    assert lines[3].split() == ["decide()", "game/bout.py:1"]


@pytest.mark.parametrize("name", ["decide", "roll", "game/bout.py::decide", "decide()"])
def test_code_reaches_its_requirements(
    built: Project, capsys: pytest.CaptureFixture[str], name: str
):
    found = names(run(built, capsys, name))
    assert found[:2] == ["Bouts", "  Bouts.1"]
    assert "    test_same_seed()" in found
    assert "  Bouts.2" not in found


def test_code_beyond_three_calls(built: Project, capsys: pytest.CaptureFixture[str]):
    graph = load(built.root)
    (roll,), (spin,) = find(graph, "roll"), find(graph, "spin")
    labels = {step.label for step in up(graph, roll["id"])}
    assert "test_same_seed()" in labels  # helper, decide, roll
    labels = {step.label for step in up(graph, spin["id"])}
    assert "test_direct()" in labels
    assert "test_same_seed()" not in labels
    assert up(graph, find(graph, "game/ring.py::reset")[0]["id"]) == []
    assert "No requirement" in "".join(run(built, capsys, "game/ring.py::reset"))


def test_second_parent_is_shown(built: Project, capsys: pytest.CaptureFixture[str]):
    assert names(run(built, capsys, "Saves")) == ["Saves", "  Bouts.2", "  Saves.1"]


def test_shared_name_lists_each_match(built: Project, capsys: pytest.CaptureFixture[str]):
    assert main(["trace", "reset"], built.root) == 2
    message = capsys.readouterr().err
    assert "game/bout.py::reset" in message
    assert "game/ring.py::reset" in message


def test_unknown_name_suggests_close_ones(built: Project, capsys: pytest.CaptureFixture[str]):
    assert main(["trace", "decied"], built.root) == 2
    assert "decide" in capsys.readouterr().err
    assert main(["trace", "Bouts.11"], built.root) == 2
    assert "Bouts.1" in capsys.readouterr().err


def requirement_node(id: str) -> dict:
    mark = {"requirement": id, "title": "T"}
    return {"id": id, "label": f"Requirement: {id} T", "source_file": "s.md", **mark}


def test_loop_does_not_hang():
    ids = ("Bouts", "Bouts.1", "Bouts.1.1")
    pairs = [("Bouts", "Bouts.1"), ("Bouts.1", "Bouts.1.1"), ("Bouts.1.1", "Bouts.1")]
    links = [{"source": a, "target": b, "relation": "derives"} for a, b in pairs]
    graph = {"nodes": [requirement_node(id) for id in ids], "links": links}
    assert len(down(graph, "Bouts")) < 6


def test_requirement_with_two_parents_in_one_family():
    """It is opened under the parent in its ID, and only mentioned under the other."""
    ids = ("Bouts", "Bouts.1", "Bouts.2", "Bouts.2.1")
    pairs = [("Bouts", "Bouts.1"), ("Bouts", "Bouts.2"), ("Bouts.1", "Bouts.2")]
    links = [
        {"source": a, "target": b, "relation": "derives"}
        for a, b in [*pairs, ("Bouts.2", "Bouts.2.1")]
    ]
    graph = {"nodes": [requirement_node(id) for id in ids], "links": links}
    found = [(step.depth, step.label.split()[0]) for step in down(graph, "Bouts")]
    assert found == [(0, "Bouts"), (1, "Bouts.1"), (2, "Bouts.2"), (1, "Bouts.2"), (2, "Bouts.2.1")]


def test_outdated_graph_is_cautioned(
    built: Project, capsys: pytest.CaptureFixture[str], monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setattr("tools.graph.__main__.status", lambda root: ("out of date", "Files."))
    assert main(["trace", "Bouts"], built.root) == 0
    assert "out of date" in capsys.readouterr().err


def test_no_graph_yet(project: Project, capsys: pytest.CaptureFixture[str]):
    project.start_git()
    assert main(["trace", "Bouts"], project.root) == 2
    assert "refresh" in capsys.readouterr().err
