"""Files with real wrestlers stay out of the repository (Project.1.6).

The mark is read from the tool and never written here, so that this file passes the check it tests.
"""

import subprocess
from pathlib import Path

import pytest

from tools.checks import ROOT
from tools.checks.real_people import MARK, main, marked_before, marked_now

NO_REPLY = "123+someone" + "@" + "users.noreply.github.com"
PAGE = f'<html><meta name="holds" content="{MARK}"><p>An invented name</p></html>'


def git(root: Path, *arguments: str) -> None:
    subprocess.run(["git", "-C", str(root), *arguments], check=True, capture_output=True)


@pytest.fixture
def repo(tmp_path: Path) -> Path:
    git(tmp_path, "init", "-b", "main")
    git(tmp_path, "config", "user.name", "Someone")
    git(tmp_path, "config", "user.email", NO_REPLY)
    git(tmp_path, "config", "core.autocrlf", "false")
    git(tmp_path, "config", "core.hooksPath", "no-hooks")
    return tmp_path


def test_marked_file(repo: Path, capsys: pytest.CaptureFixture[str]):
    (repo / "notes.md").write_text("Nothing about real people", encoding="utf-8")
    git(repo, "add", ".")
    git(repo, "commit", "-m", "Notes")
    (repo / "holiday photo.txt").write_text(PAGE, encoding="utf-8")
    assert main(["--staged"], repo) == 0  # not part of the commit yet
    git(repo, "add", ".")
    capsys.readouterr()
    assert main(["--staged"], repo) == 1
    assert main([], repo) == 1
    printed = "".join(capsys.readouterr())
    assert "holiday photo.txt" in printed
    assert "notes.md" not in printed
    assert MARK not in printed
    assert "invented name" not in printed


@pytest.mark.parametrize(
    "content",
    [
        PAGE.encode("utf-16"),  # as PowerShell can write it
        PAGE.encode("utf-16-be"),
        b"\x00\x01\x02" + PAGE.encode(),  # inside a binary file
    ],
)
def test_mark_in_other_kinds_of_file(repo: Path, content: bytes):
    (repo / "page.bin").write_bytes(content)
    git(repo, "add", ".")
    assert marked_now(repo) == ["page.bin"]


def test_reads_staged_content(repo: Path):
    file = repo / "page.html"
    file.write_text(PAGE, encoding="utf-8")
    git(repo, "add", ".")
    file.write_text("clean", encoding="utf-8")
    assert marked_now(repo) == ["page.html"]


def test_history_of_a_deleted_file(repo: Path, capsys: pytest.CaptureFixture[str]):
    (repo / "start.json").write_text(PAGE, encoding="utf-8")
    (repo / "notes.md").write_text("Nothing about real people", encoding="utf-8")
    git(repo, "add", ".")
    git(repo, "commit", "-m", "Add")
    git(repo, "rm", "start.json")
    git(repo, "commit", "-m", "Remove")
    assert marked_now(repo) == []
    assert marked_before(repo) == ["start.json"]
    assert main([], repo) == 1
    assert "earlier version of start.json" in capsys.readouterr().out


def test_history_of_a_merged_branch(repo: Path):
    git(repo, "commit", "--allow-empty", "-m", "Start")
    git(repo, "switch", "-c", "side")
    (repo / "start.json").write_text(PAGE, encoding="utf-8")
    git(repo, "add", ".")
    git(repo, "commit", "-m", "Add")
    git(repo, "rm", "start.json")
    git(repo, "commit", "-m", "Remove")
    git(repo, "switch", "main")
    git(repo, "merge", "--no-ff", "side", "-m", "Merge")
    assert marked_before(repo) == ["start.json"]


def test_every_writer_marks_its_files(tmp_path: Path):
    done = subprocess.run(
        ["node", "game/tests/write-each.ts", str(tmp_path)],
        cwd=ROOT,
        capture_output=True,
        encoding="utf-8",
        check=True,
    )
    written = [Path(line) for line in done.stdout.splitlines()]
    assert [file.name for file in written] == ["start-202701.json"]
    for file in written:
        assert MARK in file.read_text(encoding="utf-8"), file.name

    # A new tool that writes files belongs in write-each.ts, unless it never sees a real wrestler.
    writers = {
        file.name
        for file in (ROOT / "game/tools").glob("*.ts")
        if "writeFile" in file.read_text(encoding="utf-8")
    }
    only_generated = {"run.ts"}
    assert writers - only_generated == {"build-start.ts"}
