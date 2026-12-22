"""Ways the graph could mislead or disturb git, found by trying to break it."""

import os
import subprocess
import sys
import time
from pathlib import Path

import pytest

from tests.graph_project import graph_project, load
from tests.req_project import Project, need, requirement
from tools.checks import ROOT
from tools.graph import refresh as refreshing
from tools.graph.__main__ import main
from tools.graph.hooks import EVENTS, HookError, install
from tools.graph.refresh import GraphifyError, refresh
from tools.graph.state import status

RING = """\
class Ring:
    def __init__(self):
        self.size = measure()


def measure():
    return 1


def outer():
    def inner():
        return deep()

    return inner()


def deep():
    return 2
"""
RING_TESTS = """\
import pytest

from game.arena import Ring, outer


@pytest.fixture
def base():
    return outer()


@pytest.fixture
def made(base):
    return base


class TestOld:
    def test_new(self):
        assert outer()

    class TestIn:
        def test_new(self):
            assert outer()


def test_new():
    assert Ring()


def test_fixture(made):
    assert made
"""


@pytest.fixture(scope="module")
def awkward(tmp_path_factory: pytest.TempPathFactory) -> Project:
    """One real graph that holds every awkward case. Tests must not change it."""
    project = graph_project(tmp_path_factory.mktemp("awkward") / "a project")
    project.write("game/arena.py", RING)
    project.write("tests/test_ring.py", RING_TESTS)
    project.write("types.py", "raise RuntimeError('a project file was run')\n")
    project.write("queue.py", "raise RuntimeError('a project file was run')\n")
    project.write("ui/clock.ts", "export function tack() { return 1 }\n")
    ui = 'import { tack } from "./clock"\ntest("counts down", () => { tack() })\n'
    project.write("ui/clock.spec.ts", ui)
    project.write("go/tick.go", "package tick\n\nfunc Tick() int { return 1 }\n")
    go = 'package tick\n\nimport "testing"\n\nfunc TestTick(t *testing.T) { Tick() }\n'
    project.write("go/tick_test.go", go)
    project.write("docs/example.md", "# Example\n\n### Requirement: Bouts.1 An example\n\nText.\n")
    ring = "tests/test_ring.py"
    project.spec(
        "rings",
        requirement("Rings.1", "Rings@1", verified=f"Test: `{ring}::test_new` @1"),
        requirement("Rings.2", "Rings@1", verified=f"Test: `{ring}::test_fixture` @1"),
        requirement("Rings.3", "Rings@1", verified=f"Test: `{ring}::TestOld::TestIn::test_new` @1"),
        requirement("Rings.4", "Rings@1", verified="Test: `ui/clock.spec.ts::counts down` @1"),
        requirement("Rings.5", "Rings@1", verified="Test: `go/tick_test.go::TestTick` @1"),
        requirement(
            "Rings.6",
            "Rings@1",
            verified="Analysis: by hand @1",
            extra="**Rationale:** Unlike `tests/test_bout.py::test_direct`.",
        ),
    )
    project.spec("needs", need(), need("Saves"), need("Rings"))
    project.change(
        "edit", modified=(requirement("Bouts.1", "Bouts@1", title="Fair bouts", criticality="Low"),)
    )
    project.change(
        "rename", renamed=(("Bouts.1.1 A title", "Bouts.1.2 A new title"),)
    )
    project.change("remove", capability="rings", added=(), removed=("Rings.7 A title",))
    project.change(
        "plan",
        capability="rings",
        added=(
            requirement(
                "Rings.8", "Rings@1", verified="Planned: Test: `tests/test_bout.py::test_third`"
            ),
        ),
    )
    rings = project.root / "openspec/specs/rings/spec.md"
    gone = requirement("Rings.7", "Rings@1", verified="Test: `tests/test_bout.py::test_third` @1")
    rings.write_text(rings.read_text(encoding="utf-8") + "\n" + gone, encoding="utf-8")
    refresh(project.root)
    return project


def trace(project: Project, capsys: pytest.CaptureFixture[str], name: str) -> str:
    assert main(["trace", name], project.root) == 0
    captured = capsys.readouterr()
    assert captured.err == ""
    return captured.out


def ids(text: str) -> list[str]:
    lines = (line.lstrip() for line in text.splitlines())
    return [line.split()[0] for line in lines if line.startswith(("Bouts", "Rings"))]


# A wrong graph must not be called current


def test_files_that_change_and_change_back(tmp_path: Path):
    """pre-commit hides unstaged edits for a moment, and `git stash` does the same."""
    project = graph_project(tmp_path / "a project")
    bout = project.root / "game/bout.py"
    original = bout.read_text(encoding="utf-8")
    edited = original + "\n\ndef unstaged():\n    return 1\n"
    bout.write_text(edited, encoding="utf-8")

    def build(folder: Path) -> None:
        bout.write_text(original, encoding="utf-8")
        refreshing.build(folder)
        bout.write_text(edited, encoding="utf-8")

    refresh(project.root, build)
    assert status(project.root)[0] == "current"
    assert "unstaged()" in {one["label"] for one in load(project.root)["nodes"]}


