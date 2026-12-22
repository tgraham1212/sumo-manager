"""A refresh is complete, private, and ends with the latest files (Project.5.3, 5.5 and 5.8)."""

import json
import os
import subprocess
import sys
import time
import tomllib
from importlib.metadata import version
from pathlib import Path

import pytest

from tests.graph_project import contents, graph_project, load
from tests.req_project import Project
from tools.checks import ROOT
from tools.graph.refresh import refresh, start
from tools.graph.state import fingerprint, status

GUARD = """\
import os, socket

def refuse(*arguments, **named):
    with open(os.environ["GUARD_LOG"], "a") as log:
        log.write(repr(arguments[-1]) + "\\n")
    raise OSError("no connections in this test")

socket.socket.connect = socket.socket.connect_ex = socket.socket.sendto = refuse
socket.getaddrinfo = refuse
"""


@pytest.fixture
def real(tmp_path: Path) -> Project:
    return graph_project(tmp_path / "a project")


@pytest.fixture
def pretend(project: Project) -> Project:
    """A project whose graph is only a placeholder, for tests that do not build one."""
    project.start_git()
    project.write("graphify-out/graph.json", "{}")
    return project


def test_version_matches_the_skill():
    skills = json.loads((ROOT / "skills-lock.json").read_text(encoding="utf-8"))["skills"]
    installed = f"graphifyy {version('graphifyy')}"
    assert skills["graphify"]["package"] == installed
    groups = tomllib.loads((ROOT / "pyproject.toml").read_text(encoding="utf-8"))
    assert installed.replace(" ", "==") in groups["dependency-groups"]["dev"]


def test_refresh_equals_a_fresh_build(real: Project, tmp_path: Path):
    refresh(real.root)
    file = real.root / "tests/test_bout.py"
    text = file.read_text(encoding="utf-8")
    spec = real.root / "openspec/specs/bouts/spec.md"
    whole = spec.read_text(encoding="utf-8")
    file.unlink()
    real.write("openspec/specs/bouts/spec.md", whole.split("### Requirement: Bouts.1 ")[0])
    refresh(real.root)
    assert not any("test_bout" in one for one in contents(real.root)[0])
    file.write_text(text, encoding="utf-8", newline="")
    real.write("openspec/specs/bouts/spec.md", whole)
    refresh(real.root)

    new = graph_project(tmp_path / "another" / "a project")
    refresh(new.root)
    assert contents(real.root) == contents(new.root)
    assert status(real.root)[0] == "current"


def test_unchanged_files_are_not_rebuilt(pretend: Project):
    built = []
    refresh(pretend.root, built.append)
    refresh(pretend.root, built.append)
    assert len(built) == 1


def test_refresh_makes_no_connection(
    real: Project, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    log = tmp_path / "connections.txt"
    guard = tmp_path / "guard"
    guard.mkdir()
    (guard / "sitecustomize.py").write_text(GUARD, encoding="utf-8")
    monkeypatch.setenv("PYTHONPATH", str(guard))
    monkeypatch.setenv("GUARD_LOG", str(log))
    for name in ("GEMINI", "GOOGLE", "OPENAI", "ANTHROPIC"):
        monkeypatch.setenv(f"{name}_API_KEY", "false-key-for-a-test")

    connect = "import socket; socket.create_connection(('127.0.0.1', 9))"
    assert subprocess.run([sys.executable, "-c", connect], capture_output=True).returncode == 1
    assert log.exists(), "the guard does not catch a connection"
    log.unlink()

    refresh(real.root)
    assert status(real.root)[0] == "current"
    assert not log.exists(), log.read_text(encoding="utf-8")


def test_keys_are_removed(monkeypatch: pytest.MonkeyPatch):
    from tools.graph.refresh import clean_environment

    hidden = ("OPENAI_API_KEY", "ANTHROPIC_AUTH_TOKEN", "OLLAMA_BASE_URL", "OLLAMA_HOST")
    hidden += ("AWS_PROFILE", "GRAPHIFY_BACKEND", "GIT_DIR", "GIT_INDEX_FILE")
    for name in hidden:
        monkeypatch.setenv(name, "x")
    left = clean_environment()
    assert not set(hidden) & set(left)
    assert "PATH" in {name.upper() for name in left}


def test_ignored_notes_stay_out(built: Project):
    assert "zebra" not in json.dumps(load(built.root)).lower()


def test_picture_has_the_requirement_links(built: Project):
    picture = (built.root / "graphify-out/graph.html").read_text(encoding="utf-8")
    assert "derives" in picture


def test_request_during_a_refresh(pretend: Project):
    built = []

    def build(folder: Path) -> None:
        built.append(fingerprint(pretend.root))
        if len(built) == 1:
            for number in range(3):
                pretend.write("game/new.py", f"x = {number}\n")
                assert refresh(pretend.root, build) is False

    assert refresh(pretend.root, build) is True
    assert len(built) == 2
    assert built[-1] == fingerprint(pretend.root)
    assert status(pretend.root)[0] == "current"


def test_request_during_a_failing_refresh(pretend: Project):
    tries = []

    def build(folder: Path) -> None:
        tries.append(1)
        if len(tries) == 1:
            refresh(pretend.root, build)
            raise OSError("once")

    refresh(pretend.root, build)
    assert len(tries) == 2
    assert status(pretend.root)[0] == "current"


def wait_for(condition, seconds: float = 30) -> None:
    end = time.monotonic() + seconds
    while not condition():
        assert time.monotonic() < end, "it did not happen in time"
        time.sleep(0.05)


def test_killed_refresh_leaves_no_lock(pretend: Project):
    code = (
        "import pathlib, sys, time\n"
        "from tools.graph.refresh import refresh\n"
        "root = pathlib.Path(sys.argv[1])\n"
        "refresh(root, lambda folder: ((root / 'started').touch(), time.sleep(60)))\n"
    )
    running = subprocess.Popen([sys.executable, "-c", code, str(pretend.root)], cwd=ROOT)
    try:
        wait_for(lambda: (pretend.root / "started").exists())
        assert status(pretend.root)[0] == "refreshing"
    finally:
        running.kill()
        running.wait()
    wait_for(lambda: status(pretend.root)[0] != "refreshing", 10)  # it would sleep for 60 s
    assert status(pretend.root)[0] == "not built"  # as it was, since nothing was replaced
    assert refresh(pretend.root, lambda root: None) is True
    assert status(pretend.root)[0] == "current"


def test_background_start_ignores_gits_settings(
    real: Project, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setenv("GIT_DIR", str(tmp_path / "elsewhere"))
    began = time.monotonic()
    start(real.root)
    assert time.monotonic() - began < 2
    monkeypatch.delenv("GIT_DIR")
    wait_for(lambda: status(real.root)[0] in ("current", "failed"))
    assert status(real.root)[0] == "current", status(real.root)
    assert os.path.exists(real.root / "graphify-out/graph.html")
