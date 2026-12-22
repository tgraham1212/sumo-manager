"""The status says whether the graph matches the files (Project.5.7)."""

import pytest

from tests.req_project import Project
from tools.graph.__main__ import main
from tools.graph.refresh import refresh
from tools.graph.state import status


def nothing(root):
    """Stands in for building a graph, which `fresh` already has."""


@pytest.fixture
def fresh(project: Project) -> Project:
    project.write(".gitignore", "graphify-out/\nprivate/\n")
    project.start_git()
    project.git("add", "-A")
    project.git("commit", "-m", "Start")
    project.write("graphify-out/graph.json", "{}")
    refresh(project.root, nothing)
    return project


def state(project: Project) -> str:
    return status(project.root)[0]


def test_status(fresh: Project):
    assert state(fresh) == "current"

    fresh.write("private/note.md", "ignored")
    assert state(fresh) == "current"

    original = (fresh.root / "tests/test_bout.py").read_text(encoding="utf-8")
    fresh.write("tests/test_bout.py", original + "\n")
    assert state(fresh) == "out of date"
    fresh.write("tests/test_bout.py", original)
    assert state(fresh) == "current"

    new = fresh.write("game/new file.py", "x = 1\n")
    assert state(fresh) == "out of date"
    new.unlink()
    assert state(fresh) == "current"

    (fresh.root / "tests/test_bout.py").unlink()
    assert state(fresh) == "out of date"


def test_commit_of_work_already_in_the_graph(fresh: Project):
    fresh.write("game/new.py", "x = 1\n")
    refresh(fresh.root, nothing)
    fresh.git("add", "-A")
    assert state(fresh) == "current"
    fresh.git("commit", "-m", "Add it")
    assert state(fresh) == "current"


def test_branch_switch(fresh: Project):
    fresh.git("switch", "-c", "other")
    fresh.write("game/new.py", "x = 1\n")
    fresh.git("add", "-A")
    fresh.git("commit", "-m", "Add it")
    assert state(fresh) == "out of date"
    fresh.git("switch", "main")
    assert state(fresh) == "current"


def test_edit_during_a_refresh(fresh: Project):
    fresh.write("game/new.py", "x = 1\n")
    builds = []

    def edit_once(folder):
        builds.append(1)
        fresh.write("game/new.py", "x = 2\n")

    refresh(fresh.root, edit_once)
    assert len(builds) == 2
    assert state(fresh) == "current"

    def keep_editing(folder):
        builds.append(1)
        fresh.write("game/new.py", f"x = {len(builds)}0\n")

    fresh.write("game/new.py", "x = 3\n")
    refresh(fresh.root, keep_editing)
    assert len(builds) == 5  # it gives up, and says so
    assert state(fresh) == "out of date"


def test_refreshing_while_one_runs(fresh: Project):
    seen = []
    fresh.write("game/new.py", "x = 1\n")
    refresh(fresh.root, lambda root: seen.append(state(fresh)))
    assert seen == ["refreshing"]


def test_failed_refresh_gives_its_reason(fresh: Project):
    def fail(root):
        raise OSError("the disk is full")

    fresh.write("game/new.py", "x = 1\n")
    with pytest.raises(OSError, match="disk"):
        refresh(fresh.root, fail)
    found, reason = status(fresh.root)
    assert found == "failed"
    assert "the disk is full" in reason
    (fresh.root / "game/new.py").unlink()
    assert state(fresh) == "failed"
    refresh(fresh.root, nothing)
    assert state(fresh) == "current"


def test_no_commit_yet(project: Project):
    project.start_git()
    assert state(project) == "not built"
    project.write("graphify-out/graph.json", "{}")
    refresh(project.root, nothing)
    assert state(project) == "current"
    project.write("game/new.py", "x = 1\n")
    assert state(project) == "out of date"


def test_deleted_graph(fresh: Project):
    (fresh.root / "graphify-out/graph.json").unlink()
    assert state(fresh) == "not built"
    refresh(fresh.root, lambda root: fresh.write("graphify-out/graph.json", "{}"))
    assert state(fresh) == "current"


def test_damaged_stamp_is_not_trusted(fresh: Project):
    fresh.write("graphify-out/refresh.json", "{")
    assert state(fresh) == "not built"


def test_status_command(fresh: Project, capsys: pytest.CaptureFixture[str]):
    assert main(["status"], fresh.root) == 0
    assert "current" in capsys.readouterr().out
    fresh.write("game/new.py", "x = 1\n")
    assert main(["status"], fresh.root) == 1
    assert "out of date" in capsys.readouterr().out