def test_graph_changed_by_something_else(built: Project, tmp_path: Path):
    project = graph_project(tmp_path / "a project")
    project.write("graphify-out/graph.json", "{}")
    refresh(project.root, lambda folder: None)
    assert status(project.root)[0] == "current"
    for text in ("", "{", '{"nodes": []}'):
        project.write("graphify-out/graph.json", text)
        state, reason = status(project.root)
        assert state == "out of date"
        assert "graph" in reason


def test_hidden_edits_are_noticed(tmp_path: Path):
    project = graph_project(tmp_path / "a project")
    project.write("graphify-out/graph.json", "{}")
    project.git("update-index", "--assume-unchanged", "game/bout.py")
    project.git("update-index", "--skip-worktree", "game/ring.py")
    for path in ("game/bout.py", "game/ring.py"):
        refresh(project.root, lambda folder: None)
        project.write(path, f"x = '{path}'\n")
        assert status(project.root)[0] == "out of date"


def test_nested_repository_is_left_out_of_both(tmp_path: Path):
    """The graph and the status must agree about which files count."""
    project = graph_project(tmp_path / "a project")
    inner = Project(project.root / "inner")
    inner.write("deep.py", "def in_another_repository():\n    return 1\n")
    inner.start_git()
    inner.git("add", "-A")
    inner.git("commit", "-m", "Start")
    refresh(project.root)
    labels = {one["label"] for one in load(project.root)["nodes"]}
    assert "in_another_repository()" not in labels


def test_ignored_notes_stay_out_whatever_graphify_remembers(tmp_path: Path):
    project = graph_project(tmp_path / "a project")
    project.write("graphify-out/.graphify_build.json", '{"gitignore": false}')
    project.write("graphify-out/memory/old.md", "# Zebra memory\n")
    refresh(project.root)
    assert "zebra" not in (project.root / "graphify-out/graph.json").read_text("utf-8").lower()


def test_failure_is_told_before_any_graph_exists(project: Project):
    project.start_git()

    def fail(folder: Path) -> None:
        raise OSError("the disk is full")

    with pytest.raises(OSError, match="disk"):
        refresh(project.root, fail)
    assert status(project.root) == ("failed", "The last refresh failed: the disk is full")


def test_old_graph_survives_a_failure(tmp_path: Path):
    project = graph_project(tmp_path / "a project")
    project.write("graphify-out/graph.json", '{"old": 1}')

    def fail(folder: Path) -> None:
        (folder / "graphify-out").mkdir()
        (folder / "graphify-out/graph.json").write_text("half", encoding="utf-8")
        raise OSError("no")

    with pytest.raises(OSError, match="no"):
        refresh(project.root, fail)
    assert load(project.root) == {"old": 1}


def test_unreadable_file_does_not_stop_the_status(
    built: Project, monkeypatch: pytest.MonkeyPatch
):
    real = Path.read_bytes

    def locked(self: Path) -> bytes:
        if self.name == "ring.py":
            raise PermissionError("in use")
        return real(self)

    monkeypatch.setattr(Path, "read_bytes", locked)
    assert status(built.root)[0] == "out of date"


def test_stuck_graphify_is_stopped(project: Project, monkeypatch: pytest.MonkeyPatch):
    """Its worker processes hold its output open, so waiting for that would wait for them."""
    child = "import time; time.sleep(30)"
    parent = f"import subprocess, sys; subprocess.run([sys.executable, '-c', {child!r}])"
    monkeypatch.setattr(refreshing, "TIME_LIMIT", 1)
    monkeypatch.setattr(refreshing, "COMMAND", [sys.executable, "-c", parent])
    began = time.monotonic()
    with pytest.raises(GraphifyError, match="1 s"):
        refreshing.build(project.root)
    assert time.monotonic() - began < 10


# A trace must not mislead


def test_only_the_newest_text_is_traced(awkward: Project, capsys: pytest.CaptureFixture[str]):
    found = ids(trace(awkward, capsys, "decide"))
    assert found.count("Bouts.1") == 1
    assert found[0] == "Bouts"
    links = load(awkward.root)["links"]
    nodes = {one["id"]: one for one in load(awkward.root)["nodes"]}
    for link in links:
        source = nodes[link["source"]]
        if source["label"].startswith("Requirement:") and "requirement" not in source:
            assert link["relation"] not in ("references", "derives", "verified_by")


def test_removed_requirement_is_gone(awkward: Project, capsys: pytest.CaptureFixture[str]):
    assert "Rings.7" not in trace(awkward, capsys, "decide")
    assert main(["trace", "Rings.7"], awkward.root) == 2


