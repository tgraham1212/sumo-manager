"""Other tools read every requirement from one JSON document (Project.4.9)."""

import json
from pathlib import Path

import pytest

from tests.req_project import Project, requirement
from tools.req.__main__ import main


def exported(project: Project, capsys: pytest.CaptureFixture[str]) -> dict[str, dict]:
    assert main(["export"], project.root) == 0
    document = json.loads(capsys.readouterr().out)
    return {one["id"]: one for one in document["requirements"]}


def test_export_matches_the_objects(project: Project, capsys: pytest.CaptureFixture[str]):
    project.start_git()
    project.git("add", "-A")
    project.git("commit", "-m", "Add bouts (#7)")
    project.git("update-ref", "refs/remotes/origin/main", "main")
    today = project.git("log", "-1", "--format=%cs")
    text = "The game SHALL finish a bout within 5 s."
    project.change(modified=(requirement("Bouts.1", "Bouts@1", statement=text, revision="2"),))

    found = exported(project, capsys)
    assert list(found) == ["Bouts", "Bouts.1", "Bouts.1.1"]
    assert found["Bouts.1"] == {
        "id": "Bouts.1",
        "title": "A title",
        "statement": text,
        "rationale": "",
        "criticality": "Medium",
        "revision": 2,
        "tbr": "",
        "scenarios": [{"name": "It happens", "text": "- **WHEN** it starts - **THEN** it ends"}],
        "parents": [{"id": "Bouts", "reviewed": 1, "suspect": False}],
        "children": ["Bouts.1.1"],
        "evidence": {
            "method": "Test",
            "text": "`tests/test_bout.py::test_same_seed`",
            "tests": [{"name": "tests/test_bout.py::test_same_seed", "result": "not run"}],
            "row": None,
            "checked": None,
            "confirmed": 1,
            "planned": False,
        },
        "reopened": True,
        "upstream_suspect": False,
        "state": "Proposed",
        "history": [{"revision": 1, "date": today, "pull_request": 7}],
        "capability": "bouts",
        "path": "openspec/changes/trial/specs/bouts/spec.md",
        "line": 5,
        "change": "trial",
    }
    assert found["Bouts.1.1"]["parents"] == [{"id": "Bouts.1", "reviewed": 1, "suspect": True}]
    assert found["Bouts"]["state"] == "In force"


def test_two_runs_are_identical(project: Project, tmp_path: Path):
    files = [tmp_path / "one.json", tmp_path / "two.json"]
    for file in files:
        assert main(["export", str(file)], project.root) == 0
    assert files[0].read_bytes() == files[1].read_bytes()
    assert b"\r" not in files[0].read_bytes()
