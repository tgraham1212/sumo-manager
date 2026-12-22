"""An update is honest about its result and touches only its own files (Project.6.4 to 6.6)."""

import json
import subprocess
import time
from pathlib import Path

import pytest

from tests.req_project import requirement
from tests.wiki_project import WikiProject
from tools.background import start
from tools.wiki import update as updating
from tools.wiki.__main__ import main
from tools.wiki.backup import BackupError
from tools.wiki.pages import NOTICE
from tools.wiki.place import setup
from tools.wiki.update import update


@pytest.fixture
def project(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> WikiProject:
    project = WikiProject(tmp_path)
    setup(project.root, project.wiki)
    monkeypatch.setattr(updating, "backup", lambda wiki: {})
    return project


def status_note(project: WikiProject) -> str:
    return (project.wiki / "generated/Status.md").read_text(encoding="utf-8")


def snapshot(project: WikiProject) -> dict[str, tuple[bytes, int]]:
    files = (one for one in project.wiki.rglob("*") if one.is_file())
    return {
        one.relative_to(project.wiki).as_posix(): (one.read_bytes(), one.stat().st_mtime_ns)
        for one in files
    }


def test_every_page_shows_its_version(project: WikiProject):
    commit = project.publish("Second (#2)")
    assert update(project.root) is True
    generated = [one for one in (project.wiki / "generated").rglob("*.md")]
    assert len(generated) > 10
    for page in generated:
        if page.name != "Status.md":
            assert NOTICE in page.read_text(encoding="utf-8"), page
    note = status_note(project)
    assert commit[:7] in note
    assert "[!success]" in note


def test_pages_follow_main(project: WikiProject):
    update(project.root)
    other = project.root.parent / "elsewhere"
    subprocess.run(["git", "clone", "-q", str(project.github), str(other)], check=True)
    helper = WikiProject.__new__(WikiProject)
    helper.root, helper.github, helper.wiki = other, project.github, project.wiki
    for name in ("user.name", "user.email"):
        helper.git("config", name, project.git("config", name))
    helper.write("docs/merged.md", "# Merged on the website\n")
    commit = helper.publish()
    update(project.root)
    assert (project.wiki / "generated/documents/docs/merged.md").exists()
    assert commit[:7] in status_note(project)
    assert not (project.root / "docs/merged.md").exists()


def test_failure_is_shown_on_the_pages(project: WikiProject, monkeypatch: pytest.MonkeyPatch):
    commit = project.git("rev-parse", "HEAD")
    update(project.root)
    project.github.rename(project.github.with_name("moved.git"))
    with pytest.raises(updating.UpdateError, match="GitHub"):
        update(project.root)
    note = status_note(project)
    assert "[!warning]" in note
    assert "GitHub could not be reached" in note
    assert commit[:7] in note
    project.github.with_name("moved.git").rename(project.github)
    update(project.root)
    assert "[!success]" in status_note(project)

    def fail(main):
        raise ValueError("a page went wrong")

    monkeypatch.setattr(updating, "pages", fail)
    newer = project.publish()
    with pytest.raises(updating.UpdateError, match="a page went wrong"):
        update(project.root)
    note = status_note(project)
    assert "a page went wrong" in note
    assert commit[:7] in note  # the pages still match the older one
    assert newer[:7] not in note


def test_backup_failure_does_not_stop_the_pages(
    project: WikiProject, monkeypatch: pytest.MonkeyPatch
):
    def fail(wiki):
        raise BackupError("the backup is public")

    monkeypatch.setattr(updating, "backup", fail)
    commit = project.publish()
    with pytest.raises(updating.UpdateError, match="public"):
        update(project.root)
    assert commit[:7] in status_note(project)
    assert "the backup is public" in status_note(project)


def test_interrupted_update_is_not_called_current(
    project: WikiProject, monkeypatch: pytest.MonkeyPatch
):
    update(project.root)
    project.write("docs/rules.md", "# New rules\n")
    project.publish()
    real = updating.replace_file

    def stop(target: Path, content: bytes) -> None:
        if target.name == "rules.md":
            raise KeyboardInterrupt
        real(target, content)

    monkeypatch.setattr(updating, "replace_file", stop)
    with pytest.raises(KeyboardInterrupt):
        update(project.root)
    assert "[!warning]" in status_note(project)
    assert "not finish" in status_note(project)


def test_unchanged_pages_are_not_written(project: WikiProject):
    update(project.root)
    before = snapshot(project)
    time.sleep(0.05)
    update(project.root)
    changed = {path for path, one in snapshot(project).items() if one != before[path]}
    assert changed <= {"generated/Status.md", "generated/.made.json"}


def test_no_wiki_is_not_an_error(tmp_path: Path, capsys: pytest.CaptureFixture[str]):
    project = WikiProject(tmp_path)
    assert main(["update"], project.root) == 0
    assert main(["status"], project.root) == 0
    assert "no wiki" in capsys.readouterr().out
    assert not (project.wiki / "generated").exists()


def test_commands(project: WikiProject, capsys: pytest.CaptureFixture[str]):
    assert main(["setup", str(project.root)], project.root) == 1
    assert "inside this repository" in capsys.readouterr().err
    assert main(["setup", str(project.wiki)], project.root) == 0
    assert main(["status"], project.root) == 1  # not updated yet
    assert main(["update"], project.root) == 0
    capsys.readouterr()
    assert main(["status"], project.root) == 0
    out = capsys.readouterr().out
    assert str(project.wiki) in out
    assert project.git("rev-parse", "--short=7", "HEAD") in out


def test_request_during_an_update(project: WikiProject, monkeypatch: pytest.MonkeyPatch):
    real, runs = updating.pages, []

    def busy(main):
        runs.append(1)
        if len(runs) == 1:
            project.write("docs/late.md", "# Late\n")
            project.publish()
            assert update(project.root) is False
        return real(main)

    monkeypatch.setattr(updating, "pages", busy)
    assert update(project.root) is True
    assert len(runs) == 2
    assert (project.wiki / "generated/documents/docs/late.md").exists()


def test_other_files_are_left_alone(project: WikiProject):
    notes = {
        "wiki/index.md": b"# Mine\r\n",
        "generated/My note.md": b"mine",
        "generated/requirements/Bouts.1.md": b"mine, with the name of a page",
        "generated/documents/docs/Ünïcode ノート.md": "ノート".encode(),
    }
    for path, text in notes.items():
        project.note(path, text)
    update(project.root)
    assert "generated/requirements/Bouts.1.md" in status_note(project)
    project.spec("bouts", requirement("Bouts.2", "Bouts@1; Saves@1"))
    project.write("docs/guide.md", "# Shorter\n")
    project.git("rm", "-q", "docs/rules.md")
    project.publish()
    update(project.root)
    for path, text in notes.items():
        assert (project.wiki / path).read_bytes() == text
    assert not (project.wiki / "generated/documents/docs/rules.md").exists()


def test_removed_requirement_loses_its_page(project: WikiProject):
    update(project.root)
    page = project.wiki / "generated/requirements/Saves.1.md"
    assert page.exists()
    project.spec("bouts", requirement("Bouts.1", "Bouts@1"))
    project.publish()
    update(project.root)
    assert not page.exists()
    assert (project.wiki / "generated/requirements/Bouts.1.md").exists()


def test_lost_list_of_files(project: WikiProject):
    """The pages are recognised by their content, so the update can carry on."""
    update(project.root)
    (project.wiki / "generated/.made.json").write_text("{", encoding="utf-8")
    update(project.root)
    made = json.loads((project.wiki / "generated/.made.json").read_text(encoding="utf-8"))
    assert "generated/requirements/Bouts.1.md" in made["files"]


def test_background_update(project: WikiProject, monkeypatch: pytest.MonkeyPatch, tmp_path: Path):
    """The hooks and the session start return at once, and git's settings do not mislead them."""
    assert main(["update", "--background"], project.root) == 0  # turned off in the tests
    assert not (project.wiki / "generated").exists()
    monkeypatch.setenv("GIT_DIR", str(tmp_path / "elsewhere"))
    began = time.monotonic()
    start("tools.wiki", "--project", str(project.root), "update")
    assert time.monotonic() - began < 2
    end = time.monotonic() + 20
    note = project.wiki / "generated/Status.md"
    while not (note.exists() and "no backup is set up" in note.read_text("utf-8")):
        assert time.monotonic() < end
        time.sleep(0.1)
    assert (project.wiki / "generated/Home.md").exists()