def test_renamed_requirement(awkward: Project, capsys: pytest.CaptureFixture[str]):
    assert "Bouts.1.2  A new title" in trace(awkward, capsys, "Bouts.1")


def test_tests_in_other_languages(awkward: Project, capsys: pytest.CaptureFixture[str]):
    down = trace(awkward, capsys, "Rings")
    assert "clock.spec.ts" in down
    assert "TestTick()" in down
    assert "Rings.4" in ids(trace(awkward, capsys, "tack"))
    assert "Rings.5" in ids(trace(awkward, capsys, "Tick"))


def test_reached_without_a_plain_call(awkward: Project, capsys: pytest.CaptureFixture[str]):
    assert "Rings.1" in ids(trace(awkward, capsys, "Ring.__init__"))
    assert "Rings.1" in ids(trace(awkward, capsys, "measure"))
    assert "Rings.2" in ids(trace(awkward, capsys, "outer"))
    assert "Rings.2" in ids(trace(awkward, capsys, "inner"))
    assert "Rings.2" in ids(trace(awkward, capsys, "deep"))


def test_same_named_tests(awkward: Project, capsys: pytest.CaptureFixture[str]):
    first = trace(awkward, capsys, "Rings.1")
    assert "Ring " in first
    assert "outer()" not in first
    assert "TestOld.TestIn.test_new()" in trace(awkward, capsys, "Rings.3")


def test_mentioned_or_planned_test_is_not_proof(
    awkward: Project, capsys: pytest.CaptureFixture[str]
):
    assert "test_direct" not in trace(awkward, capsys, "Rings.6")
    assert "test_third() (planned)" in trace(awkward, capsys, "Rings.8")


def test_limits_are_admitted(awkward: Project, capsys: pytest.CaptureFixture[str]):
    assert "only tests that a requirement names" in trace(awkward, capsys, "decide").lower()
    assert "may be missed" in trace(awkward, capsys, "game/ring.py::reset")


def test_windows_paths(awkward: Project, capsys: pytest.CaptureFixture[str]):
    for name in (r"game\bout.py::decide", "./game/bout.py::decide"):
        assert "Bouts" in ids(trace(awkward, capsys, name))


# Git must not be disturbed


def test_hooks_are_installed_once(project: Project):
    project.start_git()
    install(project.root)
    install(project.root)
    folder = Path(project.git("rev-parse", "--path-format=absolute", "--git-path", "hooks"))
    assert sorted(one.name for one in folder.iterdir()) == sorted(EVENTS)


def test_someone_elses_hook_is_kept(project: Project):
    project.start_git()
    project.write("no-hooks/post-merge", "#!/bin/sh\necho mine\n")
    with pytest.raises(HookError, match="post-merge"):
        install(project.root)
    assert "mine" in (project.root / "no-hooks/post-merge").read_text(encoding="utf-8")
    assert not (project.root / "no-hooks/post-commit").exists()


@pytest.mark.parametrize("python", ["missing/python", sys.executable])
def test_hook_never_fails_git(project: Project, monkeypatch: pytest.MonkeyPatch, python: str):
    """The tools may be missing, or absent from the commit that is checked out."""
    project.start_git()
    monkeypatch.setattr("tools.graph.hooks.python_of", lambda home: Path(python))
    install(project.root)
    project.git("add", "-A")
    project.git("commit", "-m", "Start")
    project.git("switch", "-c", "other")


def test_worktree_can_be_removed_after_a_commit(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    project = graph_project(tmp_path / "a project")
    monkeypatch.setattr("tools.graph.hooks.home_of", lambda root: ROOT)
    install(project.root)
    tree = tmp_path / "a tree"
    project.git("worktree", "add", "-b", "helper", str(tree))
    (tree / "new.py").write_text("def new():\n    return 1\n", encoding="utf-8")
    for arguments in (["add", "-A"], ["commit", "-m", "Add"]):
        subprocess.run(["git", "-C", str(tree), *arguments], check=True, capture_output=True)
    time.sleep(1)  # the refresh is now running
    project.git("worktree", "remove", "--force", str(tree))
    assert not tree.exists()
    time.sleep(6)  # a late refresh must not bring the folder back
    assert not tree.exists()


def test_hook_refreshes_the_folder_git_is_in(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    project = graph_project(tmp_path / "a project")
    monkeypatch.setattr("tools.graph.hooks.home_of", lambda root: ROOT)
    install(project.root)
    project.write("game/new.py", "def brand_new():\n    return 1\n")
    project.git("add", "-A")
    project.git("commit", "-m", "Add")
    end = time.monotonic() + 30
    while status(project.root)[0] != "current" and time.monotonic() < end:
        time.sleep(0.1)
    assert status(project.root)[0] == "current", status(project.root)
    assert "brand_new()" in {one["label"] for one in load(project.root)["nodes"]}
    assert os.path.isdir(project.root)
