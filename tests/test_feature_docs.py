"""A document about a feature is read again when its code changes."""

from pathlib import Path

import pytest

from tools.checks import ROOT
from tools.checks.feature_docs import REGISTER, main, problems

DOC = "docs/world.md"
CODE = "game/src/world/world.ts"


@pytest.fixture
def project(tmp_path: Path) -> Path:
    for name, text in {DOC: "# A year\n", CODE: "one();\n"}.items():
        path = tmp_path / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
    register = tmp_path / REGISTER
    register.write_text(
        f'["{DOC}"]\nfiles = ["game/src/world/*.ts"]\nread = ""\n', encoding="utf-8"
    )
    assert main(["--read", DOC], tmp_path) == 0
    return tmp_path


def test_a_listed_file_changes_alone(project: Path):
    assert problems(project) == []
    (project / CODE).write_text("two();\n", encoding="utf-8")
    [problem] = problems(project)
    assert DOC in problem
    assert main([], project) == 1
    # Reading the document again, and changing it if needed, settles it.
    assert main(["--read", DOC], project) == 0
    assert main([], project) == 0


def test_a_new_file_counts_as_a_change(project: Path):
    (project / "game/src/world/luck.ts").write_text("three();\n", encoding="utf-8")
    assert len(problems(project)) == 1


def test_line_endings_do_not_count(project: Path):
    (project / CODE).write_bytes(b"one();\r\n")
    assert problems(project) == []


def test_missing_files_are_named(project: Path):
    (project / CODE).unlink()
    (project / DOC).unlink()
    assert problems(project) == [
        f"{DOC} is in the register but does not exist",
        f"{DOC} lists game/src/world/*.ts, which matches no file",
    ]


def test_only_a_registered_document_can_be_read(project: Path):
    assert main(["--read", "docs/other.md"], project) == 2


def test_the_real_documents_are_up_to_date():
    assert problems(ROOT) == []
