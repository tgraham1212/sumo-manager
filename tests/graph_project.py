"""Builds real graphs of small projects for testing the graph tool."""

import json
from pathlib import Path

from tests.req_project import Project, need, requirement

BOUT = """\
def decide(seed):
    return roll(seed)


def roll(seed):
    return spin(seed)


def spin(seed):
    return seed


def reset():
    return 0
"""
TESTS = """\
import pytest

from game.bout import decide


@pytest.fixture
def ring() -> int:
    return 1


def test_ring(ring: int):
    assert ring == 1


def helper():
    return decide(1)


def test_same_seed():
    assert helper() == 1


def test_direct():
    assert decide(1) == 1


def test_third():
    assert decide(3) == 3
"""


def graph_project(root: Path) -> Project:
    """Bouts.1 names 3 tests, 2 of them in the short form. Bouts.2 has 2 parents."""
    root.mkdir(parents=True, exist_ok=True)
    project = Project(root)
    project.write(".gitignore", "graphify-out/\nprivate/\n")
    project.write("game/bout.py", BOUT)
    project.write("game/ring.py", "def reset():\n    return 1\n")
    project.write("tests/test_bout.py", TESTS)
    # Never edited, so it keeps pointing at a test that a test deletes and restores.
    guide = "# Guide\n\n## Rules\n\nSee `tests/test_bout.py::test_same_seed`.\n"
    project.write("docs/guide.md", guide)
    project.write("private/note.md", "# Zebra note\n\nZebra.\n")
    several = "Test: `tests/test_bout.py::test_same_seed`, `::test_direct`, `::test_third` @1"
    project.spec("needs", need(), need("Saves", title="Saves are safe"))
    project.spec(
        "bouts",
        requirement("Bouts.1", "Bouts@1", title="Fair bouts", verified=several),
        requirement("Bouts.1.1", "Bouts.1@1", verified="Analysis: every bout ends @1"),
        requirement("Bouts.2", "Bouts@1; Saves@1", verified="Analysis: it is saved @1"),
        requirement("Saves.1", "Saves@1", verified="Analysis: it is saved @1"),
    )
    project.start_git()
    project.git("add", "-A")
    project.git("commit", "-m", "Start")
    return project


def load(root: Path) -> dict:
    return json.loads((root / "graphify-out/graph.json").read_text(encoding="utf-8"))


def contents(root: Path) -> tuple[list[str], list[tuple[str, str, str]]]:
    """The graph's entries and links, without its groups."""
    graph = load(root)
    links = [(one["source"], one["target"], one["relation"]) for one in graph["links"]]
    return sorted(one["id"] for one in graph["nodes"]), sorted(links)


def named_links(graph: dict) -> set[tuple[str, str, str]]:
    """Links that start at a requirement, by short names."""

    def short(node: dict) -> str:
        first, *rest = node["label"].split()
        return rest[0] if first == "Requirement:" else node["label"]

    nodes = {one["id"]: one for one in graph["nodes"]}
    return {
        (short(nodes[one["source"]]), one["relation"], short(nodes[one["target"]]))
        for one in graph["links"]
        if nodes[one["source"]]["label"].startswith("Requirement:")
        and one["relation"] in ("derives", "verified_by", "planned_by")
    }
